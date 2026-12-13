'use server';

import { db } from '@/lib/db';
import bcrypt from 'bcryptjs';
import type { CustomerInfo, Order } from '@/lib/types';
import { findCustomerByCpf } from '@/lib/customer-lookup';
import { clearFailures, lockedMessage, lockedMinutes, registerFailure } from '@/lib/login-throttle';
import {
    createCustomerSession,
    deleteCustomerSession,
    getCustomerSession,
    getPendingPasswordSession,
    stripCustomerSecrets,
    stripOrderSecrets,
} from '@/lib/customer-session';

/*
 * Área do Cliente.
 * Antes: `customerLoginAction(cpf)` devolvia o cadastro inteiro só com o CPF, e
 * `getCustomerOrdersAction(cpf)` devolvia os pedidos de qualquer CPF informado.
 * Agora o login cria um cookie httpOnly assinado e os pedidos saem só para o
 * dono da sessão.
 */

const GENERIC_LOGIN_ERROR = 'CPF ou senha inválidos.';

export async function verifyCustomerPasswordAction(cpf: string, password: string): Promise<{ success: boolean; data?: CustomerInfo; error?: string; mustChangePassword?: boolean }> {
    try {
        const digits = String(cpf || '').replace(/\D/g, '');
        if (digits.length !== 11 || !password) return { success: false, error: GENERIC_LOGIN_ERROR };

        // Limite de tentativas por CPF: sem ele dava para testar senhas à vontade.
        const throttleKey = `customer:${digits}`;
        const minutes = lockedMinutes(throttleKey);
        if (minutes > 0) return { success: false, error: lockedMessage(minutes) };

        const result = await findCustomerByCpf(digits);
        if (!result.success) return { success: false, error: 'Não foi possível entrar agora. Tente novamente.' };
        // Mesma mensagem para "CPF não existe" e "senha errada": não revela quem é cliente da loja.
        if (!result.data || result.source === 'trash') {
            registerFailure(throttleKey);
            return { success: false, error: GENERIC_LOGIN_ERROR };
        }

        const customer = result.data as unknown as CustomerInfo & { id: string };

        if (!customer.password) {
            return { success: false, error: 'Sua conta ainda não tem senha. Fale com a loja pelo WhatsApp para criar uma.' };
        }

        // Hash bcrypt válido começa com $2 e tem ~60 caracteres.
        // Contas antigas têm senha de 6 caracteres em texto puro (convertidas no 1º login).
        const isBcrypt = customer.password.startsWith('$2') && customer.password.length >= 50;

        let isValid = isBcrypt
            ? await bcrypt.compare(password, customer.password)
            : password === customer.password;

        // Contas antigas guardaram a senha inicial como "078.82" (CPF formatado), mas o site
        // sempre disse "6 primeiros dígitos do CPF". Aceita os 6 dígitos nesse caso específico.
        const formatted6 = `${digits.slice(0, 3)}.${digits.slice(3, 6)}`.substring(0, 6);
        if (!isValid && !isBcrypt && customer.password === formatted6 && password === digits.substring(0, 6)) {
            isValid = true;
        }

        if (!isValid) {
            registerFailure(throttleKey);
            return { success: false, error: GENERIC_LOGIN_ERROR };
        }
        clearFailures(throttleKey);

        if (!isBcrypt) {
            bcrypt.hash(password, 10)
                .then(newHash => db.customer.update({ where: { id: customer.id }, data: { password: newHash } }))
                .catch(() => { /* tenta de novo no próximo login */ });
        }

        // Entrou com a senha inicial (6 primeiros dígitos do CPF): quem sabe o CPF
        // sabe essa senha. A sessão só libera a troca de senha, nenhum dado.
        if (isInitialPassword(digits, password)) {
            await createCustomerSession({ customerId: customer.id, cpf: digits, mustChangePassword: true });
            return { success: true, mustChangePassword: true };
        }

        await createCustomerSession({ customerId: customer.id, cpf: digits });

        return { success: true, data: stripCustomerSecrets(customer) as CustomerInfo };
    } catch {
        return { success: false, error: 'Não foi possível entrar agora. Tente novamente.' };
    }
}

function isInitialPassword(cpfDigits: string, password: string) {
    return String(password || '').trim() === cpfDigits.substring(0, 6);
}

/** Regras da senha nova do cliente. Devolve o erro, ou null se estiver ok. */
function newPasswordError(cpfDigits: string, password: string): string | null {
    const p = String(password || '');
    if (p.length < 6) return 'A senha precisa ter pelo menos 6 caracteres.';
    if (p.length > 100) return 'A senha pode ter no máximo 100 caracteres.';
    const onlyDigits = p.replace(/\D/g, '');
    if (onlyDigits.length === p.length && cpfDigits.includes(p)) {
        return 'Não use números do seu CPF na senha.';
    }
    if (/^(.)\1+$/.test(p)) return 'Não use o mesmo caractere repetido.';
    return null;
}

/**
 * Troca obrigatória da senha inicial. Só funciona com a sessão criada ao entrar
 * com a senha inicial; depois disso a sessão passa a dar acesso normal.
 */
export async function changeInitialCustomerPasswordAction(newPassword: string): Promise<{ success: boolean; data?: CustomerInfo; error?: string; unauthenticated?: boolean }> {
    try {
        const session = await getPendingPasswordSession();
        if (!session) return { success: false, unauthenticated: true, error: 'Sessão expirada. Entre novamente.' };

        const problem = newPasswordError(session.cpf, newPassword);
        if (problem) return { success: false, error: problem };

        const customer = await db.customer.findUnique({ where: { id: session.customerId } });
        if (!customer) return { success: false, unauthenticated: true, error: 'Sessão expirada. Entre novamente.' };

        await db.customer.update({
            where: { id: customer.id },
            data: { password: await bcrypt.hash(String(newPassword), 10) },
        });
        await createCustomerSession({ customerId: customer.id, cpf: session.cpf });

        return { success: true, data: stripCustomerSecrets(customer as any) as CustomerInfo };
    } catch {
        return { success: false, error: 'Não foi possível salvar a senha agora. Tente novamente.' };
    }
}

export async function customerLogoutAction(): Promise<{ success: true }> {
    await deleteCustomerSession();
    return { success: true };
}

/** Pedidos do cliente LOGADO. O CPF vem da sessão assinada, nunca do navegador. */
export async function getCustomerOrdersAction(): Promise<{ success: boolean; data?: Order[]; error?: string; unauthenticated?: boolean }> {
    try {
        const session = await getCustomerSession();
        if (!session) return { success: false, unauthenticated: true, error: 'Sessão expirada. Entre novamente.' };

        const digits = session.cpf;
        const formatted = `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9)}`;

        const orders = await db.order.findMany({
            where: {
                NOT: { status: { contains: 'exclu', mode: 'insensitive' } },
                OR: [
                    { customer: { path: ['cpf'], string_contains: digits } },
                    { customer: { path: ['cpf'], string_contains: formatted } },
                ],
            },
            orderBy: { createdAt: 'desc' },
        });

        return { success: true, data: orders.map((o: any) => stripOrderSecrets(o)) as unknown as Order[] };
    } catch {
        return { success: false, error: 'Não foi possível carregar seus pedidos.' };
    }
}
