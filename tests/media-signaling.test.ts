import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MEDIA_SCREEN_STREAM_SUFFIX, MediaConnection, MediaModule, mediaReconnectDecision, parseRemoteStreamId, ParticipantTokenStore } from '../src/media';
import { newClient, tick } from './helpers';

/** In-memory stand-in for the WHATWG WebSocket used by the signaling connection. */
class FakeSocket {
  static instances: FakeSocket[] = [];
  readyState = 0;
  sent: unknown[] = [];
  closedByClient?: { code?: number; reason?: string };
  onopen: ((e: unknown) => void) | null = null;
  onmessage: ((e: { data: unknown }) => void) | null = null;
  onclose: ((e: { code?: number; reason?: string }) => void) | null = null;
  onerror: ((e: unknown) => void) | null = null;
  readonly url: URL;

  constructor(url: string) {
    this.url = new URL(url);
    FakeSocket.instances.push(this);
  }
  send(data: string): void {
    this.sent.push(JSON.parse(data));
  }
  close(code?: number, reason?: string): void {
    this.closedByClient = { code, reason };
    this.readyState = 3;
    setTimeout(() => this.onclose?.({ code, reason }), 0);
  }
  // server side helpers
  open(): void {
    this.readyState = 1;
    this.onopen?.({});
  }
  frame(msg: object): void {
    this.onmessage?.({ data: JSON.stringify(msg) });
  }
  serverClose(code: number, reason = ''): void {
    this.readyState = 3;
    this.onclose?.({ code, reason });
  }
  /** Server-initiated close per contract §14: `disconnect` frame, then close 4000 with the code as reason. */
  kick(code: string, reason: string): void {
    this.frame({ type: 'disconnect', code, reason });
    this.serverClose(4000, code);
  }
}

const S = 'sess-1';
const P = 'part-1';

function setup(role: 'publisher' | 'subscriber' = 'publisher', seed = true) {
  FakeSocket.instances = [];
  (globalThis as { WebSocket?: unknown }).WebSocket = FakeSocket;
  const tokens = new ParticipantTokenStore();
  if (seed) tokens.set({ sessionId: S, participantId: P, token: 'ptok-join', expiresAt: '2999-01-01T00:00:00Z' });
  const conn = new MediaConnection(newClient(), tokens, { baseReconnectDelayMs: 1, maxReconnectDelayMs: 4, maxReconnectAttempts: 3 });
  const connect = async () => {
    const p = conn.connect(S, { role, platform: 'web', sdkVersion: '0.4.0' });
    FakeSocket.instances[0].open();
    await p;
    FakeSocket.instances[0].frame({
      type: 'ready',
      role,
      session_id: S,
      participant_id: P,
      participant_token: 'ptok-ready',
      ice_servers: [{ urls: ['stun:stun.test'] }],
      media_constraints: { max_video_bitrate_kbps: 1500, max_audio_bitrate_kbps: 64, resolution: '720p', fps: 30, noise_suppression: true, echo_cancellation: true, simulcast: false },
    });
    return FakeSocket.instances[0];
  };
  return { conn, tokens, connect };
}

test('reconnect policy table (contract §6/§14)', () => {
  for (const code of ['MEDIA_KICKED', 'MEDIA_BANNED', 'MEDIA_SESSION_ENDED', 'MEDIA_LEFT', 'MEDIA_SUPERSEDED']) {
    assert.deepEqual(mediaReconnectDecision(code, 'publisher'), { reconnect: false });
    assert.deepEqual(mediaReconnectDecision(code, 'subscriber'), { reconnect: false });
  }
  assert.deepEqual(mediaReconnectDecision('MEDIA_PUBLISH_REVOKED', 'publisher'), { reconnect: false });
  assert.deepEqual(mediaReconnectDecision('MEDIA_PUBLISH_REVOKED', 'subscriber'), { reconnect: true, immediate: false, route: 'same' });
  assert.deepEqual(mediaReconnectDecision('MEDIA_BREAKOUT_MOVED', 'subscriber', 'brk-9'), {
    reconnect: true,
    immediate: true,
    route: 'breakout',
    breakoutRoomId: 'brk-9',
  });
  assert.deepEqual(mediaReconnectDecision('MEDIA_BREAKOUT_CLOSED', 'publisher', 'breakout room closed'), { reconnect: true, immediate: true, route: 'main' });
  assert.deepEqual(mediaReconnectDecision('MEDIA_CONNECTION_TIMEOUT', 'publisher'), { reconnect: true, immediate: false, route: 'same' });
  assert.deepEqual(mediaReconnectDecision(undefined, 'publisher'), { reconnect: true, immediate: false, route: 'same' });
});

