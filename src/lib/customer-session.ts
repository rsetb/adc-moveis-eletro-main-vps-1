import { SignJWT, jwtVerify } from 'jose';
import { cookies } from 'next/headers';

/**
 * Sessão do CLIENTE da loja (Área do Cliente), separada da sessão da equipe.
 * Cookie httpOnly assinado: o navegador não consegue ler nem forjar.
 * Antes, o "login" do cliente ficava só no localStorage e as ações aceitavam
 * qualquer CPF vindo do navegador — qualquer pessoa via pedidos de outra.
 */

const SECRET = new TextEncoder().encode(
  process.env.SESSION_SECRET ?? 'default-dev-secret-troque-em-producao-32c'
);
const COOKIE = 'customer_session';
const MAX_AGE = 60 * 60 * 24 * 7; // 7 dias

export type CustomerSessionPayload = {
  customerId: string;
  cpf: string; // só dígitos
  /**
   * Entrou com a senha inicial (6 primeiros dígitos do CPF). Enquanto não criar
   * uma senha nova, a sessão não dá acesso a nada: quem sabe o CPF de alguém
   * sabe essa senha.
   */
  mustChangePassword?: boolean;
};

export async function createCustomerSession(payload: CustomerSessionPayload): Promise<void> {
  const token = await new SignJWT({ ...payload, kind: 'customer' })
    .setProtectedHeader({ alg: 'HS256' })
    .setExpirationTime('7d')
    .setIssuedAt()
    .sign(SECRET);

  const jar = await cookies();
  jar.set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: MAX_AGE,
    path: '/',
  });
}

async function readCustomerSession(): Promise<CustomerSessionPayload | null> {
  try {
    const jar = await cookies();
    const token = jar.get(COOKIE)?.value;
    if (!token) return null;
    const { payload } = await jwtVerify(token, SECRET);
    if ((payload as any).kind !== 'customer') return null;
    const cpf = String((payload as any).cpf || '').replace(/\D/g, '');
    const customerId = String((payload as any).customerId || '');
    if (cpf.length !== 11 || !customerId) return null;
    return { customerId, cpf, mustChangePassword: (payload as any).mustChangePassword === true };
  } catch {
    return null;
  }
}

/** Sessão do cliente que JÁ criou a própria senha. É a única que dá acesso a dados. */
export async function getCustomerSession(): Promise<CustomerSessionPayload | null> {
  const session = await readCustomerSession();
  if (!session || session.mustChangePassword) return null;
  return session;
}

/** Sessão de quem entrou com a senha inicial e ainda precisa trocá-la. */
export async function getPendingPasswordSession(): Promise<CustomerSessionPayload | null> {
  const session = await readCustomerSession();
  return session?.mustChangePassword ? session : null;
}

export async function deleteCustomerSession(): Promise<void> {
  const jar = await cookies();
  jar.delete(COOKIE);
}

/** Remove segredos de um cliente/pedido antes de devolver ao navegador. */
export function stripCustomerSecrets<T extends Record<string, any> | null | undefined>(customer: T): T {
  if (!customer || typeof customer !== 'object') return customer;
  const { password: _pw, ...rest } = customer as any;
  return rest as T;
}

export function stripOrderSecrets<T extends Record<string, any> | null | undefined>(order: T): T {
  if (!order || typeof order !== 'object') return order;
  const customer = (order as any).customer;
  if (customer && typeof customer === 'object') {
    return { ...(order as any), customer: stripCustomerSecrets(customer) } as T;
  }
  return order;
}
