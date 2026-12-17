import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MediaFrameCipher } from '../src/media/e2ee-crypto.js';

test('encrypted encoded frames, shared Dart vector, rotation and exact view bounds', async () => {
  const key = (n: number) => crypto.subtle.importKey('raw', new Uint8Array(32).fill(n), 'AES-GCM', false, ['encrypt', 'decrypt']);
  const a = new MediaFrameCipher(await key(7), 4);
  const b = new MediaFrameCipher(await key(7), 4);
  const plain = new Uint8Array([0,9,8,7,0]).subarray(1,4);
  const packet = await a.seal(plain);
  assert.deepEqual(await b.open(packet), plain);
  const padded = Buffer.concat([Buffer.alloc(7), Buffer.from(packet), Buffer.alloc(4)]);
  assert.deepEqual(await b.open(padded.subarray(7, -4)), plain);
  const vector = Uint8Array.from(atob('AAAABAMDAwMDAwMDAwMDAyz2pM3Uaw35HILM3z2yzb42S9I='), c => c.charCodeAt(0));
  assert.deepEqual(await b.open(vector), plain);
  vector[16] ^= 1;
  await assert.rejects(b.open(vector));
  a.rotate(await key(8), 5);
  await assert.rejects(a.open(packet));
  b.rotate(await key(8), 5);
  assert.deepEqual(await a.open(await b.seal(plain)), plain);
  assert.throws(() => a.attach({} as RTCRtpSender, 'send'));
});
