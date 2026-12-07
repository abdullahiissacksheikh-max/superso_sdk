import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FacebookModule } from '../src/auth/facebook';
import { GoogleModule } from '../src/auth/google';
import { createPkcePair } from '../src/auth/pkce';
import { API_KEY, mockFetch, newClient } from './helpers';

const providers = [
  ['google', GoogleModule],
  ['facebook', FacebookModule],
] as const;

for (const [provider, Module] of providers) {
  test(`${provider} start posts the redirect URI and challenge without storing tokens`, async () => {
    const data = { authorization_url: 'https://provider.test/consent', expires_in: 600 };
    const mock = mockFetch(() => ({ body: { success: true, data } }));
    try {
      const client = newClient(null);
      const body = { redirect_uri: 'app://callback', code_challenge: 'challenge' };
      const res = await new Module(client).start(body);
      assert.deepEqual(res.data, data);
      assert.equal(mock.calls.length, 1);
      assert.equal(mock.calls[0].method, 'POST');
      assert.equal(mock.calls[0].url.pathname, `/v1/auth/${provider}/start`);
      assert.deepEqual(mock.calls[0].body, body);
      assert.equal(mock.calls[0].headers['x-api-key'], API_KEY);
      assert.equal(client.getAccessToken(), undefined);
    } finally { mock.restore(); }
  });

  test(`${provider} complete posts code and verifier and captures tokens`, async () => {
    const data = { user: { id: 'u1' }, access_token: 'a', refresh_token: 'r', token_type: 'Bearer', expires_in: 3600 };
    const mock = mockFetch(() => ({ body: { success: true, data } }));
    try {
      const client = newClient(null);
      await new Module(client).complete({ code: 'c', code_verifier: 'v' });
      assert.equal(mock.calls[0].url.pathname, `/v1/auth/${provider}/complete`);
      assert.deepEqual(mock.calls[0].body, { code: 'c', code_verifier: 'v' });
      assert.equal(client.getAccessToken(), 'a');
      assert.equal(client.getRefreshToken(), 'r');
    } finally { mock.restore(); }
  });

  test(`${provider} start and complete are not retried`, async () => {
    const mock = mockFetch(() => ({ status: 503, body: { success: false, message: 'down' } }));
    try {
      const module = new Module(newClient(null));
      await assert.rejects(module.start({ redirect_uri: 'app://callback', code_challenge: 'x' }));
      await assert.rejects(module.complete({ code: 'c', code_verifier: 'v' }));
      assert.equal(mock.calls.length, 2);
    } finally { mock.restore(); }
  });
}

test('createPkcePair returns an S256 pair in the allowed alphabet', async () => {
  const a = await createPkcePair();
  const b = await createPkcePair();
  assert.ok(/^[A-Za-z0-9._~-]{43,128}$/.test(a.code_verifier));
  assert.ok(/^[A-Za-z0-9_-]{43}$/.test(a.code_challenge));
  assert.notEqual(a.code_verifier, b.code_verifier);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(a.code_verifier));
  const expected = btoa(String.fromCharCode(...new Uint8Array(digest))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  assert.equal(a.code_challenge, expected);
});
