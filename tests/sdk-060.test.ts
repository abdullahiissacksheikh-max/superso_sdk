// 0.6.0 (ARCH-10): users.create, auth devices, inbox ownership, typed
// authorization errors mapped centrally for every module.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  Superso,
  AuthenticationError,
  AuthorizationErrorCodes,
  InboxError,
  PermissionError,
  PolicyDeniedError,
  ServerError,
  TrustedKeyRequiredError,
  UserTokenRequiredError,
  ValidationError,
} from '../index';
import { mockFetch, MockResponse } from './helpers';

const KEY = 'sp_test_key';
const BASE = 'https://api.test/v1';
const sdk = (token?: string) => new Superso({ baseUrl: BASE, apiKey: KEY, accessToken: token });

const coded = (status: number, code: string, details?: Record<string, unknown>): MockResponse => ({
  status,
  body: { success: false, error: { code, message: `${code} message`, ...(details ? { details } : {}) } },
});

test('auth.users.create posts /v1/users with the backend field names', async () => {
  const m = mockFetch(() => ({ status: 201, body: { success: true, message: 'User created', data: { id: 'u1' } } }));
  try {
    const s = sdk('admin-jwt');
    const res = await s.auth.users.create({ email: ' a@b.c ', fullName: 'Ada', password: 'pw-placeholder', metadata: { plan: 'pro' } });
    assert.equal((res.data as { id: string }).id, 'u1');
    await s.auth.users.create({ phone: '+252610000000' });
    assert.equal(m.calls.length, 2);
    assert.equal(m.calls[0].method, 'POST');
    assert.equal(m.calls[0].url.pathname, '/v1/users');
    assert.deepEqual(m.calls[0].body, { email: 'a@b.c', full_name: 'Ada', password: 'pw-placeholder', metadata: { plan: 'pro' } });
    assert.deepEqual(m.calls[1].body, { phone: '+252610000000' });
    assert.equal(m.calls[0].headers['authorization'], 'Bearer admin-jwt');
  } finally {
    m.restore();
  }
});

test('auth.users.create requires email or phone before any request', async () => {
  const m = mockFetch();
  try {
    const s = sdk();
    await assert.rejects(s.auth.users.create({ fullName: 'x' }), ValidationError);
    await assert.rejects(s.auth.users.create({ email: '  ', phone: '' }), ValidationError);
    assert.equal(m.calls.length, 0);
  } finally {
    m.restore();
  }
});

test('auth.users.create denied by policy → PolicyDeniedError with policy name', async () => {
  const m = mockFetch(() => coded(403, 'POLICY_DENIED', { policy: 'users.create' }));
  try {
    const err = await sdk('user-jwt').auth.users.create({ email: 'a@b.c' }).catch((e) => e);
    assert.ok(err instanceof PolicyDeniedError);
    assert.ok(err instanceof PermissionError, 'still a PermissionError');
    assert.equal(err.status, 403);
    assert.equal(err.code, 'PERMISSION_ERROR');
    assert.equal(err.backendCode, 'POLICY_DENIED');
    assert.equal(err.policy, 'users.create');
    assert.equal(err.name, 'PolicyDeniedError');
  } finally {
    m.restore();
  }
});

test('auth.devices list/trust/untrust hit /v1/auth/devices* with encoded ids', async () => {
  const m = mockFetch(() => ({ body: { success: true, message: 'ok', data: [] } }));
  try {
    const s = sdk('user-jwt');
    await s.auth.devices.list();
    await s.auth.devices.trust('d/1');
    await s.auth.devices.untrust('d1');
    assert.deepEqual(
      m.calls.map((c) => [c.method, c.url.pathname]),
      [
        ['GET', '/v1/auth/devices'],
        ['POST', '/v1/auth/devices/d%2F1/trust'],
        ['DELETE', '/v1/auth/devices/d1/trust'],
      ]
    );
    await assert.rejects(s.auth.devices.trust('..'), ValidationError);
    assert.equal(m.calls.length, 3);
  } finally {
    m.restore();
  }
});

test('inbox: user_id is optional and sent only when given', async () => {
  const m = mockFetch();
  try {
    const s = sdk('user-jwt');
    await s.notification.inbox.list();
    await s.notification.inbox.count();
    await s.notification.inbox.readAll();
    await s.notification.inbox.archiveAll();
    await s.notification.inbox.deleteAll();
    await s.notification.inbox.readAll('u1');
    await s.notification.inbox.list({ user_id: 'u1' });
    assert.equal(m.calls[0].url.search, '');
    assert.equal(m.calls[1].url.search, '');
    assert.deepEqual(m.calls[2].body, {});
    assert.deepEqual(m.calls[3].body, {});
    assert.deepEqual(m.calls[4].body, {});
    assert.equal(m.calls[4].method, 'DELETE');
    assert.equal(m.calls[4].url.pathname, '/v1/notifications/inbox/delete-all');
    assert.deepEqual(m.calls[5].body, { user_id: 'u1' });
    assert.equal(m.calls[6].url.searchParams.get('user_id'), 'u1');
  } finally {
    m.restore();
  }
});

