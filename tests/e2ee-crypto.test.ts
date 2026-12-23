import assert from 'node:assert/strict';
import { test } from 'node:test';
import { E2EECrypto } from '../src/media/e2ee-crypto.js';

// ── helpers ───────────────────────────────────────────────────────────────────

function randomPayload(len = 64): Uint8Array {
  return globalThis.crypto.getRandomValues(new Uint8Array(len));
}

// ── keypair generation ────────────────────────────────────────────────────────

test('generates P-256 keypair with valid base64url public key', async () => {
  const kp = await E2EECrypto.generateKeyPair('p-256');
  assert.equal(kp.algorithm, 'p-256');
  assert.ok(kp.publicKeyBase64.length > 0, 'public key should be non-empty');
  // base64url — no +, /, or padding
  assert.ok(!/[+/=]/.test(kp.publicKeyBase64), 'should be base64url encoded');
  // P-256 spki is ~91 bytes → ~122 base64url chars
  assert.ok(kp.publicKeyBase64.length >= 80, 'public key too short');
  assert.ok(kp._private instanceof CryptoKey, 'private key must be a CryptoKey');
});

test('generates X25519 keypair or falls back to P-256 gracefully', async () => {
  const kp = await E2EECrypto.generateKeyPair('x25519');
  assert.ok(kp.algorithm === 'x25519' || kp.algorithm === 'p-256');
  assert.ok(kp.publicKeyBase64.length > 0);
  assert.ok(kp._private instanceof CryptoKey);
});

// ── key import ────────────────────────────────────────────────────────────────

test('imports a remote P-256 public key successfully', async () => {
  const kp = await E2EECrypto.generateKeyPair('p-256');
  const imported = await E2EECrypto.importRemotePublicKey(kp.publicKeyBase64, 'p-256');
  assert.ok(imported instanceof CryptoKey);
  assert.equal(imported.type, 'public');
});

test('import fails on invalid base64 input', async () => {
  await assert.rejects(
    () => E2EECrypto.importRemotePublicKey('not-a-valid-key!!', 'p-256'),
    'should throw on invalid key data',
  );
});

test('import fails on empty string', async () => {
  await assert.rejects(
    () => E2EECrypto.importRemotePublicKey('', 'p-256'),
    'should throw on empty key',
  );
});

// ── key agreement ─────────────────────────────────────────────────────────────

test('two parties derive identical shared key', async () => {
  const aliceKP = await E2EECrypto.generateKeyPair('p-256');
  const bobKP = await E2EECrypto.generateKeyPair('p-256');

  const aliceRemote = await E2EECrypto.importRemotePublicKey(bobKP.publicKeyBase64, 'p-256');
  const bobRemote = await E2EECrypto.importRemotePublicKey(aliceKP.publicKeyBase64, 'p-256');

  const aliceKey = await E2EECrypto.deriveSharedKey(aliceKP._private, aliceRemote);
  const bobKey = await E2EECrypto.deriveSharedKey(bobKP._private, bobRemote);

  // Encrypt with Alice's key, decrypt with Bob's key — must succeed.
  const payload = randomPayload(32);
  const encrypted = await E2EECrypto.encryptFrame(aliceKey, payload, 0);
  const decrypted = await E2EECrypto.decryptFrame(bobKey, encrypted);
  assert.deepEqual(decrypted, payload);
});

// ── encrypt / decrypt ─────────────────────────────────────────────────────────

test('encrypts and decrypts a frame with the same key', async () => {
  const kp = await E2EECrypto.generateKeyPair('p-256');
  const remote = await E2EECrypto.importRemotePublicKey(kp.publicKeyBase64, 'p-256');
  const key = await E2EECrypto.deriveSharedKey(kp._private, remote).catch(async () => {
    // Self-derive: use two different keys from the same material
    const kp2 = await E2EECrypto.generateKeyPair('p-256');
    const pub2 = await E2EECrypto.importRemotePublicKey(kp2.publicKeyBase64, 'p-256');
    return E2EECrypto.deriveSharedKey(kp._private, pub2);
  });

  const payload = randomPayload(128);
  const encrypted = await E2EECrypto.encryptFrame(key, payload, 1);

  assert.equal(encrypted.keyEpoch, 1);
  assert.equal(encrypted.iv.byteLength, 12);
  assert.ok(encrypted.ciphertext.byteLength >= payload.length, 'ciphertext at least as long as plaintext');

  const decrypted = await E2EECrypto.decryptFrame(key, encrypted);
  assert.deepEqual(decrypted, payload);
});

