import { HttpClient } from '../client/index.js';
import { sessionPath } from './client.js';
import { withMediaErrors } from './errors.js';
import { ISpeakersModule } from './interfaces.js';
import { ActiveSpeakersResult } from './responses.js';

/**
 * SpeakersModule — active-speaker detection. The SFU derives
 * `is_speaking` / `audio_level` from the RFC 6464 audio-level RTP extension
 * and broadcasts `participant_speaking_changed` on `media.<sessionId>`
 * (subscribe with `media.events.onSpeakingChanged()`).
 */
export class SpeakersModule implements ISpeakersModule {
  constructor(private readonly client: HttpClient) {}

  /** `GET /media/sessions/:sessionId/speakers` (R) — participants currently speaking, `{speakers, count}`. */
  async list(sessionId: string): Promise<ActiveSpeakersResult> {
    return withMediaErrors(async () => {
      const { data } = await this.client.get<ActiveSpeakersResult>(sessionPath(sessionId, '/speakers'));
      return data;
    });
  }
}
