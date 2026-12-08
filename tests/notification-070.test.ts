// 0.7.0: queue.retry, preferences.categories/languages/preview,
// event templates/test, channels.list/get.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  Superso,
  DeliveryError,
  EventError,
  ProviderError,
  TrustedKeyRequiredError,
  UserTokenRequiredError,
  ValidationError,
} from '../index';
import { mockFetch } from './helpers';

const sdk = (token?: string) => new Superso({ baseUrl: 'https://api.test/v1', apiKey: 'sp_test_key', accessToken: token });
const ok = (data: unknown = null) => () => ({ body: { success: true, message: 'ok', data } });

test('queue.retry posts /queue/:id/retry with an encoded id', async () => {
  const m = mockFetch(ok());
  try {
    const res = await sdk().notification.queue.retry('q/1 2');
    assert.equal(res.success, true);
    assert.equal(m.calls[0].method, 'POST');
    assert.equal(m.calls[0].url.pathname, '/v1/notifications/queue/q%2F1%202/retry');
  } finally {
    m.restore();
  }
});

test('queue.retry validates id and maps failures to DeliveryError', async () => {
  const m = mockFetch(() => ({ status: 404, body: { success: false, message: 'queue item not found' } }));
  try {
    const s = sdk();
    assert.throws(() => s.notification.queue.retry(''), ValidationError);
    assert.equal(m.calls.length, 0);
    await assert.rejects(s.notification.queue.retry('q1'), DeliveryError);
  } finally {
    m.restore();
  }
});

test('preferences.categories sends user_id only when given', async () => {
  const cats = [{ key: 'marketing', name: 'Marketing', enabled: true }];
  const m = mockFetch(ok(cats));
  try {
    const s = sdk('user-jwt');
    const res = await s.notification.preferences.categories();
    assert.deepEqual(res.data, cats);
    await s.notification.preferences.categories('u 1');
    assert.equal(m.calls[0].method, 'GET');
    assert.equal(m.calls[0].url.pathname, '/v1/notifications/preferences/categories');
    assert.equal(m.calls[0].url.search, '');
    assert.equal(m.calls[0].headers['authorization'], 'Bearer user-jwt');
    assert.equal(m.calls[1].url.searchParams.get('user_id'), 'u 1');
  } finally {
    m.restore();
  }
});

test('preferences.languages gets /preferences/languages', async () => {
  const m = mockFetch(ok([{ value: 'en', label: 'English' }]));
  try {
    const res = await sdk().notification.preferences.languages();
    assert.equal(res.data?.[0].value, 'en');
    assert.equal(m.calls[0].method, 'GET');
    assert.equal(m.calls[0].url.pathname, '/v1/notifications/preferences/languages');
  } finally {
    m.restore();
  }
});

test('preferences.preview posts only the supplied fields', async () => {
  const m = mockFetch(ok({ will_receive: false, blocked_by: 'channel_disabled', channels: { email: false }, notes: [] }));
  try {
    const s = sdk('user-jwt');
    const res = await s.notification.preferences.preview({ channel: 'email', category: 'marketing' });
    assert.equal(res.data?.will_receive, false);
    await s.notification.preferences.preview();
    await s.notification.preferences.preview({ user_id: 'u1', channel: 'push' });
    assert.equal(m.calls[0].method, 'POST');
    assert.equal(m.calls[0].url.pathname, '/v1/notifications/preferences/preview');
    assert.deepEqual(m.calls[0].body, { channel: 'email', category: 'marketing' });
    assert.deepEqual(m.calls[1].body, {});
    assert.deepEqual(m.calls[2].body, { user_id: 'u1', channel: 'push' });
  } finally {
    m.restore();
  }
});

test('getEventTemplates gets /events/:id/templates and returns {items,total}', async () => {
  const data = { items: [{ channel: 'email', template_slug: 'welcome', is_template_active: true }], total: 1 };
  const m = mockFetch(ok(data));
  try {
    const s = sdk();
    const res = await s.notification.getEventTemplates('e/1');
    assert.deepEqual(res.data, data);
    assert.equal(m.calls[0].method, 'GET');
    assert.equal(m.calls[0].url.pathname, '/v1/notifications/events/e%2F1/templates');
    assert.throws(() => s.notification.getEventTemplates(''), ValidationError);
    assert.equal(m.calls.length, 1);
  } finally {
    m.restore();
  }
});

test('testEvent posts /events/:id/test with the request body', async () => {
  const m = mockFetch(ok({ event_id: 'e1', event_key: 'k', is_dry_run: true, deliveries: [] }));
  try {
    const req = { recipient_id: 'u1', context: { name: 'Ada' }, channels: ['email' as const], dry_run: true };
    const res = await sdk().notification.testEvent('e 1', req);
    assert.equal(res.data?.is_dry_run, true);
    assert.equal(m.calls[0].method, 'POST');
    assert.equal(m.calls[0].url.pathname, '/v1/notifications/events/e%201/test');
    assert.deepEqual(m.calls[0].body, req);
  } finally {
    m.restore();
  }
});

test('testEvent validates id and recipient_id and maps failures to EventError', async () => {
  const m = mockFetch(() => ({ status: 404, body: { success: false, message: 'event not found' } }));
  try {
    const s = sdk();
    assert.throws(() => s.notification.testEvent('', { recipient_id: 'u1' }), ValidationError);
    assert.throws(() => s.notification.testEvent('e1', { recipient_id: '' }), ValidationError);
    assert.equal(m.calls.length, 0);
    await assert.rejects(s.notification.testEvent('e1', { recipient_id: 'u1' }), EventError);
  } finally {
    m.restore();
  }
});