test('round-trip encrypt/decrypt preserves arbitrary binary payload', async () => {
  const aliceKP = await E2EECrypto.generateKeyPair('p-256');
  const bobKP = await E2EECrypto.generateKeyPair('p-256');
  const aliceRemote = await E2EECrypto.importRemotePublicKey(bobKP.publicKeyBase64, 'p-256');
  const bobRemote = await E2EECrypto.importRemotePublicKey(aliceKP.publicKeyBase64, 'p-256');
  const encKey = await E2EECrypto.deriveSharedKey(aliceKP._private, aliceRemote);
  const decKey = await E2EECrypto.deriveSharedKey(bobKP._private, bobRemote);

  const payload = new Uint8Array([0, 1, 255, 128, 64, 32, 0, 0, 7]);
  const enc = await E2EECrypto.encryptFrame(encKey, payload, 0);
  const dec = await E2EECrypto.decryptFrame(decKey, enc);
  assert.deepEqual(dec, payload);
});

test('decryption fails with a different (wrong) key', async () => {
  const aliceKP = await E2EECrypto.generateKeyPair('p-256');
  const bobKP = await E2EECrypto.generateKeyPair('p-256');
  const charlieKP = await E2EECrypto.generateKeyPair('p-256');

  const aliceRemoteBob = await E2EECrypto.importRemotePublicKey(bobKP.publicKeyBase64, 'p-256');
  const charlieRemoteBob = await E2EECrypto.importRemotePublicKey(bobKP.publicKeyBase64, 'p-256');

  // Alice encrypts to Bob
  const aliceKey = await E2EECrypto.deriveSharedKey(aliceKP._private, aliceRemoteBob);
  // Charlie also agrees with Bob but has different private key → different shared secret
  const charlieKey = await E2EECrypto.deriveSharedKey(charlieKP._private, charlieRemoteBob);

  const payload = randomPayload(32);
  const encrypted = await E2EECrypto.encryptFrame(aliceKey, payload, 0);

  // Charlie should NOT be able to decrypt Alice→Bob traffic
  await assert.rejects(
    () => E2EECrypto.decryptFrame(charlieKey, encrypted),
    'wrong key must fail decryption',
  );
});

test('decryption fails with tampered ciphertext', async () => {
  const aliceKP = await E2EECrypto.generateKeyPair('p-256');
  const bobKP = await E2EECrypto.generateKeyPair('p-256');
  const aliceRemote = await E2EECrypto.importRemotePublicKey(bobKP.publicKeyBase64, 'p-256');
  const bobRemote = await E2EECrypto.importRemotePublicKey(aliceKP.publicKeyBase64, 'p-256');
  const encKey = await E2EECrypto.deriveSharedKey(aliceKP._private, aliceRemote);
  const decKey = await E2EECrypto.deriveSharedKey(bobKP._private, bobRemote);

  const payload = randomPayload(32);
  const encrypted = await E2EECrypto.encryptFrame(encKey, payload, 0);

  // Flip one byte in the ciphertext
  const tamperedArr = new Uint8Array(encrypted.ciphertext.slice(0));
  tamperedArr[0] ^= 0xff;
  const tampered = tamperedArr.buffer as ArrayBuffer;

  await assert.rejects(
    () => E2EECrypto.decryptFrame(decKey, { ...encrypted, ciphertext: tampered }),
    'tampered ciphertext must fail',
  );
});

// ── epoch authentication ───────────────────────────────────────────────────────

test('epoch is authenticated — wrong epoch fails decryption', async () => {
  const aliceKP = await E2EECrypto.generateKeyPair('p-256');
  const bobKP = await E2EECrypto.generateKeyPair('p-256');
  const aliceRemote = await E2EECrypto.importRemotePublicKey(bobKP.publicKeyBase64, 'p-256');
  const bobRemote = await E2EECrypto.importRemotePublicKey(aliceKP.publicKeyBase64, 'p-256');
  const encKey = await E2EECrypto.deriveSharedKey(aliceKP._private, aliceRemote);
  const decKey = await E2EECrypto.deriveSharedKey(bobKP._private, bobRemote);

  const payload = randomPayload(32);
  const encrypted = await E2EECrypto.encryptFrame(encKey, payload, 1);

  // Attempt to decrypt claiming epoch 2 (different additionalData → auth tag mismatch)
  await assert.rejects(
    () => E2EECrypto.decryptFrame(decKey, { ...encrypted, keyEpoch: 2 }),
    'wrong epoch must fail AES-GCM authentication',
  );
});

