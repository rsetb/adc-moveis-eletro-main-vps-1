'use server';

import { db } from '@/lib/db';
import { revalidatePath } from 'next/cache';
import { createSession, deleteSession, getSession } from '@/lib/session';
import bcrypt from 'bcryptjs';
import type { User } from '@/lib/types';
import { assertFreightOwnerCanChange } from '@/lib/freight-integrity';
import { FreightError } from '@/lib/freight';
import { clearFailures, lockedMessage, lockedMinutes, registerFailure } from '@/lib/login-throttle';

const USER_SELECT = {
  id: true,
  username: true,
  name: true,
  role: true,
  active: true,
  canBeAssigned: true,
} as const;

type SafeUser = Omit<User, 'password'>;

function mapUser(u: any): SafeUser {
  return {
    id: u.id,
    username: u.username,
    name: u.name,
    role: u.role,
    active: u.active,
    canBeAssigned: u.canBeAssigned,
  };
}

async function requireAdmin(): Promise<ReturnType<typeof getSession> extends Promise<infer T> ? NonNullable<T> : never> {
  const session = await getSession();
  if (!session || (session.role !== 'admin' && session.role !== 'gerente')) {
    throw new Error('Sem permissão.');
  }
  return session as any;
}

/**
 * Gerente também cadastra usuários, mas não mexe em administrador: não cria,
 * não promove ninguém a admin, não edita, não exclui e não troca a senha de um
 * admin. Antes ele podia se dar o perfil admin ou tomar a conta do admin.
 */
async function assertCanManage(
  session: { role: string; userId: string },
  opts: { targetUserIds?: string[]; newRoles?: (string | undefined)[] },
) {
  if (session.role === 'admin') return;
  if ((opts.newRoles || []).some(r => r === 'admin')) {
    throw new Error('Somente um administrador pode dar o perfil de administrador.');
  }
  const ids = (opts.targetUserIds || []).filter(Boolean);
  if (ids.length > 0) {
    const admins = await db.user.count({ where: { id: { in: ids }, role: 'admin' } });
    if (admins > 0) throw new Error('Somente um administrador pode alterar a conta de outro administrador.');
  }
}

const ADMIN_ONLY_PREFIX = 'Somente um administrador';

async function checkPassword(stored: string, input: string): Promise<boolean> {
  if (stored.startsWith('$2')) {
    return bcrypt.compare(input, stored);
  }
  return stored === input;
}

// ─── Login / Logout / Session ────────────────────────────────────────────────

// Mesma mensagem para "usuário não existe" e "senha errada": não revela quem tem conta.
const GENERIC_LOGIN_ERROR = 'Usuário ou senha inválidos.';

export async function loginAction(username: string, password: string) {
  const throttleKey = `staff:${String(username || '').trim()}`;
  try {
    const minutes = lockedMinutes(throttleKey);
    if (minutes > 0) return { success: false, error: lockedMessage(minutes) };

    const user = await db.user.findFirst({
      where: { username },
    });
    const valid = !!user?.password && !!password && await checkPassword(user.password, password);
    if (!user || !valid) {
      registerFailure(throttleKey);
      return { success: false, error: GENERIC_LOGIN_ERROR };
    }
    clearFailures(throttleKey);
    // Só informa conta inativa para quem acertou a senha.
    if (user.active === false) return { success: false, error: 'Conta inativada. Entre em contato com o administrador.' };

    // Senhas antigas em texto puro passam a ser guardadas com hash.
    if (!user.password!.startsWith('$2')) {
      try {
        await db.user.update({ where: { id: user.id }, data: { password: await bcrypt.hash(password, 10) } });
      } catch { /* tenta de novo no próximo login */ }
    }

    await createSession({ userId: user.id, role: user.role, name: user.name, username: user.username });
    return { success: true, user: mapUser(user) };
  } catch {
    return { success: false, error: 'Erro ao realizar login.' };
  }
}

export async function logoutAction(): Promise<void> {
  await deleteSession();
}

export async function getSessionAction() {
  const session = await getSession();
  if (!session) return { success: false, user: null };
  try {
    const user = await db.user.findUnique({ where: { id: session.userId }, select: USER_SELECT });
    if (!user || user.active === false) {
      await deleteSession();
      return { success: false, user: null };
    }
    return { success: true, user: mapUser(user) };
  } catch {
    return { success: false, user: null };
  }
}

// ─── User Management ─────────────────────────────────────────────────────────

export async function getUsersAction() {
  const session = await getSession();
  if (!session) return { success: false, error: 'Não autenticado.', data: [] as SafeUser[] };
  try {
    const users = await db.user.findMany({ select: USER_SELECT });
    return { success: true, data: users.map(mapUser) };
  } catch {
    return { success: false, error: 'Erro ao buscar usuários.', data: [] as SafeUser[] };
  }
}

