import { getSession, type SessionPayload } from '@/lib/session';
import type { AppSection, RolePermissions, UserRole } from '@/lib/types';
import { db } from '@/lib/db';
import { ALL_SECTIONS, hasAccess, initialPermissions } from '@/lib/permissions';

export class AuthError extends Error {
  code: string;
  statusCode: number;

  constructor(message: string, code = 'UNAUTHORIZED', statusCode = 401) {
    super(message);
    this.name = 'AuthError';
    this.code = code;
    this.statusCode = statusCode;
  }
}

export type ValidatedSession = SessionPayload & { role: UserRole };

/**
 * Valida a sessão do usuário diretamente a partir do cookie assinado httpOnly.
 * NUNCA confia em objetos de usuário enviados pelo cliente/navegador.
 *
 * @param allowedRoles Lista de papéis autorizados a executar a ação.
 * @returns Os dados validados da sessão (userId, name, role, username).
 */
export async function requireSession(allowedRoles?: UserRole[]): Promise<ValidatedSession> {
  const session = await getSession();

  if (!session || !session.userId) {
    throw new AuthError('Sessão inválida ou ausente. Faça login para continuar.', 'UNAUTHENTICATED', 401);
  }

  const role = session.role as UserRole;

  if (allowedRoles && allowedRoles.length > 0) {
    if (!allowedRoles.includes(role)) {
      throw new AuthError(
        `Permissão negada. Seu perfil '${role}' não possui autorização para executar esta ação. Solicite liberação a um administrador se necessário.`,
        'FORBIDDEN',
        403
      );
    }
  }

  return { ...session, role };
}

/**
 * Atalho para ações executadas pela equipe da loja
 * (Admin, Gerente, Vendedor e Vendedor Cobrança).
 */
export async function requireStaff(): Promise<ValidatedSession> {
  return requireSession(['admin', 'gerente', 'vendedor', 'vendedor_externo', 'vendedor_cobranca']);
}

/**
 * Atalho para ações que exigem perfil de gestão (Admin ou Gerente).
 */
export async function requireManagement(): Promise<ValidatedSession> {
  return requireSession(['admin', 'gerente']);
}

/**
 * Mesma regra do menu do painel: a seção precisa estar liberada para o perfil em
 * Configurações → Permissões (ou no padrão, se nunca foi configurado). Antes as
 * ações de caixa, estoque e produtos só conferiam se a pessoa era da equipe, e
 * quem não via a tela podia chamar a ação direto.
 */
export async function requireSection(section: AppSection): Promise<ValidatedSession> {
  const session = await requireStaff();
  const config = await db.config.findUnique({ where: { key: 'rolePermissions' } });
  const permissions = (config?.value as unknown as RolePermissions) || initialPermissions;
  if (!hasAccess(session.role, section, permissions)) {
    const label = ALL_SECTIONS.find((s) => s.id === section)?.label ?? section;
    throw new AuthError(`Permissão negada: seu perfil não tem acesso a "${label}".`, 'FORBIDDEN', 403);
  }
  return session;
}

/**
 * Atalho para ações que exigem estritamente perfil Admin.
 */
export async function requireAdmin(): Promise<ValidatedSession> {
  return requireSession(['admin']);
}
