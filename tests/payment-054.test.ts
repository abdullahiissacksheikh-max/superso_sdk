// 0.5.4 payment additions (backend ARCH-07): order references, the
// Idempotency-Key header, replay flag and backend payment error codes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Superso, ValidationError, PaymentErrorCodes, SupersoError } from '../index';
import { mockFetch } from './helpers';

const sdk = () => new Superso({ baseUrl: 'https://api.test/v1', apiKey: 'sp_test_key' });
const ok = (data: Record<string, unknown> = { status: 'approved' }) => () => ({ body: { success: true, message: '', data } });

test('order reference is sent as { collection, doc_id } and replaces the amount', async () => {
  const m = mockFetch(ok());
  try {
    await sdk().payment.purchase({ accountNo: '252610000000', referenceId: 'r1', order: { collection: 'orders', docId: 'o/1' } });
    await sdk().payment.preauthorize({ accountNo: '252610000000', referenceId: 'r2', order: { collection: 'orders', docId: 'o2' } });
    await sdk().payment.hpp.purchase({ accountNo: '252610000000', referenceId: 'r3', order: { collection: 'orders', docId: 'o3' } });
    await sdk().payment.stripe.paymentIntents.create({ orderId: 'o4', order: { collection: 'orders', docId: 'o4' } });
    assert.deepEqual(m.calls.map((c) => (c.body as Record<string, unknown>).order), [
      { collection: 'orders', doc_id: 'o/1' },
      { collection: 'orders', doc_id: 'o2' },
      { collection: 'orders', doc_id: 'o3' },
      { collection: 'orders', doc_id: 'o4' },
    ]);
    assert.equal((m.calls[0].body as Record<string, unknown>).amount, undefined);
  } finally {
    m.restore();
  }
});

test('amount is still required without an order; incomplete orders are rejected locally', async () => {
  const m = mockFetch(ok());
  try {
    await assert.rejects(() => sdk().payment.purchase({ accountNo: '252610000000', referenceId: 'r1' }), ValidationError);
    await assert.rejects(() => sdk().payment.purchase({ accountNo: '252610000000', referenceId: 'r1', order: { collection: '', docId: 'x' } }), ValidationError);
    await assert.rejects(() => sdk().payment.stripe.paymentIntents.create({ orderId: 'o1' }), ValidationError);
    assert.equal(m.calls.length, 0);
  } finally {
    m.restore();
  }
});

test('Idempotency-Key header: caller key forwarded; Stripe refunds always carry one', async () => {
  const m = mockFetch(ok({ id: 'x', status: 'succeeded' }));
  try {
    await sdk().payment.hpp.refund({ transactionId: 't1', amount: 1 }, { idempotencyKey: 'k-1' });
    await sdk().payment.stripe.refunds.create({ stripePaymentIntentId: 'pi_1', orderId: 'o1' });
    await sdk().payment.stripe.refunds.create({ stripePaymentIntentId: 'pi_1', orderId: 'o1' });
    await sdk().payment.purchase({ accountNo: '252610000000', amount: 1, referenceId: 'r1' });
    assert.equal(m.calls[0].headers['idempotency-key'], 'k-1');
    const a = m.calls[1].headers['idempotency-key'];
    const b = m.calls[2].headers['idempotency-key'];
    assert.ok(a && b && a !== b, 'a new key per refund call');
    assert.equal(m.calls[3].headers['idempotency-key'], undefined);
  } finally {
    m.restore();
  }
});

test('idempotent replay flag is surfaced', async () => {
  const m = mockFetch(ok({ status: 'approved', transaction_id: 't1', idempotent_replay: true }));
  try {
    const r = await sdk().payment.purchase({ accountNo: '252610000000', amount: 1, referenceId: 'r1' });
    assert.equal(r.idempotentReplay, true);
  } finally {
    m.restore();
  }
});

test('backend payment error codes are readable through backendCode', async () => {
  const cases: Array<[number, string]> = [
    [403, PaymentErrorCodes.TRUSTED_KEY_REQUIRED],
    [409, PaymentErrorCodes.IN_PROGRESS],
    [409, PaymentErrorCodes.INVALID_TRANSACTION_STATE],
    [422, PaymentErrorCodes.REFUND_EXCEEDS_ORIGINAL],
    [422, PaymentErrorCodes.ORDER_NOT_PAYABLE],
    [429, PaymentErrorCodes.RATE_LIMITED],
  ];
  for (const [status, code] of cases) {
    const m = mockFetch(() => ({ status, body: { success: false, error: { code, message: 'x', details: { required_permission: 'payments:server' } } } }));
    try {
      await assert.rejects(
        () => sdk().payment.hpp.refund({ transactionId: 't1', amount: 1 }),
        (e: unknown) => e instanceof SupersoError && e.backendCode === code && e.status === status
      );
    } finally {
      m.restore();
    }
  }
});
