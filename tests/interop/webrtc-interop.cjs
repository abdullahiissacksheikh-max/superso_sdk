/* eslint-disable */
// Web SDK ↔ real backend ↔ real WebRTC interop (automated simulation).
//
// Drives the freshly compiled CommonJS SDK against a running Superso backend, with
// libwebrtc's RTCPeerConnection (@roamhq/wrtc — the WebRTC engine Chrome uses)
// standing in for the browser and synthetic audio/video sources standing in for
// camera, microphone and screen. It is launched by the Go integration test
// `TestWebSDKInterop` (backend/internal/modules/media/tests/js_interop_test.go),
// which provisions the tenant, users and sessions and passes them in
// bounded private stdin. This is NOT physical-device validation: no real camera,
// microphone, display capture or browser UI is involved.
//
// Output: one JSON line per check on stdout; exit code 0 only if every check passed.

const path = require('path');
const fs = require('node:fs');
const guard = require('./local-network-guard.cjs');
const sdpDiagnostics = guard.diagnostics();
const chunks=[]; let cfgBytes=0;
for (;;) { const b=Buffer.alloc(4096); const n=fs.readSync(0,b,0,b.length,null); if(!n)break; cfgBytes+=n; if(cfgBytes>32768)throw Error('INTEROP_CONFIG_BOUND'); chunks.push(b.subarray(0,n)); }
const cfg = JSON.parse(Buffer.concat(chunks).toString('utf8'));
const localConfiguration = guard.configuration(cfg);
const localCounts={admitted:0,dropped:0,rejected:0};
const SDK = require(path.resolve(cfg.sdkDist));
const wrtc = require(cfg.wrtcModule);
const { RTCPeerConnection } = wrtc;
const { RTCAudioSource, RTCVideoSource } = wrtc.nonstandard;

const { Superso, parseRemoteStreamId } = SDK;
let failed = 0;
function check(name, ok, detail) {
  if (!ok) failed++;
  // Assertion expressions remain unchanged; diagnostic detail may contain credentials.
  process.stdout.write(JSON.stringify({ check: name, ok: !!ok }) + '\n');
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let step = 'start';
// Hard watchdog: never hang the calling test.
setTimeout(() => { check('watchdog: run exceeded 120 s', false, step); process.stdout.write(JSON.stringify({ summary: true, failed, localSdpDiagnostics:sdpDiagnostics.summary() }) + '\n'); process.exit(1); }, 120000).unref();
function within(p, ms, what) {
  return Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout: ' + what)), ms))]);
}
async function waitUntil(fn, ms, what) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await fn()) return true;
    await sleep(100);
  }
  throw new Error('timeout: ' + what);
}
const client = (token) => new Superso({ baseUrl: cfg.base, apiKey: cfg.writeKey, accessToken: token });
function validateSDP(value,direction,phase) {
  try { return guard.sdp(value); } catch(error) {
    sdpDiagnostics.note(phase,error);
    if(direction==='local') check('local network SDP rejected',false);
    else check('remote network SDP rejected',false);
    throw Error('LOCAL_NETWORK_GUARD');
  }
}

// ── synthetic media ──────────────────────────────────────────────────────────
function audioTrack() {
  const src = new RTCAudioSource();
  const samples = new Int16Array(480);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.round(8000 * Math.sin(i / 8));
  const t = setInterval(() => src.onData({ samples, sampleRate: 48000, bitsPerSample: 16, channelCount: 1, numberOfFrames: 480 }), 10);
  return { track: src.createTrack(), stop: () => clearInterval(t) };
}
function videoTrack() {
  const src = new RTCVideoSource();
  const width = 160, height = 120;
  const data = new Uint8ClampedArray(width * height * 1.5).fill(128);
  const t = setInterval(() => src.onFrame({ width, height, data }), 33);
  return { track: src.createTrack(), stop: () => clearInterval(t) };
}