test('handshake URL carries session, role, participant token, JWT, metadata and api key', async () => {
  const { conn, connect } = setup();
  const sock = await connect();
  const q = sock.url.searchParams;
  assert.equal(sock.url.protocol, 'wss:');
  assert.equal(sock.url.pathname, '/v1/media/signal');
  assert.equal(q.get('session_id'), S);
  assert.equal(q.get('role'), 'publisher');
  assert.equal(q.get('participant_token'), 'ptok-join');
  assert.equal(q.get('token'), 'user-jwt');
  assert.equal(q.get('api_key'), 'sp_test_key');
  assert.equal(q.get('platform'), 'web');
  assert.equal(q.get('sdk_version'), '0.4.0');
  assert.equal(q.get('breakout_room_id'), null);
  conn.disconnect();
});

test('ready frame: stores the participant token and exposes media constraints; track_info is sent', async () => {
  const { conn, tokens, connect } = setup('publisher', false);
  const sock = await connect();
  assert.equal(sock.url.searchParams.get('participant_token'), null);
  assert.equal(tokens.validToken(S), 'ptok-ready');
  assert.equal(conn.info().participantId, P);
  assert.equal(conn.mediaConstraints()?.max_video_bitrate_kbps, 1500);
  conn.sendTrackInfo('track-a', 'screen');
  conn.sendOffer('v=0');
  assert.deepEqual(sock.sent, [
    { type: 'track_info', track_id: 'track-a', source: 'screen' },
    { type: 'offer', data: { type: 'offer', sdp: 'v=0' } },
  ]);
  conn.disconnect();
});

for (const code of ['MEDIA_KICKED', 'MEDIA_BANNED', 'MEDIA_SESSION_ENDED', 'MEDIA_LEFT', 'MEDIA_SUPERSEDED']) {
  test(`never reconnects after ${code}`, async () => {
    const { conn, connect } = setup('subscriber');
    const sock = await connect();
    const terminated: string[] = [];
    conn.on('terminated', (t) => terminated.push(t.code));
    sock.kick(code, 'bye');
    await tick(20);
    assert.equal(FakeSocket.instances.length, 1);
    assert.equal(conn.connectionState(), 'closed');
    assert.deepEqual(terminated, [code]);
    assert.equal(conn.info().lastDisconnectCode, code);
  });
}

test('MEDIA_PUBLISH_REVOKED: a publisher is not reconnected', async () => {
  const { conn, connect } = setup('publisher');
  const sock = await connect();
  sock.kick('MEDIA_PUBLISH_REVOKED', 'you are now a listener');
  await tick(20);
  assert.equal(FakeSocket.instances.length, 1);
  assert.equal(conn.connectionState(), 'closed');
});

test('MEDIA_BREAKOUT_MOVED: reconnects at once with breakout_room_id = reason', async () => {
  const { conn, tokens, connect } = setup('subscriber');
  const sock = await connect();
  sock.kick('MEDIA_BREAKOUT_MOVED', 'brk-9');
  await tick(5);
  assert.equal(FakeSocket.instances.length, 2);
  const next = FakeSocket.instances[1];
  assert.equal(next.url.searchParams.get('breakout_room_id'), 'brk-9');
  assert.equal(next.url.searchParams.get('participant_token'), 'ptok-ready');
  assert.equal(tokens.get(S)?.breakoutRoomId, 'brk-9');
  const reconnected: number[] = [];
  conn.on('reconnected', () => reconnected.push(1));
  next.open();
  assert.equal(conn.connectionState(), 'open');
  assert.equal(reconnected.length, 1);
  conn.disconnect();
});

