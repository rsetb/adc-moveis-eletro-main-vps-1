'use server';

import { db } from '@/lib/db';
import type { CustomerInfo, User } from '@/lib/types';
import { revalidatePath, unstable_noStore as noStore } from 'next/cache';
import { allocateNextCustomerCode, normalizeCustomerCodeInput, reserveCustomerCodes } from '@/lib/customer-code';
import { matchesAllTokens, normalizeDigits, normalizeSearchText, splitTokens, type CustomerSearchFilters } from '@/lib/customer-search';
import { getSession } from '@/lib/session';
import { requireSession, requireStaff, requireAdmin } from '@/lib/auth-guard';
import { stripCustomerSecrets } from '@/lib/customer-session';
import bcrypt from 'bcryptjs';

const isBcryptHash = (v: unknown) => typeof v === 'string' && v.startsWith('$2') && v.length >= 50;

/**
 * Senha digitada pela equipe no cadastro do cliente: vai para o banco só como
 * hash (antes era gravada como texto legível até o cliente entrar a primeira vez).
 * Vazio = não altera. Um hash enviado pelo navegador é ignorado: a equipe não
 * escolhe hash, e telas antigas reenviavam o hash que receberam.
 */
async function hashCustomerPassword(raw: unknown): Promise<string | undefined> {
    if (raw === undefined || raw === null) return undefined;
    const password = String(raw);
    if (password.trim() === '' || isBcryptHash(password)) return undefined;
    if (password.length < 6 || password.length > 100) {
        throw new Error('A senha do cliente deve ter de 6 a 100 caracteres.');
    }
    return bcrypt.hash(password, 10);
}

/** O hash da senha nunca vai para o navegador (LGPD: só o necessário). */
const publicCustomer = (c: any) => stripCustomerSecrets(c);
const publicCustomers = (list: any[]) => list.map(publicCustomer);

export async function addCustomerAction(customerData: CustomerInfo, _user?: User | null) {
    try {
        const session = await requireSession();
        const normalizedCode = normalizeCustomerCodeInput((customerData as any)?.code);
        // CPF sempre normalizado (só dígitos) antes de checar duplicidade e salvar,
        // senão "625.349.603-42" e "62534960342" são tratados como CPFs diferentes.
        const cpfDigits = normalizeDigits(String(customerData.cpf || ''));
        const cpfToSave = cpfDigits.length === 11 ? cpfDigits : null;

        // Prevent duplicate CPF
        if (cpfToSave) {
            const existing = await db.customer.findFirst({
                where: { cpf: cpfToSave }
            });
            if (existing) {
                return { success: false, error: 'Um cliente com este CPF já existe.' };
            }
        }

        // Generate a robust ID to prevent collisions (PRIMARY constraint violation)
        // Using timestamp + random suffix to ensure uniqueness even on rapid concurrent requests
        const idToUse = customerData.id || `CUST-${Date.now()}-${Math.floor(Math.random() * 100000)}`;

        if (normalizedCode) {
            const existingByCode = await db.customer.findFirst({ where: { code: normalizedCode } });
            if (existingByCode) {
                return { success: false, error: 'Código de cliente já está em uso.' };
            }
        }

        const { source, password: rawPassword, ...customerFields } = customerData as any;
        const hashedPassword = await hashCustomerPassword(rawPassword);
        const dataBase: any = {
            ...customerFields,
            ...(hashedPassword ? { password: hashedPassword } : {}),
            cpf: cpfToSave,
            code: normalizedCode,
            id: idToUse,
            sellerId: customerFields.sellerId || (session.role.startsWith('vendedor') ? session.userId : null),
            sellerName: customerFields.sellerName || (session.role.startsWith('vendedor') ? session.name : null),
        };

        let createdCustomer: any = null;
        for (let attempt = 0; attempt < 3; attempt++) {
            try {
                const codeToUse = dataBase.code || await allocateNextCustomerCode();
                createdCustomer = await db.customer.create({
                    data: {
                        ...dataBase,
                        code: codeToUse,
                    }
                });
                break;
            } catch (error: any) {
                if (error?.code === 'P2002' && Array.isArray(error?.meta?.target) && error.meta.target.includes('code')) {
                    dataBase.code = null;
                    continue;
                }
                throw error;
            }
        }

        if (!createdCustomer) {
            return { success: false, error: 'Falha ao criar cliente: código duplicado.' };
        }

        revalidatePath('/admin/clientes');
        return { success: true, data: publicCustomer(createdCustomer) as unknown as CustomerInfo };
    } catch (error: any) {
        // Handle race conditions for unique constraints
        if (error.code === 'P2002' && error.meta?.target?.includes('cpf')) {
            return { success: false, error: 'Um cliente com este CPF já existe.' };
        }
        if (error.code === 'P2002' && error.meta?.target?.includes('code')) {
            return { success: false, error: 'Código de cliente já está em uso.' };
        }
        return { success: false, error: error.message };
    }
}