test('channels.list and channels.get hit /channels with an encoded channel', async () => {
  const detail = { channel: 'email', name: 'Email', description: 'Email delivery', enabled: true };
  const m = mockFetch((req) => ({ body: { success: true, message: 'ok', data: req.url.pathname.endsWith('/channels') ? [detail] : detail } }));
  try {
    const s = sdk();
    const list = await s.notification.channels.list();
    assert.deepEqual(list.data, [detail]);
    const one = await s.notification.channels.get('email');
    assert.deepEqual(one.data, detail);
    await s.notification.channels.get('a/b' as 'email');
    assert.equal(m.calls[0].method, 'GET');
    assert.equal(m.calls[0].url.pathname, '/v1/notifications/channels');
    assert.equal(m.calls[1].url.pathname, '/v1/notifications/channels/email');
    assert.equal(m.calls[2].url.pathname, '/v1/notifications/channels/a%2Fb');
    assert.throws(() => s.notification.channels.get('' as 'email'), ValidationError);
    assert.equal(m.calls.length, 3);
  } finally {
    m.restore();
  }
});

// ── 0.7.0: user-scoped preferences and devices ─────────────────────────────

test('preferences get/update/reset send user_id only when given', async () => {
  const m = mockFetch(ok({}));
  try {
    const p = sdk('user-jwt').notification.preferences;
    await p.get();
    await p.get({ user_id: 'u1' });
    await p.update({ email_enabled: false });
    await p.update({ user_id: 'u1', push_enabled: true });
    await p.update({ user_id: '', sms_enabled: true });
    await p.reset();
    await p.reset({ user_id: 'u1' });
    assert.equal(m.calls[0].method, 'GET');
    assert.equal(m.calls[0].url.pathname, '/v1/notifications/preferences');
    assert.equal(m.calls[0].url.search, '');
    assert.equal(m.calls[1].url.searchParams.get('user_id'), 'u1');
    assert.equal(m.calls[2].method, 'PATCH');
    assert.deepEqual(m.calls[2].body, { email_enabled: false });
    assert.deepEqual(m.calls[3].body, { user_id: 'u1', push_enabled: true });
    assert.deepEqual(m.calls[4].body, { sms_enabled: true });
    assert.equal(m.calls[5].method, 'POST');
    assert.equal(m.calls[5].url.pathname, '/v1/notifications/preferences/reset');
    assert.deepEqual(m.calls[5].body, {});
    assert.deepEqual(m.calls[6].body, { user_id: 'u1' });
  } finally {
    m.restore();
  }
});

test('devices.register/list send user_id only when given; token and platform still required', async () => {
  const m = mockFetch(ok({}));
  try {
    const d = sdk('user-jwt').notification.devices;
    await d.register({ device_token: 't1', platform: 'android' });
    await d.register({ user_id: 'u1', device_token: 't2', platform: 'ios' });
    await d.list();
    assert.deepEqual(m.calls[0].body, { device_token: 't1', platform: 'android' });
    assert.deepEqual(m.calls[1].body, { user_id: 'u1', device_token: 't2', platform: 'ios' });
    assert.equal(m.calls[2].url.pathname, '/v1/notifications/devices');
    assert.equal(m.calls[2].url.search, '');
    assert.throws(() => d.register({ device_token: '', platform: 'android' }), ValidationError);
    assert.throws(() => d.update('', {}), ValidationError);
    assert.throws(() => d.unregister(''), ValidationError);
    assert.equal(m.calls.length, 3);
  } finally {
    m.restore();
  }
});

const coded = (status: number, code: string) => () => ({
  status,
  body: { success: false, error: { code, message: `${code} message` } },
});

test('preferences/devices: FORBIDDEN_USER and 415 keep the module error with status and backendCode', async () => {
  let m = mockFetch(coded(403, 'FORBIDDEN_USER'));
  try {
    const err = await sdk('user-jwt').notification.preferences.get({ user_id: 'someone-else' }).catch((e) => e);
    assert.ok(err instanceof ProviderError);
    assert.equal(err.status, 403);
    assert.equal(err.backendCode, 'FORBIDDEN_USER');
  } finally {
    m.restore();
  }
  m = mockFetch(coded(415, 'UNSUPPORTED_MEDIA_TYPE'));
  try {
    const err = await sdk().notification.devices.register({ device_token: 't', platform: 'web' }).catch((e) => e);
    assert.ok(err instanceof ProviderError);
    assert.equal(err.status, 415);
    assert.equal(err.backendCode, 'UNSUPPORTED_MEDIA_TYPE');
  } finally {
    m.restore();
  }
});

test('preferences.listAll / devices: TRUSTED_KEY_REQUIRED and MISSING_ACCESS_TOKEN pass through typed', async () => {
  let m = mockFetch(coded(403, 'TRUSTED_KEY_REQUIRED'));
  try {
    await assert.rejects(sdk('user-jwt').notification.preferences.listAll(), TrustedKeyRequiredError);
  } finally {
    m.restore();
  }
  m = mockFetch(coded(401, 'MISSING_ACCESS_TOKEN'));
  try {
    await assert.rejects(sdk().notification.devices.list(), UserTokenRequiredError);
  } finally {
    m.restore();
  }
});