// ── RFC 3264 §6.1 direction rule (what current browsers enforce) ─────────────
// libwebrtc in @roamhq/wrtc does not reject an answer whose m-line direction is
// incompatible with the offer, but current Chrome/Safari/flutter_webrtc do
// ("Failed to set remote answer sdp: Incompatible send direction"). Every
// publisher answer is therefore checked here before it is applied.
function mlineDirections(sdp) {
  const out = {};
  for (const sec of sdp.split(/\r?\nm=/).slice(1)) {
    const mid = (sec.match(/\r?\na=mid:(\S+)/) || [])[1];
    const port = Number((sec.match(/^\S+ (\d+)/) || [])[1]);
    const dir = (sec.match(/\r?\na=(sendrecv|sendonly|recvonly|inactive)\b/) || [])[1] || 'sendrecv';
    if (mid !== undefined) out[mid] = { dir, port };
  }
  return out;
}
const sends = (d) => d === 'sendrecv' || d === 'sendonly';
const recvs = (d) => d === 'sendrecv' || d === 'recvonly';
function answerViolations(offerSdp, answerSdp) {
  const o = mlineDirections(offerSdp), a = mlineDirections(answerSdp), bad = [];
  for (const [mid, { dir, port }] of Object.entries(a)) {
    if (port === 0 || !o[mid]) continue;
    if ((sends(dir) && !recvs(o[mid].dir)) || (recvs(dir) && !sends(o[mid].dir))) bad.push(`mid ${mid}: offer ${o[mid].dir}, answer ${dir}`);
  }
  return bad;
}
const answerAudit = { checked: 0, violations: [] };

// ── one signaling connection + RTCPeerConnection, through the SDK ────────────
async function openPeer(sp, sessionId, role) {
  const ws = sp.media.websocket;
  const st = { ws, pc: null, ready: null, terminated: [], disconnects: [], reconnecting: 0, remote: [] };
  ws.onTerminated((p) => st.terminated.push(p.code));
  ws.onDisconnect((p) => st.disconnects.push(p.code));
  ws.onReconnecting(() => st.reconnecting++);
  const ready = new Promise((res) => ws.onReady((r) => res(r)));
  await within(ws.connect(sessionId, { role }), 8000, role + ' connect');
  st.ready = await within(ready, 8000, role + ' ready');
  const pc = new RTCPeerConnection(localConfiguration);
  st.pc = pc;
  pc.onicecandidate = (e) => {
    if (e.candidate) {
      try {
        if (!guard.candidate(e.candidate.candidate,true)) { localCounts.dropped++; return; }
        localCounts.admitted++;
        ws.sendIceCandidate({ candidate: e.candidate.candidate, sdpMid: e.candidate.sdpMid, sdpMLineIndex: e.candidate.sdpMLineIndex });
      } catch { localCounts.rejected++; check('local network candidate rejected',false); }
    }
  };
  const pending = [];
  ws.onIceCandidate(async (c) => {
    try { guard.candidate(c.candidate); } catch { localCounts.rejected++; check('remote network candidate rejected',false); return; }
    const init = { candidate: c.candidate, sdpMid: c.sdpMid ?? undefined, sdpMLineIndex: c.sdpMLineIndex ?? undefined };
    if (!pc.remoteDescription) pending.push(init);
    else await pc.addIceCandidate(init).catch(() => check('native candidate admission failed',false));
  });
  const flush = async () => { while (pending.length) { const init=pending.shift(); guard.candidate(init.candidate); await pc.addIceCandidate(init).catch(() => check('native candidate admission failed',false)); } };
  if (role === 'subscriber') {
    // Serialise renegotiations: the SFU may send several offers back to back.
    let chain = Promise.resolve();
    ws.onOffer((o) => {
      chain = chain.then(async () => {
        validateSDP(o.sdp,'remote','subscriber_remote_offer');
        await pc.setRemoteDescription({ type: 'offer', sdp: o.sdp });
        await flush();
        const ans = await pc.createAnswer();
        validateSDP(ans.sdp,'local','subscriber_created_answer');
        await pc.setLocalDescription(ans);
        validateSDP(ans.sdp,'local','subscriber_set_local_answer');
        ws.sendAnswer(ans.sdp);
      }).catch((e) => check('subscriber renegotiation', false, String(e)));
    });
    pc.ontrack = (e) => st.remote.push({ trackId: e.track.id, kind: e.track.kind, streamId: e.streams[0] && e.streams[0].id, track: e.track });
  } else {
    st.answers = [];
    ws.onAnswer(async (a) => {
      const offer = pc.pendingLocalDescription || pc.localDescription;
      if (offer) {
        answerAudit.checked++;
        answerAudit.violations.push(...answerViolations(offer.sdp, a.sdp));
      }
      validateSDP(a.sdp,'remote','publisher_remote_answer');
      await pc.setRemoteDescription({ type: 'answer', sdp: a.sdp });
      await flush();
      st.answers.push(Date.now());
    });
  }
  return st;
}

