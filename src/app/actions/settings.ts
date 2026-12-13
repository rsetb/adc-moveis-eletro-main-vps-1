'use server';

import { db } from '@/lib/db';
import type { StoreSettings } from '@/lib/types';
import { getSession } from '@/lib/session';
import { requireManagement } from '@/lib/auth-guard';
import { sanitizeDeliveryZones } from '@/lib/delivery-fee';

const STAFF_ROLES = ['admin', 'gerente', 'vendedor', 'vendedor_externo', 'vendedor_cobranca'];

/** Campos que nunca podem sair para o navegador de um visitante. */
const SECRET_SETTINGS_KEYS: (keyof StoreSettings)[] = ['wapiInstance', 'wapiToken'];

function authFailure(error: any) {
    return { success: false as const, error: error?.message || 'Permissão negada.' };
}

const initialSettings: StoreSettings = {
    storeName: 'Minha Loja',
    storeCity: '',
    storeAddress: '',
    pixKey: '',
    storePhone: '',
    logoUrl: '',
    accessControlEnabled: false,
    commercialHourStart: '08:00',
    commercialHourEnd: '18:00',
    solicitationsTrashRetentionDays: 30,
};

export async function getSettingsAction() {
    try {
        const result = await db.config.findUnique({
            where: { key: 'storeSettings' }
        });
        const remote = result ? (result.value as unknown as Partial<StoreSettings>) : {};
        const data: StoreSettings = { ...initialSettings, ...remote };

        // Esta ação é chamada pela vitrine pública. Antes ela devolvia o token
        // da API de WhatsApp para qualquer visitante.
        const session = await getSession();
        const isStaff = !!session?.userId && STAFF_ROLES.includes(session.role);
        if (!isStaff) {
            for (const key of SECRET_SETTINGS_KEYS) delete (data as any)[key];
        }

        return { success: true, data };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}

export async function updateSettingsAction(newSettings: StoreSettings) {
    try {
        await requireManagement();
    } catch (e) { return authFailure(e); }
    try {
        if (!newSettings || typeof newSettings !== 'object') throw new Error('Configurações inválidas.');
        // Taxas de entrega: a mesma limpeza da tela (nome obrigatório, taxa válida,
        // palavras-chave refeitas pelo nome), porque o pedido online cobra por elas.
        const value: StoreSettings = { ...newSettings };
        if ('deliveryZones' in value) value.deliveryZones = sanitizeDeliveryZones(value.deliveryZones);
        await db.config.upsert({
            where: { key: 'storeSettings' },
            update: { value: value as any },
            create: { key: 'storeSettings', value: value as any }
        });
        return { success: true, data: value };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}

export async function getCustomerCodeCounterAction() {
    try {
        await requireManagement();
    } catch (e) { return authFailure(e); }
    try {
        const result = await db.config.findUnique({
            where: { key: 'customerCodeCounter' }
        });
        const raw = result?.value as any;
        const lastNumber = typeof raw === 'number' ? raw : Number(raw?.lastNumber || 0);
        return { success: true, data: { lastNumber } };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}

export async function updateCustomerCodeCounterAction(value: number) {
    try {
        await requireManagement();
    } catch (e) { return authFailure(e); }
    try {
        const next = { lastNumber: value };
        await db.config.upsert({
            where: { key: 'customerCodeCounter' },
            create: { key: 'customerCodeCounter', value: next as any },
            update: { value: next as any }
        });
        return { success: true };
    } catch (error: any) {
        return { success: false, error: error.message };
    }
}
