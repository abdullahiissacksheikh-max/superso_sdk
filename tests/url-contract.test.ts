// Canonical URL contract (0.5.3 ARCH-05; strict base in 0.6.0): exactly one /v1, centralized base
// validation, encoded ids, no phantom dashboard routes, backend error codes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Superso, ConfigurationError, ValidationError, PermissionError } from '../index';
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

test('0.6.0: an unversioned base throws ConfigurationError (no payment /v1 compatibility)', async () => {
  for (const bad of ['https://legacy.test', 'https://legacy.test/', 'https://legacy.test/api', '/api', 'http://localhost:8081']) {
    assert.throws(
      () => new Superso({ baseUrl: bad, apiKey: KEY }),
      (e: unknown) => e instanceof ConfigurationError && /must include the API version, e\.g\. https:\/\/api\.superso\.live\/v1/.test((e as Error).message),
      bad
    );
  }
  // Explicit opt-out for prefix proxies: used exactly as given, no /v1 added.
  const m = mockFetch(okBody);
  try {
    const s = new Superso({ baseUrl: 'https://proxy.test/superso', apiKey: KEY, allowUnversionedBaseUrl: true });
    await s.payment.gateway.get();
    await s.auth.login({ email: 'a@b.c', password: 'p' }).catch(() => {});
    assert.equal(m.calls[0].url.pathname, '/superso/payment/gateway');
    assert.equal(m.calls[1].url.pathname, '/superso/auth/login');
  } finally {
    m.restore();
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

test('0.6.0: dashboard-only queue/logs methods are removed', () => {
  const s = new Superso({ baseUrl: 'https://api.test/v1', apiKey: KEY });
  const queue = s.notification.queue as unknown as Record<string, unknown>;
  for (const name of ['get', 'statistics', 'worker', 'history']) assert.equal(queue[name], undefined, name);
  assert.equal((s.notification as unknown as Record<string, unknown>).logs, undefined);
  assert.equal(typeof s.notification.queue.list, 'function');
  assert.equal(typeof s.notification.queue.cancel, 'function');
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