async function negotiate(pub) {
  const before = pub.answers.length;
  const offer = await pub.pc.createOffer();
  validateSDP(offer.sdp,'local','publisher_created_offer');
  await pub.pc.setLocalDescription(offer);
  validateSDP(offer.sdp,'local','publisher_set_local_offer');
  pub.ws.sendOffer(offer.sdp);
  await waitUntil(() => pub.answers.length > before, 8000, 'publisher answer');
}

// packetsReceived per remote track id, from the subscriber's getStats().
async function rxPackets(sub) {
  const out = {};
  const stats = await sub.pc.getStats();
  stats.forEach((s) => {
    if (s.type === 'inbound-rtp') {
      const id = s.trackIdentifier || s.trackId;
      if (id) out[id] = (out[id] || 0) + (s.packetsReceived || 0);
    }
  });
  // Older libwebrtc builds key inbound-rtp by `track` stats: resolve via mid.
  if (Object.keys(out).length === 0) {
    const byMid = {};
    stats.forEach((s) => { if (s.type === 'inbound-rtp' && s.mid !== undefined) byMid[s.mid] = s.packetsReceived || 0; });
    for (const t of sub.pc.getTransceivers()) if (t.receiver && t.receiver.track && byMid[t.mid] !== undefined) out[t.receiver.track.id] = byMid[t.mid];
  }
  return out;
}
async function growing(sub, trackId, ms) {
  const a = (await rxPackets(sub))[trackId] || 0;
  await sleep(ms);
  const b = (await rxPackets(sub))[trackId] || 0;
  return b > a;
}

