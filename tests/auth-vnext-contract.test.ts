import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EmailModule } from '../src/auth/email';
import { ProfileModule } from '../src/auth/profile';
import { PhoneModule } from '../src/auth/phone';
import { errorFromResponse, PermissionError, RateLimitError } from '../src/errors/SupersoError';
import { API_KEY, USER_JWT, mockFetch, newClient } from './helpers';

test('phone-only account may request verified email linking without a password', async () => {
  const mock = mockFetch();
  try {
    const email = new EmailModule(newClient());
    await email.change({ new_email: 'new@example.test' });
    assert.equal(mock.calls.length, 1);
    assert.equal(mock.calls[0].url.pathname, '/v1/auth/email/change');
    assert.deepEqual(mock.calls[0].body, { new_email: 'new@example.test' });
    assert.equal(mock.calls[0].headers['x-api-key'], API_KEY);
    assert.equal(mock.calls[0].headers.authorization, `Bearer ${USER_JWT}`);
  } finally {
    mock.restore();
  }
});

test('password account retains its existing email-change request shape', async () => {
  const mock = mockFetch();
  try {
    await new EmailModule(newClient()).change({ new_email: 'new@example.test', password: 'current-password' });
    assert.deepEqual(mock.calls[0].body, { new_email: 'new@example.test', password: 'current-password' });
  } finally {
    mock.restore();
  }
});

test('project metadata remains an optional profile request field', async () => {
  const mock = mockFetch();
  try {
    await new ProfileModule(newClient()).update({ full_name: 'A', metadata: { grade: 4 } });
    assert.deepEqual(mock.calls[0].body, { full_name: 'A', metadata: { grade: 4 } });
    assert.equal(mock.calls[0].url.pathname, '/v1/auth/profile');
  } finally {
    mock.restore();
  }
});

test('first phone login can supply project metadata without changing the route', async () => {
  const mock = mockFetch();
  try {
    await new PhoneModule(newClient()).login({ phone: '+252615000001', code: '012345', metadata: { grade: 4 } });
    assert.equal(mock.calls[0].url.pathname, '/v1/auth/phone/login');
    assert.deepEqual(mock.calls[0].body, { phone: '+252615000001', code: '012345', metadata: { grade: 4 } });
  } finally { mock.restore(); }
});

test('policy errors expose backend code and retry delay without automatic retry', () => {
  const forbidden = errorFromResponse(403, 'Disabled', { error: 'AUTH_PROVIDER_DISABLED' });
  assert.ok(forbidden instanceof PermissionError);
  assert.equal(forbidden.backendCode, 'AUTH_PROVIDER_DISABLED');
  const throttled = errorFromResponse(429, 'Wait', { error: 'OTP_COOLDOWN', retry_after: 60 });
  assert.ok(throttled instanceof RateLimitError);
  assert.equal(throttled.backendCode, 'OTP_COOLDOWN');
  assert.equal(throttled.retryAfterSeconds, 60);
});