export async function getCustomersAction() {
    noStore();
    try {
        // Cadastro inteiro (CPF, endereço, telefones): só para quem está logado.
        await requireSession();
        const customers = await db.customer.findMany({
            take: 50000,
            orderBy: { name: 'asc' },
        });
        return { success: true, data: publicCustomers(customers) as unknown as CustomerInfo[] };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}

export type { CustomerSearchFilters };

export async function searchCustomersAdvancedAction(filters: CustomerSearchFilters, tab: 'active' | 'blocked' | 'trash' | 'all', user: User | null) {
    noStore();
    try {
        await requireSession();
        const q = String(filters?.q || '').trim();
        const qTokens = splitTokens(q, 8);

        const buildTokenOrAnyField = (token: string) => {
            const isDigits = /^\d+$/.test(token);
            if (isDigits) {
                return [
                    { cpf: { contains: token } },
                    { phone: { contains: token } },
                    { phone2: { contains: token } },
                    { phone3: { contains: token } },
                    { zip: { contains: token } },
                    { number: { contains: token } },
                    { code: { contains: token } },
                    { id: { contains: token } },
                    { address: { contains: token, mode: 'insensitive' } },
                ];
            }
            return [
                { id: { contains: token, mode: 'insensitive' } },
                { code: { contains: token, mode: 'insensitive' } },
                { name: { contains: token, mode: 'insensitive' } },
                { email: { contains: token, mode: 'insensitive' } },
                { zip: { contains: token, mode: 'insensitive' } },
                { address: { contains: token, mode: 'insensitive' } },
                { number: { contains: token, mode: 'insensitive' } },
                { complement: { contains: token, mode: 'insensitive' } },
                { neighborhood: { contains: token, mode: 'insensitive' } },
                { city: { contains: token, mode: 'insensitive' } },
                { state: { contains: token, mode: 'insensitive' } },
                { observations: { contains: token, mode: 'insensitive' } },
                { sellerName: { contains: token, mode: 'insensitive' } },
                { blockedReason: { contains: token, mode: 'insensitive' } },
                { phone: { contains: token } },
                { cpf: { contains: token } },
            ];
        };

        const andClauses: any[] = [];

        if (qTokens.length) {
            andClauses.push(...qTokens.map((t) => ({ OR: buildTokenOrAnyField(t) })));
        }

        const codeTokens = splitTokens(String(filters?.code || ''), 6);
        if (codeTokens.length) {
            andClauses.push(...codeTokens.map((t) => ({ code: { contains: t, mode: 'insensitive' } })));
        }

        const sellerTokens = splitTokens(String(filters?.seller || ''), 6);
        if (sellerTokens.length) {
            andClauses.push(...sellerTokens.map((t) => ({ sellerName: { contains: t, mode: 'insensitive' } })));
        }

        const cityTokens = splitTokens(String(filters?.city || ''), 6);
        if (cityTokens.length) {
            andClauses.push(...cityTokens.map((t) => ({ city: { contains: t, mode: 'insensitive' } })));
        }

        const neighborhoodTokens = splitTokens(String(filters?.neighborhood || ''), 6);
        if (neighborhoodTokens.length) {
            andClauses.push(...neighborhoodTokens.map((t) => ({ neighborhood: { contains: t, mode: 'insensitive' } })));
        }

        const addressTokens = splitTokens(String(filters?.address || ''), 10);
        if (addressTokens.length) {
            andClauses.push(...addressTokens.map((t) => ({
                OR: [
                    { address: { contains: t, mode: 'insensitive' } },
                    { complement: { contains: t, mode: 'insensitive' } },
                    { neighborhood: { contains: t, mode: 'insensitive' } },
                ]
            })));
        }

        const observationsTokens = splitTokens(String(filters?.observations || ''), 10);
        if (observationsTokens.length) {
            andClauses.push(...observationsTokens.map((t) => ({ observations: { contains: t, mode: 'insensitive' } })));
        }

        const zipDigits = normalizeDigits(String(filters?.zip || ''));
        if (zipDigits.length >= 3) {
            andClauses.push({ zip: { contains: zipDigits } });
        }

        const numberDigits = normalizeDigits(String(filters?.number || ''));
        if (numberDigits.length >= 1) {
            andClauses.push({
                OR: [
                    { number: { contains: numberDigits } },
                    { address: { contains: numberDigits, mode: 'insensitive' } },
                ]
            });
        }

        const cpfOrPhoneDigits = normalizeDigits(String(filters?.cpfOrPhone || ''));
        if (cpfOrPhoneDigits.length >= 3) {
            andClauses.push({
                OR: [
                    { cpf: { contains: cpfOrPhoneDigits } },
                    { phone: { contains: cpfOrPhoneDigits } },
                    { phone2: { contains: cpfOrPhoneDigits } },
                    { phone3: { contains: cpfOrPhoneDigits } },
                ]
            });
        }

        if (andClauses.length === 0) {
            return { success: true, data: [] as CustomerInfo[] };
        }

        const where: any = {
            AND: [
                ...(tab === 'all' ? [] : [{ blocked: tab === 'blocked' }]),
                ...(user?.role === 'vendedor_cobranca' ? [{ sellerId: user.id }] : []),
                ...andClauses
            ]
        };

        if (tab === 'trash' || tab === 'all') {
            const qDigits = normalizeDigits(q);
            const trashWhere = qDigits
                ? {
                    OR: [
                        { id: { contains: qDigits } },
                        { cpf: { contains: qDigits } }
                    ]
                }
                : undefined;

            const trash = await db.customerTrash.findMany({
                where: trashWhere,
                take: qDigits ? 400 : 2000,
                orderBy: { deletedAt: 'desc' }
            });

            // Filter JSON data manually for better accuracy
            const trashResults = trash
                .map((t: any) => t?.data)
                .filter((c: any) => {
                    if (!c) return false;
                    if (user?.role === 'vendedor_cobranca' && c.sellerId !== user.id) return false;

                    const allText = normalizeSearchText([
                        c.id,
                        c.code,
                        c.name,
                        c.cpf,
                        c.phone,
                        c.phone2,
                        c.phone3,
                        c.email,
                        c.zip,
                        c.address,
                        c.number,
                        c.complement,
                        c.neighborhood,
                        c.city,
                        c.state,
                        c.observations,
                        c.sellerId,
                        c.sellerName,
                        c.blockedReason,
                        c.rating,
                    ].map((v: any) => (v === null || v === undefined ? '' : String(v))).join(' '));

                    const digitsText = normalizeDigits([
                        c.id,
                        c.code,
                        c.cpf,
                        c.phone,
                        c.phone2,
                        c.phone3,
                        c.zip,
                        c.number,
                        c.address,
                    ].map((v: any) => (v === null || v === undefined ? '' : String(v))).join(' '));

                    if (qTokens.length && !matchesAllTokens(allText, qTokens)) return false;
                    if (codeTokens.length && !matchesAllTokens(normalizeSearchText(String(c.code || '')), codeTokens)) return false;
                    if (sellerTokens.length && !matchesAllTokens(normalizeSearchText(String(c.sellerName || '')), sellerTokens)) return false;
                    if (cityTokens.length && !matchesAllTokens(normalizeSearchText(String(c.city || '')), cityTokens)) return false;
                    if (neighborhoodTokens.length && !matchesAllTokens(normalizeSearchText(String(c.neighborhood || '')), neighborhoodTokens)) return false;
                    if (addressTokens.length && !matchesAllTokens(normalizeSearchText([c.address, c.complement, c.neighborhood].filter(Boolean).join(' ')), addressTokens)) return false;
                    if (observationsTokens.length && !matchesAllTokens(normalizeSearchText(String(c.observations || '')), observationsTokens)) return false;
                    if (zipDigits.length >= 3 && !digitsText.includes(zipDigits)) return false;
                    if (numberDigits.length >= 1 && !digitsText.includes(numberDigits)) return false;
                    if (cpfOrPhoneDigits.length >= 3 && !digitsText.includes(cpfOrPhoneDigits)) return false;

                    return true;
                })
                .map((c: any) => ({ ...publicCustomer(c), source: 'trash' })) as CustomerInfo[];

            if (tab === 'trash') {
                return { success: true, data: trashResults };
            }

            // If tab === 'all', we search active/blocked and merge
            const activeBlocked = await db.customer.findMany({
                where,
                take: 200,
                orderBy: { name: 'asc' }
            });

            const activeResults = activeBlocked.map(c => ({ ...publicCustomer(c), source: c.blocked ? 'blocked' : 'active' }));
            const trashMapped = trashResults;

            // Combine and avoid duplicates (by ID or CPF)
            const seen = new Set();
            const final = [];

            for (const c of [...activeResults, ...trashMapped]) {
                const key = c.id || c.cpf;
                if (!seen.has(key)) {
                    seen.add(key);
                    final.push(c);
                }
            }

            return { success: true, data: final as unknown as CustomerInfo[] };
        }

        const customers = await db.customer.findMany({
            where,
            take: 200,
            orderBy: { name: 'asc' }
        });
        return { success: true, data: publicCustomers(customers) as unknown as CustomerInfo[] };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}

export async function searchCustomersAction(query: string, tab: 'active' | 'blocked' | 'trash' | 'all', user: User | null) {
    return searchCustomersAdvancedAction({ q: query }, tab, user);
}

export async function updateCustomerAction(customerData: CustomerInfo, _user?: User | null) {
    try {
        await requireSession();
        const normalizedCode = normalizeCustomerCodeInput((customerData as any)?.code);
        if (normalizedCode) {
            const existingByCode = await db.customer.findFirst({
                where: {
                    code: normalizedCode,
                    NOT: { id: customerData.id }
                }
            });
            if (existingByCode) {
                return { success: false, error: 'Código de cliente já está em uso.' };
            }
        }

        const { id, source, cpf, password: rawPassword, ...updateData } = customerData as any;
        const hashedPassword = await hashCustomerPassword(rawPassword);
        if (hashedPassword) updateData.password = hashedPassword;

        // CPF sempre normalizado (só dígitos) antes de checar duplicidade e salvar.
        if (cpf !== undefined) {
            const cpfDigits = normalizeDigits(String(cpf || ''));
            const cpfToSave = cpfDigits.length === 11 ? cpfDigits : null;
            if (cpfToSave) {
                const existingByCpf = await db.customer.findFirst({
                    where: { cpf: cpfToSave, NOT: { id: customerData.id } }
                });
                if (existingByCpf) {
                    return { success: false, error: 'Um cliente com este CPF já existe.' };
                }
            }
            updateData.cpf = cpfToSave;
        }

        await db.customer.update({
            where: { id: customerData.id },
            data: { ...updateData, code: normalizedCode }
        });
        revalidatePath('/admin/clientes');
        return { success: true };
    } catch (error: any) {
        if (error.code === 'P2002' && error.meta?.target?.includes('code')) {
            return { success: false, error: 'Código de cliente já está em uso.' };
        }
        return { success: false, error: error.message };
    }
}

export async function deleteCustomerAction(id: string, _user?: User | null) {
    try {
        const session = await requireSession();
        if (session.role === 'vendedor_cobranca' || session.role === 'vendedor_externo') {
            throw new Error('Permissão negada: Perfil não autorizado a mover clientes para a lixeira.');
        }

        const customer = await db.customer.findUnique({ where: { id } });
        if (!customer) {
            // Already deleted or not found
            return { success: true };
        }

        const cpfDigits = String(customer.cpf || '').replace(/\D/g, '');
        if (cpfDigits.length !== 11) {
            throw new Error('Não é possível mover para lixeira: CPF inválido.');
        }

        const customerJson = JSON.parse(JSON.stringify(customer));
        const payload = {
            ...customerJson,
            cpf: cpfDigits,
            deletedAt: new Date().toISOString(),
            deletedById: session.userId,
            deletedByName: session.name,
            deletedByRole: session.role,
        };

        await db.$transaction(async (tx) => {
            await tx.customerTrash.upsert({
                where: { id: cpfDigits },
                create: {
                    id: cpfDigits,
                    cpf: cpfDigits,
                    data: payload as any,
                },
                update: {
                    cpf: cpfDigits,
                    data: payload as any,
                    deletedAt: new Date(),
                }
            });

            await tx.customer.delete({ where: { id } });
        });

        revalidatePath('/admin/clientes');
        return { success: true };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}

export async function getDeletedCustomersAction() {
    noStore();
    try {
        await requireSession();
        const trash = await db.customerTrash.findMany({
            orderBy: { deletedAt: 'desc' }
        });

        const customers = trash
            .map((t: any) => t?.data)
            .filter(Boolean)
            .map(publicCustomer) as CustomerInfo[];

        return { success: true, data: customers };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}

export async function restoreCustomerFromTrashAction(customer: CustomerInfo, _user?: User | null) {
    try {
        await requireStaff();

        const cpfDigits = String(customer.cpf || '').replace(/\D/g, '');
        if (cpfDigits.length !== 11) {
            return { success: false, error: 'CPF inválido.' };
        }

        const trashRow = await db.customerTrash.findFirst({ where: { cpf: cpfDigits } });

        let normalizedCode = normalizeCustomerCodeInput((customer as any)?.code);
        if (normalizedCode) {
            const conflict = await db.customer.findFirst({
                where: {
                    code: normalizedCode,
                    NOT: { cpf: cpfDigits }
                }
            });
            if (conflict) {
                normalizedCode = await allocateNextCustomerCode();
            }
        }

        const customerToSave = {
            id: customer.id || cpfDigits,
            code: normalizedCode,
            name: customer.name,
            cpf: cpfDigits,
            phone: customer.phone,
            phone2: customer.phone2,
            phone3: customer.phone3,
            email: customer.email,
            zip: customer.zip,
            address: customer.address,
            number: customer.number,
            complement: customer.complement,
            neighborhood: customer.neighborhood,
            city: customer.city,
            state: customer.state,
            // A senha vem da cópia guardada na lixeira (o navegador não recebe mais o hash).
            password: (trashRow?.data as any)?.password ?? undefined,
            observations: customer.observations,
            sellerId: customer.sellerId,
            sellerName: customer.sellerName,
            blocked: false,
            blockedReason: null as any,
            rating: customer.rating,
        };

        const { id: _id, ...customerToUpdate } = customerToSave;

        const saved = await db.$transaction(async (tx) => {
            const upserted = await tx.customer.upsert({
                where: { cpf: cpfDigits },
                create: {
                    ...customerToSave,
                },
                update: {
                    ...customerToUpdate,
                }
            });

            await tx.customerTrash.deleteMany({ where: { cpf: cpfDigits } });
            return upserted;
        });

        revalidatePath('/admin/clientes');
        return { success: true, data: publicCustomer(saved) as unknown as CustomerInfo };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}

export async function permanentlyDeleteCustomerFromTrashAction(customer: CustomerInfo, _user?: User | null) {
    try {
        await requireAdmin();

        const cpfDigits = String(customer.cpf || '').replace(/\D/g, '');
        if (cpfDigits.length !== 11) {
            return { success: false, error: 'CPF inválido.' };
        }

        await db.customerTrash.deleteMany({ where: { cpf: cpfDigits } });

        revalidatePath('/admin/clientes');
        return { success: true };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}

export async function permanentlyDeleteCustomerAction(id: string, _user?: User | null) {
    try {
        await requireAdmin();

        const existing = await db.customer.findUnique({ where: { id } });
        if (!existing) {
            // If already deleted, just return success
            return { success: true };
        }

        await db.customer.delete({
            where: { id }
        });
        revalidatePath('/admin/clientes');
        return { success: true };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}


export async function generateCustomerCodesAction(_user?: User | null) {
    try {
        await requireStaff();
        const customersWithoutCode = await db.customer.findMany({
            where: { OR: [{ code: null }, { code: '' }] },
            orderBy: { createdAt: 'asc' }
        });

        let updatedCount = 0;

        if (customersWithoutCode.length > 0) {
            const { startNumber } = await reserveCustomerCodes(customersWithoutCode.length);

            for (let i = 0; i < customersWithoutCode.length; i++) {
                const cust = customersWithoutCode[i];
                const codeNumber = startNumber + i;
                const code = String(codeNumber).padStart(5, '0');

                await db.customer.update({
                    where: { id: cust.id },
                    data: { code }
                });
                updatedCount++;
            }
        }

        revalidatePath('/admin/clientes');
        return { success: true, count: updatedCount };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}
