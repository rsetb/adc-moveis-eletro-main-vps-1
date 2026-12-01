import { db } from '@/lib/db';
import type { CustomerInfo } from '@/lib/types';

/**
 * Busca de cliente por CPF — USO EXCLUSIVO NO SERVIDOR.
 * Antes era uma Server Action exportada e chamada pelo checkout público:
 * qualquer visitante digitava um CPF e recebia nome, endereço, telefones,
 * senha e situação de crédito da pessoa. Agora só código de servidor chama.
 */
export async function findCustomerByCpf(cpf: string) {
    try {
        const normalizedCpf = cpf.replace(/\D/g, '');

        // 1) Tenta match exato por cpf (já normalizado em novas gravações)
        let customer = await db.customer.findFirst({
            where: { cpf: normalizedCpf }
        });

        // 2) Se não encontrar, tenta por cpf "mascarado":
        if (!customer) {
            const first3 = normalizedCpf.slice(0, 3);
            const last2 = normalizedCpf.slice(-2);

            const candidates = await db.customer.findMany({
                where: {
                    AND: [
                        { cpf: { contains: first3 } },
                        { cpf: { contains: last2 } }
                    ]
                }
            });

            customer = candidates.find((c: any) => {
                const storedDigits = String(c.cpf || '').replace(/\D/g, '');
                return storedDigits === normalizedCpf;
            }) as any;
        }

        if (customer) return { success: true, data: customer as unknown as CustomerInfo, source: 'active' };

        // 3) Caso não esteja em ativos, tenta na lixeira
        let trash = await db.customerTrash.findFirst({
            where: { cpf: normalizedCpf }
        });

        if (!trash) {
            const first3 = normalizedCpf.slice(0, 3);
            const last2 = normalizedCpf.slice(-2);

            const trashCandidates = await db.customerTrash.findMany({
                where: {
                    AND: [
                        { cpf: { contains: first3 } },
                        { cpf: { contains: last2 } }
                    ]
                }
            });

            trash = trashCandidates.find((t: any) => {
                const storedDigits = String(t.cpf || '').replace(/\D/g, '');
                return storedDigits === normalizedCpf;
            }) as any;
        }

        if (trash) return { success: true, data: trash.data as unknown as CustomerInfo, source: 'trash' };

        return { success: true, data: null };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}

