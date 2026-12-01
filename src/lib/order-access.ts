import { getSession } from '@/lib/session';
import { getCustomerSession } from '@/lib/customer-session';

const STAFF_ROLES = ['admin', 'gerente', 'vendedor', 'vendedor_externo', 'vendedor_cobranca'];

/**
 * Quem pode ver um pedido completo (com CPF, endereço e parcelas):
 * - alguém da equipe logado; ou
 * - o próprio cliente logado na Área do Cliente (CPF da sessão = CPF do pedido).
 * Antes, bastava saber/chutar o número do pedido.
 */
export async function canViewOrder(orderCustomerCpf: unknown): Promise<boolean> {
  const staff = await getSession();
  if (staff?.userId && STAFF_ROLES.includes(staff.role)) return true;

  const customer = await getCustomerSession();
  if (!customer) return false;
  const orderCpf = String(orderCustomerCpf ?? '').replace(/\D/g, '');
  return orderCpf.length === 11 && orderCpf === customer.cpf;
}