export async function createUserAction(data: Omit<User, 'id'>) {
  try {
    const session = await requireAdmin();
    await assertCanManage(session, { newRoles: [data.role] });
    const hashed = data.password ? await bcrypt.hash(data.password, 10) : undefined;
    const newUser = await db.user.create({
      data: {
        ...data,
        password: hashed,
        canBeAssigned: data.canBeAssigned ?? true,
        active: data.active ?? true,
      } as any,
      select: USER_SELECT,
    });
    revalidatePath('/admin');
    revalidatePath('/admin/configuracao');
    return { success: true, data: mapUser(newUser) };
  } catch (error: any) {
    if (error.message === 'Sem permissão.') return { success: false, error: 'Sem permissão.' };
    if (String(error.message || '').startsWith(ADMIN_ONLY_PREFIX)) return { success: false, error: error.message };
    if (error.code === 'P2002') return { success: false, error: 'Este nome de usuário já está em uso.' };
    return { success: false, error: 'Erro ao criar usuário.' };
  }
}

export async function updateUserAction(userId: string, data: Partial<Omit<User, 'id'>>) {
  try {
    const session = await requireAdmin();
    await assertCanManage(session, { targetUserIds: [userId], newRoles: [data.role] });
    const updateData: any = { ...data };
    if (data.password) {
      updateData.password = await bcrypt.hash(data.password, 10);
    } else {
      delete updateData.password;
    }
    await db.$transaction(async tx => {
      await assertFreightOwnerCanChange(tx, userId, { active: updateData.active });
      await tx.user.update({ where: { id: userId }, data: updateData });
    }, { isolationLevel: 'Serializable' });
    revalidatePath('/admin');
    revalidatePath('/admin/configuracao');
    return { success: true };
  } catch (error: any) {
    if (error.message === 'Sem permissão.') return { success: false, error: 'Sem permissão.' };
    if (String(error.message || '').startsWith(ADMIN_ONLY_PREFIX)) return { success: false, error: error.message };
    if (error.code === 'P2002') return { success: false, error: 'Este nome de usuário já está em uso.' };
    return { success: false, error: error instanceof FreightError ? error.message : 'Erro ao atualizar usuário.' };
  }
}

export async function deleteUserAction(userId: string) {
  try {
    const session = await requireAdmin();
    await assertCanManage(session, { targetUserIds: [userId] });
    await db.$transaction(async tx => {
      await assertFreightOwnerCanChange(tx, userId, { deleting: true });
      await tx.user.delete({ where: { id: userId } });
    }, { isolationLevel: 'Serializable' });
    revalidatePath('/admin');
    revalidatePath('/admin/configuracao');
    return { success: true };
  } catch (error: any) {
    if (error.message === 'Sem permissão.') return { success: false, error: 'Sem permissão.' };
    if (String(error.message || '').startsWith(ADMIN_ONLY_PREFIX)) return { success: false, error: error.message };
    return { success: false, error: error instanceof FreightError ? error.message : 'Erro ao excluir usuário.' };
  }
}

export async function restoreUsersAction(usersToRestore: User[]) {
  try {
    const session = await requireAdmin();
    await assertCanManage(session, {
      targetUserIds: usersToRestore.map(u => u.id),
      newRoles: usersToRestore.map(u => u.role),
    });
    await db.$transaction(async tx => {
      for (const u of usersToRestore) {
        await assertFreightOwnerCanChange(tx, u.id, { active: u.active });
        await tx.user.upsert({
          where: { id: u.id },
          update: { username: u.username, name: u.name, role: u.role, active: u.active, canBeAssigned: u.canBeAssigned } as any,
          create: u as any,
        });
      }
    }, { isolationLevel: 'Serializable' });
    revalidatePath('/admin');
    return { success: true };
  } catch (error: any) {
    if (error.message === 'Sem permissão.') return { success: false, error: 'Sem permissão.' };
    if (String(error.message || '').startsWith(ADMIN_ONLY_PREFIX)) return { success: false, error: error.message };
    return { success: false, error: error instanceof FreightError ? error.message : 'Erro ao restaurar usuários.' };
  }
}

export async function changeMyPasswordAction(currentPassword: string, newPassword: string) {
  const session = await getSession();
  if (!session) return { success: false, error: 'Não autenticado.' };

  try {
    const user = await db.user.findUnique({ where: { id: session.userId } });
    if (!user?.password) return { success: false, error: 'Usuário sem senha.' };

    const valid = await checkPassword(user.password, currentPassword);
    if (!valid) return { success: false, error: 'A senha atual está incorreta.' };

    const hashed = await bcrypt.hash(newPassword, 10);
    await db.user.update({ where: { id: session.userId }, data: { password: hashed } });
    return { success: true };
  } catch {
    return { success: false, error: 'Erro ao alterar senha.' };
  }
}
