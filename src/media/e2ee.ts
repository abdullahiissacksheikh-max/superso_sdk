import { HttpClient } from '../client/index.js';
import { E2EEAlgorithm, E2EEKeyResponse } from './responses.js';
export { E2EECrypto, type E2EEEncrypted, type E2EEKeyPair } from './e2ee-crypto.js';

export interface AnnounceKeyBody {
  epoch: number;
  public_key: string;
  algorithm?: E2EEAlgorithm;
}

/**
 * E2EEModule — F12 end-to-end encryption key announcement.
 *
 * The server is a zero-knowledge relay: it stores public keys only.
 * Clients use the announced keys to perform key agreement (X25519/P-256)
 * and derive shared secrets for SFrame media encryption.
 *
 * Authentication: participant token required for `announceKey`; read API key
 * sufficient for `listKeys`.
 */
export class E2EEModule {
  constructor(private readonly client: HttpClient) {}

  /**
   * `POST /media/sessions/:sessionId/e2ee/keys` (W, participant token required)
   *
   * Announces a participant's public key for the given epoch. Use epoch=0 for
   * the initial key; increment on rekeying events.
   */
  async announceKey(sessionId: string, body: AnnounceKeyBody): Promise<E2EEKeyResponse> {
    const { data } = await this.client.post<E2EEKeyResponse>(
      `/media/sessions/${sessionId}/e2ee/keys`,
      { epoch: body.epoch, public_key: body.public_key, algorithm: body.algorithm ?? 'x25519' },
    );
    return data;
  }

  /**
   * `GET /media/sessions/:sessionId/e2ee/keys` (R)
   *
   * Returns all announced public keys for the session ordered by creation time.
   */
  async listKeys(sessionId: string): Promise<E2EEKeyResponse[]> {
    const { data } = await this.client.get<E2EEKeyResponse[]>(
      `/media/sessions/${sessionId}/e2ee/keys`,
    );
    return data;
  }

  /**
   * Convenience: generate a fresh keypair and announce its public key for the
   * given epoch. Returns the full keypair so the caller can keep the private
   * key for key agreement.
   */
  async generateAndAnnounce(
    sessionId: string,
    epoch: number,
    algorithm: E2EEAlgorithm = 'p-256',
  ): Promise<import('./e2ee-crypto.js').E2EEKeyPair> {
    const { E2EECrypto } = await import('./e2ee-crypto.js');
    const kp = await E2EECrypto.generateKeyPair(algorithm);
    await this.announceKey(sessionId, { epoch, public_key: kp.publicKeyBase64, algorithm: kp.algorithm });
    return kp;
  }
}

/**
 * Check a listed key against a separately pinned 32-byte Ed25519 issuer and
 * expected room, project, participant and epoch. Refresh with listKeys before
 * expiry. This verifies membership only, not device identity or key ownership.
 */
export async function verifyMediaMembership(
  row: E2EEKeyResponse, trustedIssuer: Uint8Array,
  expected: { project: string; session: string; participant: string; epoch: number },
): Promise<boolean> {
  try {
    const { id, membership, algorithm, public_key, session_id, participant_id, epoch } = row;
    const { project, session, participant, epoch: expectedEpoch } = expected;
    if (!membership || membership.length > 2048 || trustedIssuer.length !== 32 ||
        !trustedIssuer.some(n => n !== 0) || session_id !== session || participant_id !== participant ||
        epoch !== expectedEpoch || !Number.isSafeInteger(epoch) || epoch < 0 ||
        ![project, session, participant, id].every(s => typeof s === 'string' && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(s)) ||
        !['p-256','x25519'].includes(algorithm) || typeof public_key !== 'string' ||
        !/^[A-Za-z0-9_-]{1,256}$/.test(public_key)) return false;
    const parts = membership.split('.');
    if (parts.length !== 3 || parts[0] !== 'superso-media-member-v1') return false;
    const decode = (value: string) => {
      if (!/^[A-Za-z0-9_-]+$/.test(value)) throw Error();
      const binary = atob(value.replace(/-/g, '+').replace(/_/g, '/'));
      if (btoa(binary).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_') !== value) throw Error();
      return Uint8Array.from(binary, c => c.charCodeAt(0));
    };
    const sig = decode(parts[2]);
    if (sig.length !== 64) return false;
    const issuer = await crypto.subtle.importKey('raw', new Uint8Array(trustedIssuer), 'Ed25519', false, ['verify']);
    if (!await crypto.subtle.verify('Ed25519', issuer, sig, new TextEncoder().encode(parts[0]+'.'+parts[1]))) return false;
    const raw = new TextDecoder('utf-8', {fatal:true,ignoreBOM:true}).decode(decode(parts[1]));
    const { issued, expires } = JSON.parse(raw);
    const now = Math.floor(Date.now()/1000);
    return Number.isSafeInteger(issued) && Number.isSafeInteger(expires) &&
      expires-issued === 30 && issued <= now && now < expires &&
      raw === JSON.stringify({project,session,participant,id,epoch,algorithm,public_key,issued,expires}) &&
      row.membership === membership && row.id === id && row.epoch === epoch &&
      row.session_id === session && row.participant_id === participant &&
      row.public_key === public_key && row.algorithm === algorithm;
  } catch {
    return false;
  }
}
