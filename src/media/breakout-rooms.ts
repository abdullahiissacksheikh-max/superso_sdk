import { HttpClient } from '../client/index.js';
import { seg, sessionPath } from './client.js';
import { withMediaErrors } from './errors.js';
import { IBreakoutRoomsModule } from './interfaces.js';
import { BreakoutRoomRequest } from './requests.js';
import { CloseAllBreakoutRoomsResult, ListBreakoutRoomsResult } from './responses.js';
import { BreakoutRoomParticipant, BreakoutRoomWithParticipants } from './types.js';

/**
 * BreakoutRoomsModule — `/media/sessions/:sessionId/breakout-rooms…`.
 * Reads need a read key (R); every mutation needs an end-user access token of
 * a privileged participant (W, U, H).
 *
 * Moving a participant closes their signaling connections with
 * `MEDIA_BREAKOUT_MOVED` (reason = target room id); closing a room or
 * returning a participant uses `MEDIA_BREAKOUT_CLOSED`. The SDK's signaling
 * connection reconnects to the right room automatically.
 */
export class BreakoutRoomsModule implements IBreakoutRoomsModule {
  constructor(private readonly client: HttpClient) {}

  /** `GET /media/sessions/:sessionId/breakout-rooms` (R) — `{rooms, total}`, each room with `participant_ids`. */
  async list(sessionId: string): Promise<ListBreakoutRoomsResult> {
    return withMediaErrors(async () => {
      const { data } = await this.client.get<ListBreakoutRoomsResult>(sessionPath(sessionId, '/breakout-rooms'));
      return data;
    });
  }

  /** `GET /media/sessions/:sessionId/breakout-rooms/:roomId` (R). */
  async get(sessionId: string, roomId: string): Promise<BreakoutRoomWithParticipants> {
    return withMediaErrors(async () => {
      const { data } = await this.client.get<BreakoutRoomWithParticipants>(sessionPath(sessionId, `/breakout-rooms/${seg(roomId)}`));
      return data;
    });
  }

  /** `POST /media/sessions/:sessionId/breakout-rooms` (W, U, H) — body `{title}`. */
  async create(sessionId: string, request: BreakoutRoomRequest): Promise<BreakoutRoomWithParticipants> {
    return withMediaErrors(async () => {
      const { data } = await this.client.post<BreakoutRoomWithParticipants>(sessionPath(sessionId, '/breakout-rooms'), request);
      return data;
    });
  }

  /** `PATCH /media/sessions/:sessionId/breakout-rooms/:roomId` (W, U, H) — rename, body `{title}`. */
  async update(sessionId: string, roomId: string, request: BreakoutRoomRequest): Promise<BreakoutRoomWithParticipants> {
    return withMediaErrors(async () => {
      const { data } = await this.client.patch<BreakoutRoomWithParticipants>(sessionPath(sessionId, `/breakout-rooms/${seg(roomId)}`), request);
      return data;
    });
  }

  /** `POST /media/sessions/:sessionId/breakout-rooms/:roomId/close` (W, U, H) — members return to the main room. */
  async close(sessionId: string, roomId: string): Promise<void> {
    await withMediaErrors(async () => {
      await this.client.post<null>(sessionPath(sessionId, `/breakout-rooms/${seg(roomId)}/close`));
    });
  }

  /** `POST /media/sessions/:sessionId/breakout-rooms/close-all` (W, U, H) — `{closed}`. */
  async closeAll(sessionId: string): Promise<CloseAllBreakoutRoomsResult> {
    return withMediaErrors(async () => {
      const { data } = await this.client.post<CloseAllBreakoutRoomsResult>(sessionPath(sessionId, '/breakout-rooms/close-all'));
      return data;
    });
  }

  /** `DELETE /media/sessions/:sessionId/breakout-rooms/:roomId` (W, U, H). */
  async remove(sessionId: string, roomId: string): Promise<void> {
    await withMediaErrors(async () => {
      await this.client.delete<null>(sessionPath(sessionId, `/breakout-rooms/${seg(roomId)}`));
    });
  }

  /** `POST /media/sessions/:sessionId/breakout-rooms/:roomId/participants/:participantId/move` (W, U, H). */
  async move(sessionId: string, roomId: string, participantId: string): Promise<BreakoutRoomParticipant> {
    return withMediaErrors(async () => {
      const { data } = await this.client.post<BreakoutRoomParticipant>(
        sessionPath(sessionId, `/breakout-rooms/${seg(roomId)}/participants/${seg(participantId)}/move`)
      );
      return data;
    });
  }

  /** `POST /media/sessions/:sessionId/breakout-rooms/participants/:participantId/return` (W, U, H) — back to the main room. */
  async returnToMain(sessionId: string, participantId: string): Promise<void> {
    await withMediaErrors(async () => {
      await this.client.post<null>(sessionPath(sessionId, `/breakout-rooms/participants/${seg(participantId)}/return`));
    });
  }
}
