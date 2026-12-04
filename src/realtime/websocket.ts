/**
 * Thin factory around the platform's native `WebSocket` constructor. This
 * is the ONLY place a `WebSocket` is instantiated — connection.ts always
 * goes through `createWebSocket()`, never `new WebSocket()` directly, so
 * there is exactly one code path for socket creation.
 *
 * The SDK assumes a global `WebSocket` (available in browsers, Deno, Bun,
 * and Node 22+), the same way the shared `HttpClient` assumes a global
 * `fetch` — no WebSocket client library is bundled as a dependency.
 */

/** Minimal surface of the WHATWG WebSocket API this module relies on. */
export interface WebSocketLike {
  readyState: number;
  onopen: ((event: unknown) => void) | null;
  onmessage: ((event: { data: unknown }) => void) | null;
  onclose: ((event: { code?: number; reason?: string }) => void) | null;
  onerror: ((event: unknown) => void) | null;
  send(data: string): void;
  close(code?: number, reason?: string): void;
}

/** Mirrors the standard `WebSocket.readyState` values without depending on the DOM lib enum. */
export const WEBSOCKET_READY_STATE = {
  CONNECTING: 0,
  OPEN: 1,
  CLOSING: 2,
  CLOSED: 3,
} as const;

/** Creates a new WebSocket connection to `url`. */
export function createWebSocket(url: string): WebSocketLike {
  const globalWebSocket = (globalThis as { WebSocket?: new (url: string) => WebSocketLike }).WebSocket;
  if (!globalWebSocket) {
    throw new Error(
      'Realtime: no global `WebSocket` implementation was found in this runtime. ' +
        'Superso Realtime requires a WHATWG-compatible WebSocket (available natively in browsers and Node 22+).'
    );
  }
  return new globalWebSocket(url);
}
