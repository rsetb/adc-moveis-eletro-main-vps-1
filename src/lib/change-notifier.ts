// In-memory change timestamp tracker.
// When any server action mutates data, it calls notifyChange(key).
// The SSE endpoint watches these timestamps and pushes updates to all connected clients.

// Only timestamps go through the (public) stream; the details of each change are
// fetched by the client through an authenticated server action.
export type ChangeKey = 'orders' | 'products' | 'customers' | 'pendingOrders' | 'requestDecisions';

const timestamps: Record<ChangeKey, number> = {
  orders: Date.now(),
  products: Date.now(),
  customers: Date.now(),
  pendingOrders: Date.now(),
  requestDecisions: Date.now(),
};

export function notifyChange(key: ChangeKey): void {
  timestamps[key] = Date.now();
}

export function getSnapshot(): Record<ChangeKey, number> {
  return { ...timestamps };
}
