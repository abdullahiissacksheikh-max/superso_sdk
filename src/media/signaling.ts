import { SignalingRole, TrackLabelSource } from './enums.js';
import { IceCandidatePayload, IceServerConfig, MediaConstraints, SessionDescriptionPayload } from './types.js';

/**
 * Wire protocol of the signaling WebSocket `GET /v1/media/signal`
 * (`backend/internal/modules/media/engine/signaling.go`, contract §6/§14).
 *
 * connection.ts is the only caller of `encodeSignalingMessage()` /
 * `decodeSignalingMessage()`.
 *
 * The server accepts SDP/ICE at the top level or inside `data` and emits
 * both shapes; the SDK sends the `data` envelope and reads either shape.
 */

/** Frames the client sends. */
export type ClientSignalingMessage =
  | { type: 'offer'; data: SessionDescriptionPayload }
  | { type: 'answer'; data: SessionDescriptionPayload }
  | { type: 'ice_candidate'; data: IceCandidatePayload }
  | { type: 'ping' }
  | { type: 'track_info'; track_id: string; source: TrackLabelSource };

/** `ready` — sent once right after the upgrade, before any SDP exchange. */
export interface SignalingReadyFrame {
  type: 'ready';
  role: SignalingRole;
  ice_servers?: IceServerConfig[];
  session_id: string;
  participant_id: string;
  participant_token: string;
  /** Present when this connection is routed to a breakout room. */
  breakout_room_id?: string;
  media_constraints?: MediaConstraints;
  timestamp?: number;
}

/** Raw `offer`/`answer` frame (top-level `sdp`/`sdp_type` and/or `data`). */
export interface SignalingSdpFrame {
  type: 'offer' | 'answer';
  sdp?: string;
  sdp_type?: string;
  data?: { type?: string; sdp?: string };
}

/** Raw `ice_candidate` frame (top-level `candidate` object and/or flat `data`). */
export interface SignalingIceFrame {
  type: 'ice_candidate';
  candidate?: IceCandidatePayload;
  data?: { candidate?: string; sdpMid?: string | null; sdpMLineIndex?: number | null };
}

/** `error {code, error}` — a non-fatal protocol error (e.g. `UNKNOWN_TYPE`). */
export interface SignalingErrorFrame {
  type: 'error';
  code: string;
  error: string;
}

/**
 * `disconnect {code, reason}` — sent right before a server-initiated close
 * (WebSocket close code 4000, close reason = `code`). See
 * `MEDIA_DISCONNECT_CODES`.
 */
export interface SignalingDisconnectFrame {
  type: 'disconnect';
  code: string;
  reason: string;
}

/** Frames the server sends. */
export type ServerSignalingMessage =
  | SignalingReadyFrame
  | SignalingSdpFrame
  | SignalingIceFrame
  | SignalingErrorFrame
  | SignalingDisconnectFrame
  | { type: 'pong' };

export function encodeSignalingMessage(message: ClientSignalingMessage): string {
  return JSON.stringify(message);
}

export function decodeSignalingMessage(raw: string): ServerSignalingMessage {
  const parsed = JSON.parse(raw) as { type?: unknown };
  if (!parsed || typeof parsed.type !== 'string') {
    throw new Error('Malformed signaling frame: missing "type".');
  }
  return parsed as ServerSignalingMessage;
}

/** Normalizes an `offer`/`answer` frame to `{type, sdp}`. */
export function sdpOf(frame: SignalingSdpFrame): SessionDescriptionPayload {
  return { type: frame.type, sdp: frame.sdp || frame.data?.sdp || '' };
}

/** Normalizes an `ice_candidate` frame to `{candidate, sdpMid, sdpMLineIndex}`. */
export function candidateOf(frame: SignalingIceFrame): IceCandidatePayload | undefined {
  if (frame.candidate && typeof frame.candidate.candidate === 'string') return frame.candidate;
  if (frame.data && typeof frame.data.candidate === 'string') {
    return { candidate: frame.data.candidate, sdpMid: frame.data.sdpMid ?? null, sdpMLineIndex: frame.data.sdpMLineIndex ?? null };
  }
  return undefined;
}
