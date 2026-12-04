/** PKCE (S256) pair for the OAuth `start` / `complete` handoff. */
export interface PkcePair {
  /** Keep on this device until `complete`. Never put it in a URL. */
  code_verifier: string;
  /** base64url(SHA-256(code_verifier)) without padding; send to `start`. */
  code_challenge: string;
}

function base64Url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/**
 * Creates a random verifier and its S256 challenge using Web Crypto
 * (`globalThis.crypto`). Throws where Web Crypto is unavailable, for example
 * a browser page not served over HTTPS or localhost; in such a runtime the
 * application must produce the pair itself.
 */
export async function createPkcePair(): Promise<PkcePair> {
  const webCrypto = globalThis.crypto;
  if (!webCrypto?.subtle || !webCrypto.getRandomValues) {
    throw new Error('createPkcePair requires Web Crypto (globalThis.crypto.subtle).');
  }
  // 32 random bytes encode to a 43-character verifier.
  const code_verifier = base64Url(webCrypto.getRandomValues(new Uint8Array(32)));
  const digest = await webCrypto.subtle.digest('SHA-256', new TextEncoder().encode(code_verifier));
  return { code_verifier, code_challenge: base64Url(new Uint8Array(digest)) };
}
