import { db } from '@/lib/db';
import { revalidatePath } from 'next/cache';
import { notifyChange } from '@/lib/change-notifier';
import { allocateNextCustomerCode, normalizeCustomerCodeInput } from '@/lib/customer-code';
import { matchCpf, matchName, matchPhoneTail } from '@/lib/customer-match';
import { deductStock, type StockActor } from '@/lib/stock';
import { syncOrderFreight } from '@/lib/order-freight';

/*
 * Criação do pedido definitivo — USO EXCLUSIVO NO SERVIDOR.
 * Quem chama confere a permissão antes (createOrderAction e confirmTemporaryOrderAction).
 */

/**
 * No PostgreSQL, qualquer comando que falha dentro de uma transação invalida a
 * transação inteira ("current transaction is aborted"): um try/catch em volta
 * não basta, o próximo comando também falha. O savepoint desfaz só o trecho que
 * deu erro e deixa a transação seguir. `name` é sempre uma constante do código.
 */
async function withSavepoint<T>(tx: any, name: string, fn: () => Promise<T>): Promise<T> {
    await tx.$executeRawUnsafe(`SAVEPOINT ${name}`);
    try {
        const result = await fn();
        await tx.$executeRawUnsafe(`RELEASE SAVEPOINT ${name}`);
        return result;
    } catch (error) {
        await tx.$executeRawUnsafe(`ROLLBACK TO SAVEPOINT ${name}`);
        throw error;
    }
}

/**
 * Resolve e persiste o cliente do pedido, devolvendo a linha que existe de fato
 * em `customers`. O snapshot `orders.customer` é gravado a partir dela, senão o
 * pedido nasce órfão (a tela de Clientes não acha o pedido e o Saldo Devedor
 * aparece zerado).
 *
 * Antes daqui, um P2002 (CPF ou código já em uso) era engolido com console.warn:
 * o pedido gravava e o cliente não.
 */
