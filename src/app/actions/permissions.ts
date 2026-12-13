'use server';

import { db } from '@/lib/db';
import type { AppSection, RolePermissions, UserRole } from '@/lib/types';
import { ALL_SECTIONS, initialPermissions } from '@/lib/permissions';

const ROLES: UserRole[] = ['admin', 'gerente', 'vendedor', 'vendedor_externo', 'vendedor_cobranca'];
const SECTION_IDS = new Set<string>(ALL_SECTIONS.map((s) => s.id));

/**
 * Confere o formato antes de gravar: cada perfil precisa de uma lista de telas
 * conhecidas. Um envio malformado tirava o acesso de todos (menos o admin) ou
 * quebrava o menu. Perfis que não vierem mantêm o valor atual.
 */
function sanitizePermissions(input: unknown, current: RolePermissions): RolePermissions {
    if (!input || typeof input !== 'object' || Array.isArray(input)) {
        throw new Error('Permissões inválidas.');
    }
    const result = { ...current } as RolePermissions;
    for (const role of ROLES) {
        const value = (input as Record<string, unknown>)[role];
        if (value === undefined) continue;
        if (!Array.isArray(value) || value.some((v) => typeof v !== 'string')) {
            throw new Error(`Permissões inválidas para o perfil "${role}".`);
        }
        // Telas que não existem mais (de versões antigas) são descartadas.
        result[role] = Array.from(new Set(value.filter((v) => SECTION_IDS.has(v)))) as AppSection[];
    }
    return result;
}
import { getSession } from '@/lib/session';

export async function getRolePermissionsAction() {
    try {
        const result = await db.config.findUnique({
            where: { key: 'rolePermissions' }
        });

        if (result) {
            return { success: true, data: result.value as unknown as RolePermissions };
        }

        // Initialize if missing
        await db.config.create({
            data: { key: 'rolePermissions', value: initialPermissions as any }
        });

        return { success: true, data: initialPermissions };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}

export async function updateRolePermissionsAction(permissions: RolePermissions) {
    try {
        const session = await getSession();
        if (!session || (session.role !== 'admin' && session.role !== 'gerente')) {
            return { success: false, error: 'Permissão negada: apenas admin ou gerente podem alterar permissões.' };
        }
        const existing = await db.config.findUnique({ where: { key: 'rolePermissions' } });
        const current = (existing?.value as unknown as RolePermissions) || initialPermissions;
        const sanitized = sanitizePermissions(permissions, { ...initialPermissions, ...current });
        await db.config.upsert({
            where: { key: 'rolePermissions' },
            update: { value: sanitized as any },
            create: { key: 'rolePermissions', value: sanitized as any }
        });
        return { success: true };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}
