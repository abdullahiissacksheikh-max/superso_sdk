import type { ParticipantTokenStore } from './participant-tokens.js';
import { HttpClient } from '../client/index.js';
import { AIJobResponse, AIPurpose, AIJobState } from './responses.js';

export interface RequestAIJobBody {
  purpose: AIPurpose;
  provider?: string;
}

/**
 * MediaAIModule — F12 AI media pipeline job management.
 *
 * Manages AI jobs (summary, sentiment, moderation). `process` runs a pending job
 * through the project's AI Gateway provider. Transcription is unavailable and rejected before enqueue.
 */
export class MediaAIModule {
  constructor(private readonly client: HttpClient, private readonly tokens?: ParticipantTokenStore) {}

  /**
   * `POST /media/sessions/:sessionId/ai-jobs` (W, host required)
   *
   * Requests an AI pipeline job. Job starts in `pending` state.
   */
  async request(sessionId: string, body: RequestAIJobBody): Promise<AIJobResponse> {
    if (body.purpose === 'transcription') throw new RangeError('Transcription unavailable');
    const { data } = await this.client.post<AIJobResponse>(
      `/media/sessions/${sessionId}/ai-jobs`,
      { purpose: body.purpose, provider: body.provider ?? 'internal' },
      { headers: this.tokens?.headers(this.tokens.validToken(sessionId)) },
    );
    return data;
  }

  /**
   * `GET /media/sessions/:sessionId/ai-jobs` (R, host or trusted server)
   *
   * Lists AI jobs for a session, optionally filtered by state.
   */
  async list(sessionId: string, state?: AIJobState): Promise<AIJobResponse[]> {
    const params = state ? `?state=${encodeURIComponent(state)}` : '';
    const { data } = await this.client.get<AIJobResponse[]>(
      `/media/sessions/${sessionId}/ai-jobs${params}`,
      { headers: this.tokens?.headers(this.tokens.validToken(sessionId)) },
    );
    return data;
  }

  /**
   * `GET /media/sessions/:sessionId/ai-jobs/:jobId` (R, host or trusted server)
   *
   * Returns a single AI job.
   */
  async get(sessionId: string, jobId: string): Promise<AIJobResponse> {
    const { data } = await this.client.get<AIJobResponse>(
      `/media/sessions/${sessionId}/ai-jobs/${jobId}`,
      { headers: this.tokens?.headers(this.tokens.validToken(sessionId)) },
    );
    return data;
  }

  /**
   * `POST /media/sessions/:sessionId/ai-jobs/:jobId/process` (W, host required)
   *
   * Runs a pending job on `transcript`, using the project's AI Gateway
   * provider and limits. The transcript is not stored.
   */
  async process(sessionId: string, jobId: string, transcript: string): Promise<AIJobResponse> {
    const { data } = await this.client.post<AIJobResponse>(
      `/media/sessions/${sessionId}/ai-jobs/${jobId}/process`,
      { transcript },
      { headers: this.tokens?.headers(this.tokens.validToken(sessionId)) },
    );
    return data;
  }

  /**
   * `DELETE /media/sessions/:sessionId/ai-jobs/:jobId` (W, host required)
   *
   * Cancels a pending AI job. Returns 204 on success.
   */
  async cancel(sessionId: string, jobId: string): Promise<void> {
    await this.client.delete(
      `/media/sessions/${sessionId}/ai-jobs/${jobId}`,
      undefined,
      { headers: this.tokens?.headers(this.tokens.validToken(sessionId)) },
    );
  }
}
