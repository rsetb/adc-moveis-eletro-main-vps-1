'use server';

import { db } from '@/lib/db';
import { unstable_noStore as noStore } from 'next/cache';
import type { Product, Category } from '@/lib/types';
import { getSession } from '@/lib/session';

const STAFF_ROLES = ['admin', 'gerente', 'vendedor', 'vendedor_externo', 'vendedor_cobranca'];
/** Dados internos do produto que não devem ir para o navegador de visitantes. */
const INTERNAL_PRODUCT_KEYS = ['cost', 'commissionType', 'commissionValue', 'minStock'];

export async function getProductsAction() {
    noStore(); // Disable cache
    try {
        const allProducts = await db.product.findMany({
            take: 2000,
            where: {
                deletedAt: null
            },
            orderBy: {
                createdAt: 'desc'
            }
        });
        const session = await getSession();
        const isStaff = !!session?.userId && STAFF_ROLES.includes(session.role);
        const data = isStaff
            ? allProducts
            : allProducts.map((p: any) => {
                const copy = { ...p };
                for (const key of INTERNAL_PRODUCT_KEYS) delete copy[key];
                return copy;
            });
        return { success: true, data: data as unknown as Product[] };
    } catch (error: any) {
        console.error('Error fetching products:', error);
        return { success: false, error: error.message };
    }
}

export async function getCategoriesAction() {
    noStore();
    try {
        const allCategories = await db.category.findMany({
            orderBy: {
                order: 'asc'
            }
        });
        return { success: true, data: allCategories as unknown as Category[] };
    } catch (error: any) {
        console.error('Error fetching categories:', error);
        return { success: false, error: error.message };
    }
}
