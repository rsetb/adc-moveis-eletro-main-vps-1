import { SignJWT, jwtVerify } from 'jose';
import { cookies } from 'next/headers';
import { db } from '@/lib/db';

if (process.env.NODE_ENV === 'production' && !process.env.SESSION_SECRET) {
  console.error('AVISO: SESSION_SECRET não definido em produção. Defina esta variável de ambiente no servidor.');
}

const SECRET = new TextEncoder().encode(
  process.env.SESSION_SECRET ?? 'default-dev-secret-troque-em-producao-32c'
);
const COOKIE = 'session';

export type SessionPayload = {
  userId: string;
  role: string;
  name: string;
  username: string;
};

export async function createSession(payload: SessionPayload): Promise<void> {
  const token = await new SignJWT({ ...payload })
    .setProtectedHeader({ alg: 'HS256' })
    .setExpirationTime('7d')
    .setIssuedAt()
    .sign(SECRET);

  const jar = await cookies();
  jar.set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 60 * 60 * 24 * 7,
    path: '/',
  });
}

/**
 * Sessão da equipe. O cookie assinado só diz QUEM é; se a pessoa ainda pode
 * entrar e com qual perfil vem do banco. Antes valia só o cookie: usuário
 * desativado ou excluído seguia com acesso por até 7 dias, e mudança de perfil
 * (ex.: admin rebaixado) só valia depois de sair e entrar de novo.
 */
export async function getSession(): Promise<SessionPayload | null> {
  let payload: SessionPayload;
  try {
    const jar = await cookies();
    const token = jar.get(COOKIE)?.value;
    if (!token) return null;
    payload = (await jwtVerify(token, SECRET)).payload as unknown as SessionPayload;
  } catch {
    return null;
  }
  if (!payload?.userId) return null;

  try {
    const user = await db.user.findUnique({
      where: { id: String(payload.userId) },
      select: { id: true, role: true, name: true, username: true, active: true },
    });
    if (!user || user.active === false) return null;
    return { userId: user.id, role: user.role, name: user.name, username: user.username };
  } catch {
    return null;
  }
}

export async function deleteSession(): Promise<void> {
  const jar = await cookies();
  jar.delete(COOKIE);
}