test('MEDIA_BREAKOUT_CLOSED: reconnects to the main room', async () => {
  const { conn, tokens, connect } = setup('publisher');
  tokens.setBreakoutRoom(S, 'brk-1');
  const sock = await connect();
  assert.equal(sock.url.searchParams.get('breakout_room_id'), 'brk-1');
  sock.frame({ type: 'ready', role: 'publisher', session_id: S, participant_id: P, participant_token: 'ptok-ready', breakout_room_id: 'brk-1' });
  sock.kick('MEDIA_BREAKOUT_CLOSED', 'breakout room closed');
  await tick(5);
  assert.equal(FakeSocket.instances.length, 2);
  assert.equal(FakeSocket.instances[1].url.searchParams.get('breakout_room_id'), null);
  assert.equal(tokens.get(S)?.breakoutRoomId, undefined);
  conn.disconnect();
});

test('MEDIA_CONNECTION_TIMEOUT and network drops reconnect with backoff using the participant token', async () => {
  const { conn, connect } = setup('publisher');
  const sock = await connect();
  const attempts: number[] = [];
  conn.on('reconnecting', (r) => attempts.push(r.attempt));
  sock.kick('MEDIA_CONNECTION_TIMEOUT', 'idle');
  await tick(10);
  assert.equal(FakeSocket.instances.length, 2);
  assert.equal(FakeSocket.instances[1].url.searchParams.get('participant_token'), 'ptok-ready');
  FakeSocket.instances[1].open();
  // plain network drop: no disconnect frame, abnormal close
  FakeSocket.instances[1].serverClose(1006);
  await tick(10);
  assert.equal(FakeSocket.instances.length, 3);
  assert.equal(FakeSocket.instances[2].url.searchParams.get('participant_token'), 'ptok-ready');
  assert.deepEqual(attempts, [1, 1]);
  conn.disconnect();
});

test('gives up after maxReconnectAttempts failed attempts', async () => {
  const { conn, connect } = setup('subscriber');
  const sock = await connect();
  const failed: number[] = [];
  conn.on('reconnect_failed', (f) => failed.push(f.attempts));
  sock.serverClose(1006);
  for (let i = 0; i < 6; i++) {
    await tick(10);
    const last = FakeSocket.instances[FakeSocket.instances.length - 1];
    if (last !== sock && last.readyState === 0) last.serverClose(1006);
  }
  await tick(10);
  assert.equal(FakeSocket.instances.length, 4); // initial + 3 attempts
  assert.deepEqual(failed, [3]);
  assert.equal(conn.connectionState(), 'closed');
});

test('explicit disconnect never reconnects', async () => {
  const { conn, connect } = setup('publisher');
  const sock = await connect();
  conn.disconnect();
  await tick(10);
  assert.equal(FakeSocket.instances.length, 1);
  assert.deepEqual(sock.closedByClient, { code: 1000, reason: 'client disconnect' });
  assert.equal(conn.connectionState(), 'closed');
});

test('server error frame is surfaced with its code', async () => {
  const { conn, connect } = setup('publisher');
  const sock = await connect();
  const errors: Array<string | undefined> = [];
  conn.on('error', (e) => errors.push(e.code));
  sock.frame({ type: 'error', code: 'UNKNOWN_TYPE', error: 'unrecognised message type' });
  assert.deepEqual(errors, ['UNKNOWN_TYPE']);
  conn.disconnect();
});

// ── Identity on the wire (backend engine.SubscriberStreamID) ──────────────────

