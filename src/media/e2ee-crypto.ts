import { E2EEAlgorithm } from './responses.js';

/**
 * E2EECrypto — client-side WebCrypto helper for encoded media
 * encryption.
 *
 * Implements the client side of the E2EE key relay:
 *   1. Generate ECDH keypair (P-256 or X25519)
 *   2. Export public key → base64url string for server announcement
 *   3. Import a remote peer's announced public key
 *   4. Derive a shared symmetric AES-GCM key via ECDH + HKDF
 *   5. Encrypt / decrypt data with AES-GCM (epoch-authenticated)
 *
 * Server is zero-knowledge: it stores only public keys.
 * This class never contacts the server — use E2EEModule for that.
 *
 * Works in both browsers and Node.js 18+ via globalThis.crypto.subtle.
 */
export interface E2EEKeyPair {
  publicKeyBase64: string;
  algorithm: 'x25519' | 'p-256';
  _private: CryptoKey;
}

export interface E2EEEncrypted {
  ciphertext: ArrayBuffer;
  iv: ArrayBuffer;
  keyEpoch: number;
}

function sub(): SubtleCrypto {
  return globalThis.crypto.subtle;
}

function base64urlEncode(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let str = '';
  for (let i = 0; i < bytes.length; i++) str += String.fromCharCode(bytes[i]);
  return btoa(str).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64urlDecode(s: string): ArrayBuffer {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/');
  const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob(padded);
  const buf = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) buf[i] = raw.charCodeAt(i);
  return buf.buffer as ArrayBuffer;
}

function encodeUtf8(s: string): ArrayBuffer {
  return new TextEncoder().encode(s).buffer as ArrayBuffer;
}

function epochToAD(epoch: number): ArrayBuffer {
  const buf = new ArrayBuffer(4);
  new DataView(buf).setUint32(0, epoch >>> 0, false);
  return buf;
}

export class E2EECrypto {
  /**
   * Generate an ECDH keypair. Falls back to P-256 if X25519 is not available
   * in the current runtime (older browsers / Node < 20).
   */
  static async generateKeyPair(
    algorithm: 'p-256' | 'x25519' = 'p-256',
  ): Promise<E2EEKeyPair> {
    let keyPair: CryptoKeyPair;
    let usedAlgorithm: 'p-256' | 'x25519' = algorithm;

    if (algorithm === 'x25519') {
      try {
        keyPair = (await sub().generateKey(
          { name: 'X25519' } as AlgorithmIdentifier,
          true,
          ['deriveKey', 'deriveBits'],
        )) as CryptoKeyPair;
      } catch {
        usedAlgorithm = 'p-256';
        keyPair = (await sub().generateKey(
          { name: 'ECDH', namedCurve: 'P-256' } as EcKeyGenParams,
          true,
          ['deriveKey', 'deriveBits'],
        )) as CryptoKeyPair;
      }
    } else {
      keyPair = (await sub().generateKey(
        { name: 'ECDH', namedCurve: 'P-256' } as EcKeyGenParams,
        true,
        ['deriveKey', 'deriveBits'],
      )) as CryptoKeyPair;
    }

    const exported = await sub().exportKey('spki', keyPair.publicKey);
    return {
      publicKeyBase64: base64urlEncode(exported),
      algorithm: usedAlgorithm,
      _private: keyPair.privateKey,
    };
  }

  /**
   * Import a remote participant's public key (announced via the server relay).
   */
  static async importRemotePublicKey(
    base64: string,
    algorithm: 'p-256' | 'x25519' = 'p-256',
  ): Promise<CryptoKey> {
    const spki = base64urlDecode(base64);
    const params: AlgorithmIdentifier =
      algorithm === 'x25519'
        ? ({ name: 'X25519' } as AlgorithmIdentifier)
        : ({ name: 'ECDH', namedCurve: 'P-256' } as EcKeyImportParams);
    return sub().importKey('spki', spki, params, false, []);
  }

  /**
   * Derive a shared AES-GCM-256 key from a local private key and a remote
   * public key using ECDH + HKDF.
   */
  static async deriveSharedKey(
    localPrivate: CryptoKey,
    remotePublic: CryptoKey,
  ): Promise<CryptoKey> {
    const algorithmName = (localPrivate.algorithm as { name: string }).name;

    const rawBits = await sub().deriveBits(
      { name: algorithmName, public: remotePublic } as AlgorithmIdentifier,
      localPrivate,
      256,
    );

    // HKDF salt = SHA-256 of domain label
    const saltBytes = await sub().digest('SHA-256', encodeUtf8('superso-media-e2ee-v1'));

    const hkdfKey = await sub().importKey('raw', rawBits, 'HKDF', false, ['deriveKey']);

    return sub().deriveKey(
      {
        name: 'HKDF',
        hash: 'SHA-256',
        salt: saltBytes,
        info: encodeUtf8('encryption'),
      } as HkdfParams,
      hkdfKey,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt'],
    );
  }

