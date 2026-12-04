import { HttpClient } from '../client/index.js';
import { withMediaErrors } from './errors.js';
import { IUsageModule } from './interfaces.js';
import { DailyUsageResult } from './responses.js';

/** UsageModule — `GET /media/usage?days=N` (R). */
export class UsageModule implements IUsageModule {
  constructor(private readonly client: HttpClient) {}

  /** `GET /media/usage` (R) — `{usage, days}`; the server defaults to 30 days when `days` is omitted. */
  async get(days?: number): Promise<DailyUsageResult> {
    return withMediaErrors(async () => {
      const { data } = await this.client.get<DailyUsageResult>('/media/usage', {
        query: days !== undefined ? { days } : undefined,
      });
      return data;
    });
  }
}