async function resolveOrderCustomer(tx: any, customerData: any) {
    const custId = String(customerData?.id || '').trim();
    const cpfDigits = String(customerData?.cpf || '').replace(/\D/g, '');
    const cpfToSave = cpfDigits.length === 11 ? cpfDigits : null;
    const requestedCode = normalizeCustomerCodeInput(customerData?.code);

    // Só grava campo que veio preenchido: o payload do checkout público é mais
    // pobre que o do admin, e sobrescrever com null apagaria dados do cadastro.
    // `blocked` só muda se vier booleano explícito (senão um pedido desbloquearia
    // um cliente bloqueado).
    const fields: any = {};
    const assign = (key: string, value: any) => {
        if (value === undefined || value === null || value === '') return;
        fields[key] = value;
    };
    assign('name', customerData?.name);
    assign('phone', customerData?.phone);
    assign('phone2', customerData?.phone2);
    assign('phone3', customerData?.phone3);
    assign('email', customerData?.email);
    assign('zip', customerData?.zip);
    assign('address', customerData?.address);
    assign('number', customerData?.number);
    assign('complement', customerData?.complement);
    assign('neighborhood', customerData?.neighborhood);
    assign('city', customerData?.city);
    assign('state', customerData?.state);
    assign('password', customerData?.password);
    assign('observations', customerData?.observations);
    assign('sellerId', customerData?.sellerId);
    assign('sellerName', customerData?.sellerName);
    assign('rating', customerData?.rating);
    assign('blockedReason', customerData?.blockedReason);
    if (typeof customerData?.blocked === 'boolean') fields.blocked = customerData.blocked;

    // 1) por id
    let existing = custId ? await tx.customer.findUnique({ where: { id: custId } }) : null;

    // 2) por CPF: o cliente pode estar cadastrado com outro id (importação gera id novo)
    if (!existing && cpfToSave) {
        existing = await tx.customer.findUnique({ where: { cpf: cpfToSave } });
    }

    // 3) por código, só se nome ou telefone conferirem (código é realocado na importação,
    //    então código igual sozinho não prova que é a mesma pessoa)
    if (!existing && requestedCode) {
        const byCode = await tx.customer.findUnique({ where: { code: requestedCode } });
        if (byCode) {
            const sameName = !!matchName(customerData?.name) && matchName(customerData.name) === matchName(byCode.name);
            const samePhone = !!matchPhoneTail(customerData?.phone) && matchPhoneTail(customerData.phone) === matchPhoneTail(byCode.phone);
            if (sameName || samePhone) existing = byCode;
        }
    }

    if (existing) {
        const data: any = { ...fields };
        // Nunca sobrescreve um CPF divergente já cadastrado.
        if (cpfToSave && (!existing.cpf || matchCpf(existing.cpf) === matchCpf(cpfToSave))) {
            data.cpf = cpfToSave;
        }
        const updated = await tx.customer.update({ where: { id: existing.id }, data });
        return updated;
    }

    // 4) criar. Código pedido pode estar em uso por outra pessoa -> aloca um novo.
    let codeToUse: string | null = requestedCode;
    if (codeToUse) {
        const taken = await tx.customer.findUnique({ where: { code: codeToUse } });
        if (taken) codeToUse = null;
    }
    if (!codeToUse) {
        try {
            codeToUse = await allocateNextCustomerCode();
        } catch (codeErr) {
            console.error('[resolveOrderCustomer] Falha ao alocar código de cliente:', codeErr);
            codeToUse = null;
        }
    }

    const createPayload: any = {
        ...fields,
        id: custId || `CUST-${Date.now()}-${Math.floor(Math.random() * 100000)}`,
        name: fields.name || '',
        phone: fields.phone || '',
        cpf: cpfToSave,
    };
    if (codeToUse) createPayload.code = codeToUse;

    try {
        // Savepoint: se o insert colidir (P2002), a transação continua utilizável
        // para os caminhos de recuperação abaixo.
        return await withSavepoint(tx, 'order_customer_create', () => tx.customer.create({ data: createPayload }));
    } catch (createErr: any) {
        if (createErr?.code !== 'P2002') throw createErr;
        const target: string[] = Array.isArray(createErr?.meta?.target) ? createErr.meta.target : [];

        // Corrida: alguém criou o mesmo CPF entre a busca e o insert -> usa o existente.
        if (cpfToSave) {
            const raced = await tx.customer.findUnique({ where: { cpf: cpfToSave } });
            if (raced) {
                // O cliente já existe: a senha inicial deste pedido não pode
                // sobrescrever a senha dele.
                const { password: _pw, ...safeFields } = fields;
                return await tx.customer.update({ where: { id: raced.id }, data: safeFields });
            }
        }
        // Código tomado na corrida -> cria sem código (a tela de Clientes gera depois).
        if (target.includes('code')) {
            delete createPayload.code;
            return await tx.customer.create({ data: createPayload });
        }
        throw createErr;
    }
}

export type CreateOrderOptions = {
    /**
     * Solicitação (pedido temporário) que este pedido confirma. É apagada DENTRO da
     * mesma transação: se o pedido falhar (ex.: estoque), a solicitação continua na
     * fila; e dois cliques simultâneos em "Confirmar" não geram pedido duplicado.
     */
    claimTemporaryOrderId?: string;
    /** Quem está criando/confirmando: vai para o histórico de estoque. */
    actor?: StockActor;
};