  /**
   * Encrypt a media frame payload with AES-GCM. The epoch is authenticated as
   * additional data, so frames from one epoch cannot be decrypted as another.
   */
  static async encryptFrame(
    key: CryptoKey,
    plaintext: Uint8Array | ArrayBuffer,
    epoch: number,
  ): Promise<E2EEEncrypted> {
    const iv = new ArrayBuffer(12);
    globalThis.crypto.getRandomValues(new Uint8Array(iv));
    const additionalData = epochToAD(epoch);
    const ciphertext = await sub().encrypt(
      { name: 'AES-GCM', iv, additionalData } as AesGcmParams,
      key,
      plaintext instanceof Uint8Array ? new Uint8Array(plaintext).buffer : plaintext,
    );
    return { ciphertext, iv, keyEpoch: epoch };
  }

  /**
   * Decrypt a media frame. Throws if the ciphertext or epoch authentication
   * tag is invalid — there is no silent downgrade.
   */
  static async decryptFrame(key: CryptoKey, encrypted: E2EEEncrypted): Promise<Uint8Array> {
    const additionalData = epochToAD(encrypted.keyEpoch);
    const plainBuf = await sub().decrypt(
      { name: 'AES-GCM', iv: encrypted.iv, additionalData } as AesGcmParams,
      key,
      encrypted.ciphertext,
    );
    return new Uint8Array(plainBuf);
  }

  /**
   * Verify that an announced public key is structurally valid and the epoch is
   * non-negative. Does not verify the key's ownership or identity.
   */
  static async verifyEpochKey(
    remotePublicKeyBase64: string,
    algorithm: E2EEAlgorithm,
    epoch: number,
  ): Promise<boolean> {
    if (epoch < 0) return false;
    try {
      await E2EECrypto.importRemotePublicKey(remotePublicKeyBase64, algorithm);
      return true;
    } catch {
      return false;
    }
  }
}

/** Encoded media only. Use a dedicated authenticated key per direction and
 * track. Wire format: epoch (uint32 BE), nonce (12), ciphertext, GCM tag (16).
 * Attach before negotiation to a peer with encoded insertable streams enabled.
 * Refuse the call if stream transforms are unavailable or fail. */
export class MediaFrameCipher {
  constructor(private key: CryptoKey, private epoch: number) {
    this.validate(key, epoch);
  }

  private validate(key: CryptoKey, epoch: number) {
    if (!Number.isInteger(epoch) || epoch < 0 || epoch > 0xffffffff ||
        key.algorithm.name !== 'AES-GCM' || (key.algorithm as AesKeyAlgorithm).length !== 256)
      throw new Error('Invalid AES-256-GCM key or media epoch');
  }

  rotate(key: CryptoKey, epoch: number): void {
    this.validate(key, epoch);
    if (epoch <= this.epoch || key === this.key) throw new Error('Fresh key and newer epoch required');
    this.key = key;
    this.epoch = epoch;
  }

  async seal(frame: Uint8Array): Promise<Uint8Array> {
    const epoch = this.epoch;
    const box = await E2EECrypto.encryptFrame(this.key, frame, epoch);
    if (epoch !== this.epoch) throw new Error('Stale media epoch');
    const out = new Uint8Array(16 + box.ciphertext.byteLength);
    new DataView(out.buffer).setUint32(0, epoch);
    out.set(new Uint8Array(box.iv), 4);
    out.set(new Uint8Array(box.ciphertext), 16);
    return out;
  }

  async open(packet: Uint8Array): Promise<Uint8Array> {
    if (packet.length < 32) throw new Error('Truncated media frame');
    const epoch = new DataView(packet.buffer, packet.byteOffset).getUint32(0);
    if (epoch !== this.epoch) throw new Error('Stale media epoch');
    const clear = await E2EECrypto.decryptFrame(this.key, {
      keyEpoch: epoch, iv: Uint8Array.from(packet.subarray(4, 16)).buffer as ArrayBuffer,
      ciphertext: Uint8Array.from(packet.subarray(16)).buffer as ArrayBuffer,
    });
    if (epoch !== this.epoch) throw new Error('Stale media epoch');
    return clear;
  }

  /** Returns the stream lifetime. Observe rejection and terminate the call. */
  attach(endpoint: RTCRtpSender | RTCRtpReceiver, direction: 'send' | 'receive',
         signal?: AbortSignal): Promise<void> {
    type Frame = { data: ArrayBuffer };
    const peer = endpoint as typeof endpoint & {
      createEncodedStreams?(): { readable: ReadableStream<Frame>; writable: WritableStream<Frame> };
    };
    if (!peer.createEncodedStreams) throw new Error('Encoded streams unavailable');
    const streams = peer.createEncodedStreams();
    return streams.readable.pipeThrough(new TransformStream<Frame, Frame>({
      transform: async (frame, controller) => {
        const payload = new Uint8Array(frame.data);
        const output = direction === 'send' ? await this.seal(payload) : await this.open(payload);
        frame.data = new Uint8Array(output).buffer;
        controller.enqueue(frame);
      },
    })).pipeTo(streams.writable, { signal });
  }
}
