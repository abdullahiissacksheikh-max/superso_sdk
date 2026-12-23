import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';
import { verifyMediaMembership } from '../src/media/e2ee.js';

test('issuer membership requires the exact scoped key and a fresh window', async () => {
  const {privateKey, publicKey} = generateKeyPairSync('ed25519');
  const trusted = Buffer.from(publicKey.export({format:'jwk'}).x!, 'base64url');
  const project = crypto.randomUUID(), session = crypto.randomUUID(), participant = crypto.randomUUID();
  const id = crypto.randomUUID(), epoch = 7, algorithm = 'p-256', public_key = 'YWJj';
  const expected = {project,session,participant,epoch};
  const row = {id,epoch,algorithm,public_key,session_id:session,participant_id:participant,created_at:''} as const;
  const now = Math.floor(Date.now()/1000);
  const proof = (issued:number, expires=issued+30) => {
    const claims = {project,session,participant,id,epoch,algorithm,public_key,issued,expires};
    const body = 'superso-media-member-v1.'+Buffer.from(JSON.stringify(claims)).toString('base64url');
    return body+'.'+sign(null,Buffer.from(body),privateKey).toString('base64url');
  };
  const valid = {...row,membership:proof(now)};
  assert.equal(await verifyMediaMembership(valid,trusted,expected),true);
  for(const membership of [undefined,proof(now-30),proof(now+30),proof(now,now+31),valid.membership+'=']) {
    assert.equal(await verifyMediaMembership({...row,membership},trusted,expected),false);
  }
  assert.equal(await verifyMediaMembership(valid,trusted,{...expected,project:id}),false);
  assert.equal(await verifyMediaMembership({...valid,public_key:'YmFk'},trusted,expected),false);
  assert.equal(await verifyMediaMembership(valid,new Uint8Array(32).fill(7),expected),false);
  assert.equal(await verifyMediaMembership({...row,membership:proof(now-2)},trusted,expected),true);
});