test('parseRemoteStreamId maps SFU stream ids to the owning participant', () => {
  const pid = '5f1c2b3a-0000-4000-8000-000000000001';
  assert.deepEqual(parseRemoteStreamId(pid), { participantId: pid, stream: 'main' });
  assert.deepEqual(parseRemoteStreamId(`${pid}${MEDIA_SCREEN_STREAM_SUFFIX}`), { participantId: pid, stream: 'screen' });
  // Case-insensitive on input, normalised to lower-case ids (participant.id is lower-case).
  assert.deepEqual(parseRemoteStreamId(pid.toUpperCase()), { participantId: pid, stream: 'main' });
});

test('parseRemoteStreamId rejects anything that is not an SFU stream id', () => {
  for (const bad of [undefined, null, '', '{b7e3c2d4-browser-stream-1}', 'alice-main', 'not-a-uuid-screen', '5f1c2b3a-0000-4000-8000-00000000000-screen']) {
    assert.equal(parseRemoteStreamId(bad), null, `expected null for ${String(bad)}`);
  }
});

// ── Handshake refused without a close event (Node 22 WebSocket on HTTP 403) ──

test('connect() rejects when the handshake errors without a close event', async () => {
  const { conn } = setup('subscriber');
  const p = conn.connect(S, { role: 'subscriber', autoReconnect: false });
  const sock = FakeSocket.instances[0];
  sock.onerror?.({});
  await assert.rejects(p, /refused or closed before opening/);
  assert.equal(conn.isConnected(), false);
  assert.equal(conn.connectionState(), 'closed');
  // A late close from runtimes that do emit it is ignored (no double handling).
  sock.serverClose(1006);
  await tick();
  assert.equal(FakeSocket.instances.length, 1);
});

test('a reconnect attempt whose handshake errors without close keeps backing off', async () => {
  const { conn, connect } = setup('subscriber');
  const sock = await connect();
  sock.serverClose(1006); // network drop → reconnect scheduled
  await new Promise((r) => setTimeout(r, 20));
  assert.ok(FakeSocket.instances.length >= 2, 'first reconnect attempt opened');
  FakeSocket.instances[1].onerror?.({}); // refused, no close event
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(FakeSocket.instances.length, 3, 'exactly one next attempt after an error-only failure');
  // Runtimes that DO emit close afterwards must not schedule a second attempt.
  FakeSocket.instances[1].serverClose(1006);
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(FakeSocket.instances.length, 3, 'a late close after error is ignored (no double reconnect)');
  conn.disconnect();
});


// ── Physical-acceptance regression: "microphone toggle: NETWORK_ERROR Load failed" ──
// In the browser, the preflight for X-Media-Participant-Token was refused, so
// fetch() rejected with a bare TypeError ("Load failed" in Safari). The SDK
// must surface that as a typed NETWORK_ERROR that names the failing request,
// and must never report success.
test('updateMediaState: a fetch rejection is a typed NETWORK_ERROR naming the request (no false success)', async () => {
  const original = globalThis.fetch;
  const seen: { method?: string; headers: Record<string, string> } = { headers: {} };
  globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
    seen.method = init?.method;
    seen.headers = Object.fromEntries(Object.entries((init?.headers ?? {}) as Record<string, string>).map(([k, v]) => [k.toLowerCase(), v]));
    throw new TypeError('Load failed');
  }) as typeof fetch;
  try {
    const media = new MediaModule(newClient());
    media.participantTokens.set({ sessionId: 'sess-1', participantId: 'part-1', token: 'ptok', expiresAt: '2999-01-01T00:00:00Z' });
    await assert.rejects(
      media.participants.updateMediaState('sess-1', 'part-1', { microphone_enabled: false }),
      (err: { code?: string; message?: string }) => {
        assert.equal(err.code, 'NETWORK_ERROR');
        assert.ok((err.message ?? '').includes('PATCH /media/sessions/sess-1/participants/part-1/media-state'), err.message);
        assert.ok((err.message ?? '').includes('Load failed'), err.message);
        return true;
      },
    );
    assert.equal(seen.method, 'PATCH');
    // This is the header the backend CORS policy must allow (backend/cmd/api/cors_test.go).
    assert.equal(seen.headers['x-media-participant-token'], 'ptok');
  } finally {
    globalThis.fetch = original;
  }
});