test('AT-19: old epoch key cannot decrypt frames encrypted under new epoch key', async () => {
  // Simulate a rekey: Alice generates epoch 0, then rotates to epoch 1.
  const aliceEpoch0 = await E2EECrypto.generateKeyPair('p-256');
  const aliceEpoch1 = await E2EECrypto.generateKeyPair('p-256');
  const bobKP = await E2EECrypto.generateKeyPair('p-256');

  const bobRemoteE0 = await E2EECrypto.importRemotePublicKey(aliceEpoch0.publicKeyBase64, 'p-256');
  const bobRemoteE1 = await E2EECrypto.importRemotePublicKey(aliceEpoch1.publicKeyBase64, 'p-256');
  const aliceRemoteBob = await E2EECrypto.importRemotePublicKey(bobKP.publicKeyBase64, 'p-256');

  // Bob's key agreement with epoch 0 and epoch 1 keys
  const bobKeyE0 = await E2EECrypto.deriveSharedKey(bobKP._private, bobRemoteE0);
  const bobKeyE1 = await E2EECrypto.deriveSharedKey(bobKP._private, bobRemoteE1);

  // Alice encrypts with epoch 1 key
  const aliceKeyE1 = await E2EECrypto.deriveSharedKey(aliceEpoch1._private, aliceRemoteBob);
  const payload = randomPayload(48);
  const encrypted = await E2EECrypto.encryptFrame(aliceKeyE1, payload, 1);

  // Bob decrypts with epoch 1 key → should work
  const decrypted = await E2EECrypto.decryptFrame(bobKeyE1, encrypted);
  assert.deepEqual(decrypted, payload, 'Bob should decrypt with epoch 1 key');

  // Bob tries with epoch 0 key → must fail (different derived secret)
  await assert.rejects(
    () => E2EECrypto.decryptFrame(bobKeyE0, encrypted),
    'old epoch key must not decrypt new epoch frames',
  );
});

test('AT-19: intermediary with only public keys cannot recover plaintext', async () => {
  const aliceKP = await E2EECrypto.generateKeyPair('p-256');
  const bobKP = await E2EECrypto.generateKeyPair('p-256');
  const aliceRemote = await E2EECrypto.importRemotePublicKey(bobKP.publicKeyBase64, 'p-256');
  const encKey = await E2EECrypto.deriveSharedKey(aliceKP._private, aliceRemote);

  const payload = randomPayload(32);
  const encrypted = await E2EECrypto.encryptFrame(encKey, payload, 0);

  // An intermediary only has the public keys from the server relay.
  // They cannot perform ECDH because they lack any private key.
  // Verify: ciphertext is not the plaintext
  const ciphertextSlice = new Uint8Array(encrypted.ciphertext).slice(0, payload.length);
  assert.ok(
    ciphertextSlice.length !== payload.length ||
      ciphertextSlice.some((b, i) => b !== payload[i]),
    'ciphertext must differ from plaintext',
  );

  // And the encrypted output is longer than plaintext (AES-GCM adds 16-byte tag)
  assert.ok(encrypted.ciphertext.byteLength > payload.length, 'ciphertext includes auth tag');
});

// ── verifyEpochKey ─────────────────────────────────────────────────────────────

test('verifyEpochKey returns true for a valid key and non-negative epoch', async () => {
  const kp = await E2EECrypto.generateKeyPair('p-256');
  const ok = await E2EECrypto.verifyEpochKey(kp.publicKeyBase64, 'p-256', 0);
  assert.equal(ok, true);
});

test('verifyEpochKey returns true for epoch > 0', async () => {
  const kp = await E2EECrypto.generateKeyPair('p-256');
  assert.equal(await E2EECrypto.verifyEpochKey(kp.publicKeyBase64, 'p-256', 5), true);
});

test('verifyEpochKey returns false for garbage base64', async () => {
  const ok = await E2EECrypto.verifyEpochKey('aGVsbG8=', 'p-256', 0);
  assert.equal(ok, false);
});

test('verifyEpochKey returns false for negative epoch', async () => {
  const kp = await E2EECrypto.generateKeyPair('p-256');
  const ok = await E2EECrypto.verifyEpochKey(kp.publicKeyBase64, 'p-256', -1);
  assert.equal(ok, false);
});

test('verifyEpochKey returns false for empty string', async () => {
  const ok = await E2EECrypto.verifyEpochKey('', 'p-256', 0);
  assert.equal(ok, false);
});
