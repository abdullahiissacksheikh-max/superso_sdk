// 0.5.3 canonical URL contract (ARCH-05): exactly one /v1, centralized base
// validation, encoded ids, no phantom dashboard routes, backend error codes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Superso, ConfigurationError, UnsupportedOperationError, ValidationError, PermissionError } from '../index';
import { mockFetch } from './helpers';

const KEY = 'sp_test_key';
const paymentCalls: Array<[string, (s: Superso) => Promise<unknown>, string, string]> = [
  ['gateway.get', (s) => s.payment.gateway.get(), 'GET', '/v1/payment/gateway'],
  ['purchase', (s) => s.payment.purchase({ accountNo: '252610000000', amount: 1, currency: 'USD', referenceId: 'r1' }), 'POST', '/v1/payment/purchase'],
  ['reversal', (s) => s.payment.reversal({ transactionId: 't1' }), 'POST', '/v1/payment/reversal'],
  ['preauthorize', (s) => s.payment.preauthorize({ accountNo: '252610000000', amount: 1, currency: 'USD', referenceId: 'r1' }), 'POST', '/v1/payment/preauthorize'],
  ['commit', (s) => s.payment.commit({ transactionId: 't1' }), 'POST', '/v1/payment/commit'],
  ['cancel', (s) => s.payment.cancel({ transactionId: 't1' }), 'POST', '/v1/payment/cancel'],
  ['status', (s) => s.payment.status({ referenceId: 'r1' }), 'GET', '/v1/payment/status'],
  ['transaction', (s) => s.payment.transaction('t/1'), 'GET', '/v1/payment/transaction/t%2F1'],
  ['hpp.purchase', (s) => s.payment.hpp.purchase({ accountNo: '252610000000', amount: 1, currency: 'USD', referenceId: 'r1' }), 'POST', '/v1/payment/hpp/purchase'],
  ['hpp.refund', (s) => s.payment.hpp.refund({ transactionId: 't1' }), 'POST', '/v1/payment/refund'],
  ['stripe.pi.create', (s) => s.payment.stripe.paymentIntents.create({ amountMinor: 100, currency: 'usd', orderId: 'o1' }), 'POST', '/v1/stripe/payment-intents'],
  ['stripe.pi.get', (s) => s.payment.stripe.paymentIntents.get('pi_1'), 'GET', '/v1/stripe/payment-intents/pi_1'],
  ['stripe.pi.capture', (s) => s.payment.stripe.paymentIntents.capture('pi_1', {}), 'POST', '/v1/stripe/payment-intents/pi_1/capture'],
  ['stripe.pi.cancel', (s) => s.payment.stripe.paymentIntents.cancel('pi_1'), 'POST', '/v1/stripe/payment-intents/pi_1/cancel'],
  ['stripe.customers.create', (s) => s.payment.stripe.customers.create({ email: 'a@b.c', name: 'n' }), 'POST', '/v1/stripe/customers'],
  ['stripe.customers.get', (s) => s.payment.stripe.customers.get('cus_1'), 'GET', '/v1/stripe/customers/cus_1'],
  ['stripe.setupIntents.create', (s) => s.payment.stripe.setupIntents.create({ stripeCustomerId: 'cus_1' }), 'POST', '/v1/stripe/setup-intents'],
  ['stripe.checkout.create', (s) => s.payment.stripe.checkout.create({ mode: 'payment', lineItems: [{ priceId: 'p', quantity: 1 }], successUrl: 'https://x/s', cancelUrl: 'https://x/c', orderId: 'o1' } as never), 'POST', '/v1/stripe/checkout-sessions'],
  ['stripe.refunds.create', (s) => s.payment.stripe.refunds.create({ stripePaymentIntentId: 'pi_1', orderId: 'o1' }), 'POST', '/v1/stripe/refund'],
];

const okBody = () => ({ body: { success: true, message: '', data: { id: 'x', status: 'APPROVED', gateway: 'waafipay' } } });

for (const base of ['https://api.test/v1', 'https://api.test/v1/', 'https://api.test/v1//']) {
  test(`payment and Stripe use exactly one /v1 (base ${base})`, async () => {
    for (const [name, call, method, path] of paymentCalls) {
      const m = mockFetch(okBody);
      try {
        await call(new Superso({ baseUrl: base, apiKey: KEY }));
        assert.equal(m.calls.length, 1, name);
        assert.equal(m.calls[0].method, method, name);
        assert.equal(m.calls[0].url.pathname, path, name);
        assert.ok(!m.calls[0].url.pathname.includes('/v1/v1'), name);
      } finally {
        m.restore();
      }
    }
  });
}

