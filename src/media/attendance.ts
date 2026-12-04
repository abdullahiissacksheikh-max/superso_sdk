import { HttpClient } from '../client/index.js';
import { sessionPath, toMediaQuery } from './client.js';
import { withMediaErrors } from './errors.js';
import { IAttendanceModule } from './interfaces.js';
import { MediaPageParams } from './requests.js';
import { AttendanceEventsResult, AttendanceSummaryResult } from './responses.js';

/**
 * AttendanceModule — `/media/sessions/:sessionId/attendance…` (R, U, H):
 * both reads need an end-user access token of a privileged participant.
 */
export class AttendanceModule implements IAttendanceModule {
  constructor(private readonly client: HttpClient) {}

  /** `GET /media/sessions/:sessionId/attendance` (R, U, H) — per-participant summary `{summary, total}`. */
  async summary(sessionId: string): Promise<AttendanceSummaryResult> {
    return withMediaErrors(async () => {
      const { data } = await this.client.get<AttendanceSummaryResult>(sessionPath(sessionId, '/attendance'));
      return data;
    });
  }

  /** `GET /media/sessions/:sessionId/attendance/events` (R, U, H) — paginated raw join/leave records (default limit 200). */
  async events(sessionId: string, params?: MediaPageParams): Promise<AttendanceEventsResult> {
    return withMediaErrors(async () => {
      const { data } = await this.client.get<AttendanceEventsResult>(sessionPath(sessionId, '/attendance/events'), {
        query: toMediaQuery(params),
      });
      return data;
    });
  }
}