test('inbox: FORBIDDEN_USER keeps the module error type with backendCode', async () => {
  const m = mockFetch(() => coded(403, 'FORBIDDEN_USER'));
  try {
    const err = await sdk('user-jwt').notification.inbox.readAll('someone-else').catch((e) => e);
    assert.ok(err instanceof InboxError);
    assert.equal(err.status, 403);
    assert.equal(err.backendCode, AuthorizationErrorCodes.FORBIDDEN_USER);
  } finally {
    m.restore();
  }
});

test('inbox: typed authorization errors pass through the notification wrapper', async () => {
  let next: MockResponse = coded(401, 'MISSING_ACCESS_TOKEN');
  const m = mockFetch(() => next);
  try {
    const s = sdk();
    const e1 = await s.notification.inbox.list({ user_id: 'u1' }).catch((e) => e);
    assert.ok(e1 instanceof UserTokenRequiredError);
    assert.ok(e1 instanceof AuthenticationError);
    assert.equal(e1.backendCode, 'MISSING_ACCESS_TOKEN');

    next = coded(403, 'TRUSTED_KEY_REQUIRED');
    const e2 = await s.notification.inbox.listAll().catch((e) => e);
    assert.ok(e2 instanceof TrustedKeyRequiredError);
    assert.ok(e2 instanceof PermissionError);

    next = coded(403, 'POLICY_DENIED', { policy: 'notifications.send' });
    const e3 = await s.notification.send({ channel: 'email', recipient_id: 'u1', subject: 's', body: 'b' } as never).catch((e) => e);
    assert.ok(e3 instanceof PolicyDeniedError);
    assert.equal(e3.policy, 'notifications.send');

    next = coded(503, 'POLICY_UNAVAILABLE');
    const e4 = await s.notification.inbox.count().catch((e) => e);
    assert.ok(e4 instanceof ServerError);
    assert.equal(e4.backendCode, 'POLICY_UNAVAILABLE');
  } finally {
    m.restore();
  }
});

test('typed authorization errors from database, storage, AI and payment', async () => {
  let next: MockResponse = coded(403, 'POLICY_DENIED', { policy: 'database.manage' });
  const m = mockFetch(() => next);
  try {
    const s = sdk('user-jwt');
    const db = await s.database.collections.delete('roles').catch((e) => e);
    assert.ok(db instanceof PolicyDeniedError, String(db?.name));
    assert.equal(db.policy, 'database.manage');

    next = coded(403, 'POLICY_DENIED', { policy: 'storage.manage' });
    const st = await s.storage.bucket.list().catch((e) => e);
    assert.ok(st instanceof PolicyDeniedError, String(st?.name));

    next = coded(503, 'POLICY_UNAVAILABLE');
    const ai = await s.ai.chat.create({ messages: [{ role: 'user', content: 'hi' }] }).catch((e) => e);
    assert.ok(ai instanceof ServerError, String(ai?.name));
    assert.equal(ai.backendCode, 'POLICY_UNAVAILABLE');

    next = coded(403, 'TRUSTED_KEY_REQUIRED', { required_permission: 'payments:server' });
    const pay = await s.payment.commit({ transactionId: 't1' }).catch((e) => e);
    assert.ok(pay instanceof TrustedKeyRequiredError, String(pay?.name));
    assert.equal(pay.requiredPermission, 'payments:server');

    next = coded(422, 'ROLE_SOURCE_NOT_PROTECTED');
    const rs = await s.database.collections.delete('roles').catch((e) => e);
    assert.ok(rs instanceof ValidationError);
    assert.equal(rs.backendCode, AuthorizationErrorCodes.ROLE_SOURCE_NOT_PROTECTED);
  } finally {
    m.restore();
  }
});

test('plain 401/403 keep their existing classes', async () => {
  let next: MockResponse = coded(403, 'INSUFFICIENT_PERMISSIONS');
  const m = mockFetch(() => next);
  try {
    const s = sdk();
    const e1 = await s.auth.users.list().catch((e) => e);
    assert.equal(e1.constructor, PermissionError);
    next = coded(401, 'INVALID_ACCESS_TOKEN');
    const e2 = await s.auth.users.list().catch((e) => e);
    assert.equal(e2.constructor, AuthenticationError);
  } finally {
    m.restore();
  }
});

test('authorization error code constants', () => {
  assert.deepEqual(Object.keys(AuthorizationErrorCodes).sort(), [
    'FORBIDDEN_USER',
    'MISSING_ACCESS_TOKEN',
    'POLICY_DENIED',
    'POLICY_UNAVAILABLE',
    'ROLE_SOURCE_IN_USE',
    'ROLE_SOURCE_NOT_PROTECTED',
    'TRUSTED_KEY_REQUIRED',
    'USER_ID_REQUIRED',
  ]);
  for (const [k, v] of Object.entries(AuthorizationErrorCodes)) assert.equal(k, v);
});