test('unversioned base keeps the exact 0.5.2 payment wire URLs and warns', async () => {
  const warn = console.warn; const warnings: string[] = [];
  console.warn = (m: string) => { warnings.push(String(m)); };
  const m = mockFetch(okBody);
  try {
    const s = new Superso({ baseUrl: 'https://legacy.test', apiKey: KEY });
    await s.payment.gateway.get();
    await s.auth.login({ email: 'a@b.c', password: 'p' }).catch(() => {});
    assert.equal(m.calls[0].url.pathname, '/v1/payment/gateway');
    assert.equal(m.calls[1].url.pathname, '/auth/login');
    assert.ok(warnings.some((w) => w.includes('no API version segment')));
  } finally {
    m.restore(); console.warn = warn;
  }
});

test('base URL validation', () => {
  for (const bad of ['', '   ', 'api.test/v1', 'ftp://x/v1', 'https://h/v1?x=1', 'https://h/v1#f', 'https://u:p@h/v1', 'https://h/v1/v1', 'https://h/a//v1', 'https://h/../v1']) {
    assert.throws(() => new Superso({ baseUrl: bad, apiKey: KEY }), (e: unknown) => e instanceof ConfigurationError && e instanceof Error, bad);
  }
  assert.throws(() => new Superso({ baseUrl: '' }), /baseUrl` is required to initialize the SDK/);
  for (const good of ['https://api.superso.live/v1', 'http://localhost:8081/v1', '/api/v1']) {
    assert.doesNotThrow(() => new Superso({ baseUrl: good, apiKey: KEY }), good);
  }
});

test('resource ids are encoded; empty, "." and ".." are rejected', async () => {
  const m = mockFetch(okBody);
  try {
    const s = new Superso({ baseUrl: 'https://api.test/v1', apiKey: KEY });
    await s.auth.users.get('../auth/me');
    await s.database.documents.get('notes', 'a?b#c');
    assert.equal(m.calls[0].url.pathname, '/v1/users/..%2Fauth%2Fme');
    assert.equal(m.calls[1].url.pathname, '/v1/database/collections/notes/documents/a%3Fb%23c');
    await assert.rejects(s.auth.users.get('..'), ValidationError);
    await assert.rejects(async () => s.database.documents.get('notes', ''), ValidationError);
    assert.equal(m.calls.length, 2);
  } finally {
    m.restore();
  }
});

test('dashboard-only queue/logs methods make no request', async () => {
  const m = mockFetch(okBody);
  try {
    const s = new Superso({ baseUrl: 'https://api.test/v1', apiKey: KEY });
    for (const call of [() => s.notification.queue.statistics(), () => s.notification.queue.worker(), () => s.notification.queue.history(), () => s.notification.queue.get('q1'), () => s.notification.logs()]) {
      await assert.rejects(call(), UnsupportedOperationError);
    }
    assert.equal(m.calls.length, 0);
  } finally {
    m.restore();
  }
});

test('payment reference is validated client-side (invoiceId accepted for purchase/HPP)', async () => {
  const m = mockFetch(okBody);
  try {
    const s = new Superso({ baseUrl: 'https://api.test/v1', apiKey: KEY });
    await assert.rejects(s.payment.purchase({ accountNo: '1', amount: 1 }), ValidationError);
    await assert.rejects(s.payment.preauthorize({ accountNo: '1', amount: 1, invoiceId: 'i' } as never), ValidationError);
    await s.payment.purchase({ accountNo: '1', amount: 1, invoiceId: 'inv-1' });
    assert.equal(m.calls.length, 1);
  } finally {
    m.restore();
  }
});

test('backend error code and required permission are exposed', async () => {
  const m = mockFetch(() => ({ status: 403, body: { success: false, error: { code: 'INSUFFICIENT_PERMISSIONS', message: 'API key does not have the required permission', details: { required_permission: 'users:admin', granted_permissions: ['read'] } } } }));
  try {
    const s = new Superso({ baseUrl: 'https://api.test/v1', apiKey: KEY });
    const err = await s.auth.users.list().catch((e) => e);
    assert.ok(err instanceof PermissionError);
    assert.equal(err.code, 'PERMISSION_ERROR');
    assert.equal(err.backendCode, 'INSUFFICIENT_PERMISSIONS');
    assert.equal(err.requiredPermission, 'users:admin');
  } finally {
    m.restore();
  }
});
