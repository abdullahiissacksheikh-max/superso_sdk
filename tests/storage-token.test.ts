// storage.file.createToken — POST /v1/storage/files/:fileId/tokens
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Superso } from '../index';
import { mockFetch } from './helpers';

const KEY = 'sp_test_key';
const BASE = 'https://api.test/v1';
const sdk = () => new Superso({ baseUrl: BASE, apiKey: KEY });

const tokenResp = {
  id: 'tok-1',
  file_id: 'file-1',
  token: 'abc123',
  signed_url: 'https://cdn.example.com/file-1?sig=abc',
  max_downloads: null,
  download_count: 0,
  ip_whitelist: [],
  expires_at: '2026-12-16T00:00:00Z',
  is_revoked: false,
  created_at: '2026-12-15T00:00:00Z',
};

test('storage.file.createToken posts to /v1/storage/files/:fileId/tokens with defaults', async () => {
  const m = mockFetch(() => ({ status: 201, body: { success: true, message: 'token created', data: tokenResp } }));
  try {
    const res = await sdk().storage.file.createToken('file-1');
    assert.equal(res.data?.id, 'tok-1');
    assert.equal(res.data?.signed_url, tokenResp.signed_url);
    assert.equal(m.calls.length, 1);
    assert.equal(m.calls[0].method, 'POST');
    assert.equal(m.calls[0].url.pathname, '/v1/storage/files/file-1/tokens');
    assert.equal((m.calls[0].body as { expires_in: number }).expires_in, 3600);
  } finally {
    m.restore();
  }
});

test('storage.file.createToken forwards expiresIn and maxDownloads', async () => {
  const m = mockFetch(() => ({ status: 201, body: { success: true, message: 'token created', data: tokenResp } }));
  try {
    await sdk().storage.file.createToken('file-1', { expiresIn: 7200, maxDownloads: 5 });
    const body = m.calls[0].body as Record<string, unknown>;
    assert.equal(body.expires_in, 7200);
    assert.equal(body.max_downloads, 5);
  } finally {
    m.restore();
  }
});

test('storage.file.createToken forwards ipWhitelist', async () => {
  const m = mockFetch(() => ({ status: 201, body: { success: true, message: 'token created', data: tokenResp } }));
  try {
    await sdk().storage.file.createToken('file-1', { ipWhitelist: ['10.0.0.1'] });
    const body = m.calls[0].body as Record<string, unknown>;
    assert.deepEqual(body.ip_whitelist, ['10.0.0.1']);
  } finally {
    m.restore();
  }
});

test('resumable upload sends binary bytes and decodes completion', async () => {
  const m = mockFetch(() => ({ status: 200, body: { success: true, data: { file_id: 'f' } } }));
  try {
    const uploads = sdk().storage.uploads;
    await uploads.putPart('u', 0, new Uint8Array([0, 255, 1]));
    assert.deepEqual(m.calls[0].body, { data: 'AP8B' });
    assert.equal((await uploads.complete('u')).data?.file_id, 'f');
    await uploads.abort('u');
    assert.deepEqual(m.calls.map(c => [c.method, c.url.pathname]), [
      ['PUT', '/v1/storage/uploads/u/parts/0'],
      ['POST', '/v1/storage/uploads/u/complete'],
      ['DELETE', '/v1/storage/uploads/u'],
    ]);
  } finally { m.restore(); }
});
