import { MEDIA_PARTICIPANT_TOKEN_HEADER } from './client.js';

/**
 * Participant identity (contract §2). `POST /sessions/:id/join` (and the
 * signaling `ready` frame) issue a signed participant token for one
 * participant of one session (24 h). It is the only way a guest can prove who
 * they are, and it lets any client resume the same participant row.
 *
 * The SDK keeps one token per session in memory and sends it automatically:
 *  - as `X-Media-Participant-Token` on participant self-service calls
 *    (only when the call targets the participant the token belongs to);
 *  - as `participant_token` on the signaling WebSocket;
 *  - as `participant_token` in the `join` body to resume (while unexpired).
 *
 * Persist it yourself (e.g. `sessionStorage`) with `get()` / `set()` if a
 * guest must survive a page reload.
 */
export interface StoredParticipantToken {
  sessionId: string;
  participantId: string;
  token: string;
  /** RFC 3339; absent when unknown (e.g. learned from a signaling `ready` frame). */
  expiresAt?: string;
  /** Breakout room the participant was last routed to (join response / signaling). */
  breakoutRoomId?: string;
}

export class ParticipantTokenStore {
  private readonly bySession = new Map<string, StoredParticipantToken>();

  constructor(private readonly now: () => number = () => Date.now()) {}

  /** Stores (or replaces) the token of `sessionId`. */
  set(entry: StoredParticipantToken): void {
    this.bySession.set(entry.sessionId, { ...entry });
  }

  /** The stored entry of `sessionId` (even if expired), if any. */
  get(sessionId: string): StoredParticipantToken | undefined {
    const e = this.bySession.get(sessionId);
    return e ? { ...e } : undefined;
  }

  /** The stored, unexpired token of `sessionId`, if any. */
  validToken(sessionId: string): string | undefined {
    const e = this.bySession.get(sessionId);
    return e && !this.expired(e) ? e.token : undefined;
  }

  /** The stored, unexpired token for `participantId` in `sessionId`. */
  tokenFor(sessionId: string, participantId: string): string | undefined {
    const e = this.bySession.get(sessionId);
    return e && e.participantId === participantId && !this.expired(e) ? e.token : undefined;
  }

  /** The stored, unexpired token for `participantId` in any session (telemetry has no session in its path). */
  tokenForParticipant(participantId: string): string | undefined {
    for (const e of this.bySession.values()) {
      if (e.participantId === participantId && !this.expired(e)) return e.token;
    }
    return undefined;
  }

  /** Updates the breakout room of the stored entry (no-op when nothing is stored). */
  setBreakoutRoom(sessionId: string, breakoutRoomId: string | undefined): void {
    const e = this.bySession.get(sessionId);
    if (e) e.breakoutRoomId = breakoutRoomId;
  }

  /** Forgets the token of `sessionId`. */
  clear(sessionId: string): void {
    this.bySession.delete(sessionId);
  }

  /** Forgets every stored token. */
  clearAll(): void {
    this.bySession.clear();
  }

  /** Header map for a self-service call, or `undefined` when no proof token applies. */
  headers(token: string | undefined): Record<string, string> | undefined {
    return token ? { [MEDIA_PARTICIPANT_TOKEN_HEADER]: token } : undefined;
  }

  private expired(e: StoredParticipantToken): boolean {
    if (!e.expiresAt) return false;
    const t = Date.parse(e.expiresAt);
    return Number.isFinite(t) && t <= this.now();
  }
}