async function main() {
  const S = cfg.sessionId;
  const host = client(cfg.hostToken), alice = client(cfg.aliceToken), bob = client(cfg.bobToken);

  step = 'join (REST via SDK)';
  // ── join (REST via SDK) ────────────────────────────────────────────────────
  const ja = await alice.media.sessions.join(S);
  const jb = await bob.media.sessions.join(S);
  const pid = ja.participant.id;
  check('join returns participant + stored token', !!pid && !!alice.media.participantTokens.tokenFor(S, pid));
  check('join resolves Auth display name', ja.participant.display_name === 'Alice Interop', ja.participant.display_name);

  step = 'publish mic + camera + screen, subscribe';
  // ── publish mic + camera + screen, subscribe ───────────────────────────────
  // The host stays connected for the whole run: an empty room ends the
  // session by contract (ended_reason = room_empty), verified at the end.
  const hostSub = await openPeer(host, S, 'subscriber');
  const bobSub = await openPeer(bob, S, 'subscriber');
  const alicePub = await openPeer(alice, S, 'publisher');
  check('ready frame carries participant id', alicePub.ready.participantId === pid);
  const mic = audioTrack(), cam = videoTrack(), scr = videoTrack();
  const mainStream = new wrtc.MediaStream([mic.track, cam.track]);
  const scrStream = new wrtc.MediaStream([scr.track]);
  alicePub.pc.addTrack(mic.track, mainStream);
  alicePub.pc.addTrack(cam.track, mainStream);
  const scrSender = alicePub.pc.addTrack(scr.track, scrStream);
  alicePub.ws.sendTrackInfo(mic.track.id, 'microphone');
  alicePub.ws.sendTrackInfo(cam.track.id, 'camera');
  alicePub.ws.sendTrackInfo(scr.track.id, 'screen');
  await negotiate(alicePub);

  await waitUntil(async () => {
    const rx = await rxPackets(bobSub);
    return (rx[mic.track.id] || 0) > 5 && (rx[cam.track.id] || 0) > 5 && (rx[scr.track.id] || 0) > 5;
  }, 20000, 'bob receives mic/cam/screen RTP');
  check('subscriber receives RTP for mic, camera and screen', true);

  const byId = Object.fromEntries(bobSub.remote.map((r) => [r.trackId, r]));
  const idMain = parseRemoteStreamId(byId[mic.track.id] && byId[mic.track.id].streamId);
  const idScr = parseRemoteStreamId(byId[scr.track.id] && byId[scr.track.id].streamId);
  check('parseRemoteStreamId(main) = publisher participant', idMain && idMain.participantId === pid && idMain.stream === 'main', idMain);
  check('parseRemoteStreamId(screen) = publisher participant, screen', idScr && idScr.participantId === pid && idScr.stream === 'screen', idScr);
  check('browser stream id is never forwarded', !bobSub.remote.some((r) => r.streamId === mainStream.id || r.streamId === scrStream.id));

  step = 'mute / unmute cycles (server-authoritative, RTP level)';
  // ── mute / unmute cycles (server-authoritative, RTP level) ─────────────────
  for (let i = 0; i < 3; i++) {
    await host.media.moderation.mute(S, pid);
    await sleep(500);
    check(`cycle ${i}: muted audio not forwarded`, !(await growing(bobSub, mic.track.id, 600)));
    check(`cycle ${i}: camera continues while muted`, await growing(bobSub, cam.track.id, 600));
    await host.media.moderation.unmute(S, pid);
    await sleep(500);
    check(`cycle ${i}: audio resumes after unmute`, await growing(bobSub, mic.track.id, 600));
  }

  step = 'screen share stop → restart';
  // ── screen share stop → restart ────────────────────────────────────────────
  alicePub.pc.removeTrack(scrSender);
  scr.stop();
  await negotiate(alicePub);
  await sleep(800);
  check('stopped screen share is no longer forwarded', !(await growing(bobSub, scr.track.id, 600)));
  check('camera continues after screen share stops', await growing(bobSub, cam.track.id, 600));
  // Server state must reconcile: the share ended, so no ghost screen publisher.
  let ghost = null;
  try {
    await waitUntil(async () => {
      const p = await host.media.sessions.getParticipant(S, pid);
      const tr = await host.media.sessions.tracks(S, { limit: 100 });
      const t1 = tr.items.find((t) => t.track_id === scr.track.id);
      ghost = { screen_share_active: p.screen_share_active, track_ended_at: t1 && t1.ended_at };
      return p.screen_share_active === false && t1 && t1.ended_at;
    }, 8000, 'server reconciles stopped screen share');
    check('server reconciles stopped screen share (flag off, track ended)', true, ghost);
  } catch (e) {
    check('server reconciles stopped screen share (flag off, track ended)', false, ghost);
  }
  let scr2 = videoTrack();
  const scrStream2 = new wrtc.MediaStream([scr2.track]);
  const remoteBefore = bobSub.remote.length;
  let scrSender2 = alicePub.pc.addTrack(scr2.track, scrStream2);
  alicePub.ws.sendTrackInfo(scr2.track.id, 'screen');
  await negotiate(alicePub);
  // A real browser may REUSE the subscriber transceiver of the previous share,
  // so the receiver track id need not match the publisher's new track id —
  // which is exactly why identity is carried by the stream id. Key on ontrack.
  await waitUntil(() => bobSub.remote.length > remoteBefore, 15000, 'ontrack for restarted screen share');
  const r2 = bobSub.remote[bobSub.remote.length - 1];
  const id2 = parseRemoteStreamId(r2.streamId);
  check('restarted screen share: ontrack with identity (screen)', id2 && id2.participantId === pid && id2.stream === 'screen', id2);
  await waitUntil(async () => ((await rxPackets(bobSub))[r2.trackId] || 0) > 0 && (await growing(bobSub, r2.trackId, 500)), 15000, 'restarted screen share RTP');
  check('restarted screen share RTP flowing', true);
  const tr2 = await host.media.sessions.tracks(S, { limit: 100 });
  const liveScreens = tr2.items.filter((t) => t.source === 'screen' && !t.ended_at);
  check('exactly one live screen track after restart (no ghost)', liveScreens.length === 1 && liveScreens[0].track_id === scr2.track.id, liveScreens.map((t) => t.track_id));
  const pAfter = await host.media.sessions.getParticipant(S, pid);
  check('screen_share_active true after restart', pAfter.screen_share_active === true);

  step = 'screen share: repeated in-session stop/start cycles';
  // ── repeated stop → start on the SAME publisher PeerConnection ─────────────
  // removeTrack + renegotiate, as a browser does for both the app's Stop and
  // the native "Stop sharing" (track ended). Camera/microphone keep flowing.
  let current = scr2, currentRx = r2.trackId;
  for (let i = 1; i <= 3; i++) {
    alicePub.pc.removeTrack(scrSender2);
    current.stop();
    await negotiate(alicePub);
    let state = null;
    try {
      await waitUntil(async () => {
        const p = await host.media.sessions.getParticipant(S, pid);
        state = p.screen_share_active;
        return p.screen_share_active === false;
      }, 8000, 'flag off');
      check(`cycle ${i}: stop → server reports screen_share_active=false`, true);
    } catch (e) {
      check(`cycle ${i}: stop → server reports screen_share_active=false`, false, state);
    }
    check(`cycle ${i}: stopped share no longer forwarded (no stale remote tile)`, !(await growing(bobSub, currentRx, 600)));
    check(`cycle ${i}: camera and microphone continue`, (await growing(bobSub, cam.track.id, 600)) && (await growing(bobSub, mic.track.id, 600)));
    const next = videoTrack();
    const before = bobSub.remote.length;
    scrSender2 = alicePub.pc.addTrack(next.track, new wrtc.MediaStream([next.track]));
    alicePub.ws.sendTrackInfo(next.track.id, 'screen');
    await negotiate(alicePub);
    await waitUntil(() => bobSub.remote.length > before, 15000, `cycle ${i}: ontrack for the new share`);
    const rx = bobSub.remote[bobSub.remote.length - 1];
    const id = parseRemoteStreamId(rx.streamId);
    check(`cycle ${i}: new share delivered with identity (screen)`, id && id.participantId === pid && id.stream === 'screen', id);
    await waitUntil(async () => (await growing(bobSub, rx.trackId, 500)), 15000, `cycle ${i}: new share RTP`);
    const pNow = await host.media.sessions.getParticipant(S, pid);
    check(`cycle ${i}: start → server reports screen_share_active=true`, pNow.screen_share_active === true);
    const trs = await host.media.sessions.tracks(S, { limit: 200 });
    const live = trs.items.filter((t) => t.source === 'screen' && !t.ended_at);
    check(`cycle ${i}: exactly one live screen track (no duplicate)`, live.length === 1 && live[0].track_id === next.track.id, live.map((t) => t.track_id));
    current = next; currentRx = rx.trackId;
  }
  check('every publisher answer satisfies RFC 3264 directions (accepted by current browsers)',
    answerAudit.violations.length === 0, { checked: answerAudit.checked, violations: answerAudit.violations });
  scr2 = current;

  step = 'reconnect: a second publisher connection supersedes the first';
  // ── reconnect: a second publisher connection supersedes the first ──────────
  const alice2 = client(cfg.aliceToken);
  const pub2 = await openPeer(alice2, S, 'publisher');
  await waitUntil(() => alicePub.terminated.includes('MEDIA_SUPERSEDED'), 8000, 'old connection terminated with MEDIA_SUPERSEDED');
  check('old connection terminated with MEDIA_SUPERSEDED', true);
  check('same participant on the new connection', pub2.ready.participantId === pid, pub2.ready.participantId);
  await sleep(3000);
  check('superseded connection does not reconnect (no loop)', alicePub.reconnecting === 0 && !alicePub.ws.isConnected(), { reconnecting: alicePub.reconnecting });
  const list = await host.media.sessions.participants(S, { limit: 100 });
  const rows = list.items.filter((p) => p.user_id === ja.participant.user_id);
  check('no duplicate participant after reconnect', rows.length === 1, rows.length);
  pub2.ws.disconnect(); pub2.pc.close();

  step = 'leave → rejoin keeps identity';
  // ── leave → rejoin keeps identity ──────────────────────────────────────────
  bobSub.ws.disconnect(); bobSub.pc.close();
  await bob.media.participants.leave(S, jb.participant.id);
  const jb2 = await bob.media.sessions.join(S);
  check('rejoin returns the same participant id', jb2.participant.id === jb.participant.id);
  check('rejoin keeps the display name', jb2.participant.display_name === 'Bob Interop', jb2.participant.display_name);

  step = 'speaker queue, attendance';
  // ── speaker queue, attendance ──────────────────────────────────────────────
  const entry = await alice.media.speakerQueue.join(S, pid, { reason: 'question' });
  const q = await host.media.speakerQueue.list(S);
  check('speaker queue join visible to host', q.entries.some((e) => e.id === entry.id));
  const att = await host.media.attendance.summary(S);
  check('attendance recorded for connected participants', att.total >= 1, att.total);

  step = 'failure paths';
  // ── failure paths ──────────────────────────────────────────────────────────
  try {
    await alice.media.sessions.join('00000000-0000-4000-8000-000000000000');
    check('join unknown session fails', false);
  } catch (e) {
    check('join unknown session → MEDIA_SESSION_NOT_FOUND', e.code === 'MEDIA_SESSION_NOT_FOUND', e.code);
  }
  try {
    await bob.media.moderation.kick(S, pid);
    check('non-host kick refused', false);
  } catch (e) {
    check('non-host kick refused (host authorization)', ['MEDIA_NOT_HOST', 'MEDIA_INSUFFICIENT_RANK'].includes(e.code), e.code);
  }

  step = 'waiting room';
  // ── waiting room ───────────────────────────────────────────────────────────
  const W = cfg.waitingSessionId;
  const wj = await bob.media.sessions.join(W);
  check('waiting room: newcomer is queued', wj.admission === 'waiting' && !!wj.waiting_entry, wj.admission);
  let refused = null;
  const wsW = client(cfg.bobToken).media.websocket;
  wsW.onTerminated((p) => (refused = p.code));
  wsW.onError(() => {});
  wsW.onClose((c) => { if (!refused) refused = c.disconnectCode || 'closed'; });
  step = 'waiting room: connect before admission';
  let connectErr = null;
  await within(wsW.connect(W, { role: 'subscriber', participantToken: wj.participant_token, autoReconnect: false }), 8000, 'waiting connect').catch((e) => (connectErr = e));
  check('waiting room: connect() rejects (no hang) before admission', connectErr !== null && !String(connectErr).includes('timeout'), String(connectErr));
  await sleep(1500);
  check('waiting room: signaling refused before admission', refused !== null && !wsW.isConnected(), refused);
  wsW.disconnect();
  step = 'waiting room: admit';
  await host.media.waitingRoom.admit(W, wj.waiting_entry.id);
  step = 'waiting room: connect after admission';
  const wsub = await openPeer(client(cfg.bobToken), W, 'subscriber');
  check('waiting room: admitted participant connects', wsub.ready && wsub.ready.participantId === wj.participant.id);
  wsub.ws.disconnect(); wsub.pc.close();

  step = 'kick terminates the connection, no reconnect';
  // ── kick terminates the connection, no reconnect ──────────────────────────
  const pub3 = await openPeer(client(cfg.aliceToken), S, 'publisher');
  await host.media.moderation.kick(S, pid, { reason: 'interop' });
  await waitUntil(() => pub3.terminated.includes('MEDIA_KICKED'), 8000, 'kicked terminated');
  await sleep(1500);
  check('kick → MEDIA_KICKED terminal, no reconnect', pub3.reconnecting === 0 && !pub3.ws.isConnected());
  pub3.pc.close();

  step = 'session termination when the room empties';
  hostSub.ws.disconnect(); hostSub.pc.close();
  await waitUntil(async () => {
    const ss = await host.media.sessions.get(S);
    return ss.status === 'ended' && ss.ended_reason === 'room_empty';
  }, 8000, 'session ended (room_empty)');
  check('last connection leaving ends the session (room_empty)', true);
  try {
    await client(cfg.aliceToken).media.sessions.join(S);
    check('join after end refused', false);
  } catch (e) {
    check('join after end → MEDIA_SESSION_ENDED', e.code === 'MEDIA_SESSION_ENDED', e.code);
  }

  step = 'cleanup';
  // ── cleanup ────────────────────────────────────────────────────────────────
  mic.stop(); cam.stop(); scr2.stop();
  alicePub.pc.close();
}

main()
  .catch((e) => check('interop run', false, String(e && e.stack || e)))
  .finally(() => {
    check('actual loopback candidate admitted',localCounts.admitted>0);
    process.stdout.write(JSON.stringify({ summary: true, failed, networkCounts: localCounts, localSdpDiagnostics:sdpDiagnostics.summary() }) + '\n');
    setTimeout(() => process.exit(failed ? 1 : 0), 200);
  });
