import { HttpClient } from '../src/client';
import { SupersoConfig } from '../src/config';
import { MediaModule } from '../src/media';

export const BASE_URL = 'https://api.test/v1';
export const API_KEY = 'sp_test_key';
export const USER_JWT = 'user-jwt';

/** One request captured by the mocked transport (global `fetch`). */
export interface CapturedRequest {
  method: string;
  url: URL;
  headers: Record<string, string>;
  body: unknown;
}

export interface MockResponse {
  status?: number;
  body?: unknown;
}

/**
 * Replaces the global `fetch` with a recorder. `respond` builds the response
 * for each call (default: `200 {success:true, data: {}}`).
 */
export function mockFetch(respond: (req: CapturedRequest) => MockResponse = () => ({})): { calls: CapturedRequest[]; restore: () => void } {
  const original = globalThis.fetch;
  const calls: CapturedRequest[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const headers: Record<string, string> = {};
    for (const [k, v] of Object.entries((init?.headers ?? {}) as Record<string, string>)) headers[k.toLowerCase()] = v;
    const req: CapturedRequest = {
      method: init?.method ?? 'GET',
      url: new URL(String(input)),
      headers,
      body: typeof init?.body === 'string' ? JSON.parse(init.body) : init?.body,
    };
    calls.push(req);
    const res = respond(req);
    const status = res.status ?? 200;
    const payload = res.body ?? { success: true, message: 'ok', data: {} };
    return new Response(JSON.stringify(payload), { status, headers: { 'Content-Type': 'application/json' } });
  }) as typeof fetch;
  return { calls, restore: () => (globalThis.fetch = original) };
}

/** An `HttpClient` against the test base URL. */
export function newClient(accessToken: string | null = USER_JWT): HttpClient {
  return new HttpClient(new SupersoConfig({ baseUrl: BASE_URL, apiKey: API_KEY, accessToken: accessToken ?? undefined }));
}

/** A fresh `MediaModule` on the test client (`null` → no end-user token). */
export function newMedia(accessToken: string | null = USER_JWT): MediaModule {
  return new MediaModule(newClient(accessToken));
}

export const tick = (ms = 0) => new Promise<void>((resolve) => setTimeout(resolve, ms));
