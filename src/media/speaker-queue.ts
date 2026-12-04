import { HttpClient } from '../client/index.js';
import { seg, sessionPath } from './client.js';
import { withMediaErrors } from './errors.js';
import { ISpeakerQueueModule } from './interfaces.js';
import { ParticipantTokenStore } from './participant-tokens.js';
import { JoinSpeakerQueueOptions, ParticipantCallOptions, PromoteSpeakerRequest } from './requests.js';
import { SpeakerQueueResult } from './responses.js';
import { SpeakerQueueEntry } from './types.js';
import { validateParticipantId } from './validators.js';

/**
 * SpeakerQueueModule — `/media/sessions/:sessionId/speaker-queue…`.
 * Participants join/leave as themselves (P — stored participant token or the
 * participant's own end-user token); hosts (U, H) promote, end turns, remove
 * entries and set priorities. Every change emits `speaker_queue.updated`.
 */
export class SpeakerQueueModule implements ISpeakerQueueModule {
  constructor(
    private readonly client: HttpClient,
    private readonly tokens: ParticipantTokenStore
  ) {}

  /** `GET /media/sessions/:sessionId/speaker-queue` (R) — `{session_id, entries, total}`. */
  async list(sessionId: string): Promise<SpeakerQueueResult> {
    return withMediaErrors(async () => {
      const { data } = await this.client.get<SpeakerQueueResult>(sessionPath(sessionId, '/speaker-queue'));
      return data;
    });
  }

  /** `POST /media/sessions/:sessionId/speaker-queue` (W, P) — body `{participant_id, reason?}`; you can only enqueue yourself. */
  async join(
    sessionId: string,
    participantId: string,
    request?: JoinSpeakerQueueOptions,
    options?: ParticipantCallOptions
  ): Promise<SpeakerQueueEntry> {
    validateParticipantId(participantId);
    const headers = this.tokens.headers(options?.participantToken ?? this.tokens.tokenFor(sessionId, participantId));
    const body: { participant_id: string; reason?: string } = { participant_id: participantId };
    if (request?.reason !== undefined) body.reason = request.reason;
    return withMediaErrors(async () => {
      const { data } = await this.client.post<SpeakerQueueEntry>(sessionPath(sessionId, '/speaker-queue'), body, { headers });
      return data;
    });
  }

  /** `DELETE /media/sessions/:sessionId/speaker-queue/:participantId` (W; the participant itself, or U + H). */
  async leave(sessionId: string, participantId: string, options?: ParticipantCallOptions): Promise<void> {
    const headers = this.tokens.headers(options?.participantToken ?? this.tokens.tokenFor(sessionId, participantId));
    await withMediaErrors(async () => {
      await this.client.delete<null>(sessionPath(sessionId, `/speaker-queue/${seg(participantId)}`), undefined, headers ? { headers } : undefined);
    });
  }

  /** `POST /media/sessions/:sessionId/speaker-queue/promote` (W, U, H) — promotes `entry_id`, or the next waiting entry when omitted. */
  async promote(sessionId: string, request?: PromoteSpeakerRequest): Promise<SpeakerQueueEntry> {
    return withMediaErrors(async () => {
      const { data } = await this.client.post<SpeakerQueueEntry>(sessionPath(sessionId, '/speaker-queue/promote'), request);
      return data;
    });
  }

  /** `POST /media/sessions/:sessionId/speaker-queue/entries/:entryId/end` (W, U, H) — marks the turn `done`. */
  async endTurn(sessionId: string, entryId: string): Promise<void> {
    await withMediaErrors(async () => {
      await this.client.post<null>(sessionPath(sessionId, `/speaker-queue/entries/${seg(entryId)}/end`));
    });
  }

  /** `DELETE /media/sessions/:sessionId/speaker-queue/entries/:entryId` (W, U, H) — removes the entry. */
  async remove(sessionId: string, entryId: string): Promise<void> {
    await withMediaErrors(async () => {
      await this.client.delete<null>(sessionPath(sessionId, `/speaker-queue/entries/${seg(entryId)}`));
    });
  }

  /** `PATCH /media/sessions/:sessionId/speaker-queue/entries/:entryId/priority` (W, U, H) — body `{priority}`. */
  async setPriority(sessionId: string, entryId: string, priority: number): Promise<void> {
    await withMediaErrors(async () => {
      await this.client.patch<null>(sessionPath(sessionId, `/speaker-queue/entries/${seg(entryId)}/priority`), { priority });
    });
  }
}
