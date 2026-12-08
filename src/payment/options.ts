import { CallOptions } from './types.js';
import { OrderReference } from './requests.js';

/**
 * Builds the HttpClient request options for a payment call: the abort
 * signal and, when given (or `autoKey` is set), the `Idempotency-Key`
 * header (0.5.4, backend ARCH-07).
 */
export function paymentRequestOptions(options?: CallOptions, autoKey = false): { signal?: AbortSignal; headers?: Record<string, string> } {
  let key = options?.idempotencyKey?.trim();
  if (!key && autoKey) key = newIdempotencyKey();
  return key ? { signal: options?.signal, headers: { 'Idempotency-Key': key } } : { signal: options?.signal };
}

/** Wire shape of an order reference (`{ collection, doc_id }`). */
export function orderWire(order?: OrderReference): { collection: string; doc_id: string } | undefined {
  return order ? { collection: order.collection, doc_id: order.docId } : undefined;
}

function newIdempotencyKey(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string; getRandomValues?: (a: Uint8Array) => Uint8Array } }).crypto;
  if (c?.randomUUID) return c.randomUUID();
  if (c?.getRandomValues) {
    return Array.from(c.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
  }
  return `sdk-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`;
}