export async function createOrderRecord(orderData: any, customerData: any, options: CreateOrderOptions = {}) {
    try {
        // @ts-ignore
        const result = await db.$transaction(async (tx) => {
            // 0. Reserva a solicitação primeiro: trava a linha, então uma segunda
            //    confirmação simultânea espera e depois não encontra nada.
            if (options.claimTemporaryOrderId) {
                // @ts-ignore
                const claimed = await tx.temporaryOrder.deleteMany({
                    where: { id: options.claimTemporaryOrderId, deletedAt: null },
                });
                if (claimed.count !== 1) {
                    throw new Error('Esta solicitação já foi confirmada, rejeitada ou expirou.');
                }
            }

            // 1-2. Baixa do estoque (só produtos do catálogo). Um comando condicional por
            //      item: antes gravava o valor absoluto lido antes, e dois pedidos ao mesmo
            //      tempo apagavam o desconto um do outro. Agora a saída também fica no
            //      histórico como VENDA (antes só o cancelamento era registrado).
            for (const item of orderData.items) {
                const id = String(item?.id ?? '');
                if (!id || id.startsWith('CUSTOM-')) continue;
                const qty = Number(item.quantity);
                if (!Number.isInteger(qty) || qty <= 0) throw new Error(`Quantidade inválida para ${item.name ?? id}.`);
                await deductStock(tx, id, qty, { orderId: orderData.id, actor: options.actor, missing: 'throw' });
            }

            // 3. Cliente ANTES do pedido: o snapshot do pedido é gravado a partir da
            //    linha que existe em `customers`, para não nascer órfão.
            let linkedCustomer: any = null;
            try {
                // Savepoint: um erro no cadastro desfaz só o cadastro; sem ele a
                // transação ficava inválida e o pedido também falhava.
                linkedCustomer = await withSavepoint(tx, 'order_customer', () => resolveOrderCustomer(tx, customerData));
            } catch (customerErr) {
                // A venda não pode ser perdida por causa do cadastro, mas o erro tem
                // que aparecer no log em vez de ser engolido.
                console.error('[createOrderRecord] Falha ao vincular o cliente do pedido:', customerErr);
            }

            const customerSnapshotRaw = linkedCustomer
                ? {
                    ...customerData,
                    id: linkedCustomer.id,
                    cpf: linkedCustomer.cpf ?? customerData?.cpf ?? null,
                    code: linkedCustomer.code ?? customerData?.code ?? null,
                }
                : customerData;
            // A senha do cliente NUNCA vai para o JSON do pedido (antes ia em texto puro).
            const { password: _pw, ...customerSnapshot } = (customerSnapshotRaw || {}) as any;

            // 4. Save Order
            const { firstDueDate, ...orderToSave } = orderData;

            // Forçamos a data para o horário do servidor para garantir ordenação correta
            const serverNow = new Date().toISOString();

            // @ts-ignore
            await tx.order.create({
                data: {
                    ...orderToSave,
                    customer: customerSnapshot,
                    date: serverNow, // Sobrescreve a data do cliente
                    firstDueDate: firstDueDate ? new Date(firstDueDate).toISOString() : null,
                    createdAt: new Date(),
                    updatedAt: new Date(),
                }
            });

            // Taxa de entrega: lançada em Fretes (é cobrada à parte, fora das parcelas).
            if (Number(orderToSave.deliveryFee || 0) > 0) {
                await syncOrderFreight(tx as any, { ...orderToSave, customer: customerSnapshot, date: serverNow }, {
                    id: options.actor?.id || 'sistema',
                    name: options.actor?.name || 'Sistema',
                });
            }

            return { success: true, orderId: orderData.id, customerLinked: !!linkedCustomer };
        });

        if (result.success) {
            revalidatePath('/admin/pedidos');
            revalidatePath('/admin/clientes');
            notifyChange('orders');
            notifyChange('customers');

            // Record downPayment as ENTRADA_PEDIDO (non-blocking — ignore if no open cash)
            const dp = Number(orderData.downPayment ?? 0);
            if (dp > 0) {
                try {
                    const activeCash = await (db as any).cashRegister.findFirst({ where: { status: 'ABERTO' } });
                    if (activeCash) {
                        await (db as any).cashMovement.create({
                            data: {
                                cashRegisterId: activeCash.id,
                                type: 'ENTRADA_PEDIDO',
                                paymentMethod: 'DINHEIRO',
                                amount: dp,
                                referenceType: 'order',
                                referenceId: orderData.id,
                                reason: `Entrada pedido ${String(orderData.id).slice(-6).toUpperCase()}`,
                                createdById: orderData.createdById ?? null,
                                createdByName: orderData.createdByName ?? null,
                            },
                        });
                        revalidatePath('/admin/caixa');
                    }
                } catch {
                    // Non-blocking: order creation already succeeded
                }
            }
        }

        return result;

    } catch (error: any) {
        console.error('Order creation failed:', error);
        return { success: false, error: error.message || 'Erro desconhecido ao criar pedido.' };
    }
}
