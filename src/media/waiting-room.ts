import { HttpClient } from '../client/index.js';
import { seg, sessionPath } from './client.js';
import { withMediaErrors } from './errors.js';
import { IWaitingRoomModule } from './interfaces.js';
import { ParticipantTokenStore } from './participant-tokens.js';
import { ParticipantCallOptions, WaitingRoomDecisionRequest } from './requests.js';
import { AdmitAllResult, WaitingRoomQueue } from './responses.js';
import { WaitingRoomEntry } from './types.js';

/**
 * WaitingRoomModule — `/media/sessions/:sessionId/waiting-room…`.
 *
 * There is no "enqueue" call: `sessions.join()` puts a non-privileged caller
 * into the waiting room automatically when the session has one
 * (`admission: "waiting"`, `waiting_entry` in the response). The waiting
 * participant then polls `status()` (or listens for `waiting.admitted`) and
 * connects signaling once admitted.
 *
 * Host calls (queue, admit, reject, ban, admitAll) need an end-user access
 * token of a privileged participant (U, H).
 */
export class WaitingRoomModule implements IWaitingRoomModule {
  constructor(
    private readonly client: HttpClient,
    private readonly tokens: ParticipantTokenStore
  ) {}

  /** `GET /media/sessions/:sessionId/waiting-room/queue` (R, U, H) — `{entries, total}` (each entry embeds `participant`). */
  async queue(sessionId: string): Promise<WaitingRoomQueue> {
    return withMediaErrors(async () => {
      const { data } = await this.client.get<WaitingRoomQueue>(sessionPath(sessionId, '/waiting-room/queue'));
      return data;
    });
  }

  /**
   * `GET /media/sessions/:sessionId/waiting-room/:entryId` (R; the entry's own
   * participant — via the stored participant token — or a host). Any other
   * caller gets MEDIA_WAITING_ENTRY_NOT_FOUND.
   */
  async status(sessionId: string, entryId: string, options?: ParticipantCallOptions): Promise<WaitingRoomEntry> {
    const headers = this.tokens.headers(options?.participantToken ?? this.tokens.validToken(sessionId));
    return withMediaErrors(async () => {
      const { data } = await this.client.get<WaitingRoomEntry>(sessionPath(sessionId, `/waiting-room/${seg(entryId)}`), headers ? { headers } : undefined);
      return data;
    });
  }

  /** `POST /media/sessions/:sessionId/waiting-room/admit-all` (W, U, H) — `{admitted}`. */
  async admitAll(sessionId: string): Promise<AdmitAllResult> {
    return withMediaErrors(async () => {
      const { data } = await this.client.post<AdmitAllResult>(sessionPath(sessionId, '/waiting-room/admit-all'));
      return data;
    });
  }

  /** `POST /media/sessions/:sessionId/waiting-room/:entryId/admit` (W, U, H). */
  admit(sessionId: string, entryId: string, request?: WaitingRoomDecisionRequest): Promise<WaitingRoomEntry> {
    return this.decide(sessionId, entryId, 'admit', request);
  }

  /** `POST /media/sessions/:sessionId/waiting-room/:entryId/reject` (W, U, H). */
  reject(sessionId: string, entryId: string, request?: WaitingRoomDecisionRequest): Promise<WaitingRoomEntry> {
    return this.decide(sessionId, entryId, 'reject', request);
  }

  /** `POST /media/sessions/:sessionId/waiting-room/:entryId/ban` (W, U, H) — sticky: the user can never rejoin this session. */
  ban(sessionId: string, entryId: string, request?: WaitingRoomDecisionRequest): Promise<WaitingRoomEntry> {
    return this.decide(sessionId, entryId, 'ban', request);
  }

  private async decide(sessionId: string, entryId: string, decision: 'admit' | 'reject' | 'ban', request?: WaitingRoomDecisionRequest): Promise<WaitingRoomEntry> {
    return withMediaErrors(async () => {
      const { data } = await this.client.post<WaitingRoomEntry>(sessionPath(sessionId, `/waiting-room/${seg(entryId)}/${decision}`), request);
      return data;
    });
  }
}
