import { HttpClient } from '../client/index.js';
import { encodeSegment } from '../utils/url.js';
import { ApiResponse } from '../types/index.js';
import { ValidationError } from '../errors/index.js';
import { toNotificationQuery } from './client.js';
import { ScheduleError, withNotificationErrors } from './errors.js';
import { ISchedulesModule } from './interfaces.js';
import { ScheduleCreateRequest, ScheduleListParams, ScheduleUpdateRequest } from './requests.js';
import { NotificationActionResult } from './responses.js';
import { NotificationPage, Schedule } from './types.js';

/**
 * SchedulesModule implements every `/v1/notifications/schedules` endpoint
 * documented in docs/notification.md ("Schedules" — Schedule API
 * Reference). Exposed at `superso.notification.schedules`.
 */
export class SchedulesModule implements ISchedulesModule {
  constructor(private readonly client: HttpClient) {}

  /** `GET /schedules` — docs/notification.md "List Schedules". */
  list(params?: ScheduleListParams): Promise<ApiResponse<NotificationPage<Schedule>>> {
    return withNotificationErrors(
      () => this.client.get<NotificationPage<Schedule>>('/notifications/schedules', { query: toNotificationQuery(params) }),
      ScheduleError
    );
  }

  /** `GET /schedules/:id` — docs/notification.md "Get Schedule". */
  get(id: string): Promise<ApiResponse<Schedule>> {
    return withNotificationErrors(
      () => this.client.get<Schedule>(`/notifications/schedules/${encodeSegment(id)}`),
      ScheduleError
    );
  }

  /**
   * `POST /schedules` — docs/notification.md "Create Schedule". Requires
   * `cron_expression` when `schedule_type` is `recurring` and `run_at` when
   * `once`, exactly as documented.
   */
  create(request: ScheduleCreateRequest): Promise<ApiResponse<Schedule>> {
    validateScheduleCreateRequest(request);
    return withNotificationErrors(
      () => this.client.post<Schedule>('/notifications/schedules', request),
      ScheduleError
    );
  }

  /** `PATCH /schedules/:id` — docs/notification.md "Update Schedule". Updatable fields: name, cron_expression, status, max_runs, variables. */
  update(id: string, request: ScheduleUpdateRequest): Promise<ApiResponse<Schedule>> {
    return withNotificationErrors(
      () => this.client.patch<Schedule>(`/notifications/schedules/${encodeSegment(id)}`, request),
      ScheduleError
    );
  }

  /** `DELETE /schedules/:id` — docs/notification.md "Delete / Cancel Schedule". */
  delete(id: string): Promise<ApiResponse<NotificationActionResult>> {
    return withNotificationErrors(
      () => this.client.delete<NotificationActionResult>(`/notifications/schedules/${encodeSegment(id)}`),
      ScheduleError
    );
  }
}

function validateScheduleCreateRequest(request: ScheduleCreateRequest): void {
  if (!request.name) {
    throw new ValidationError('"name" is required.');
  }
  if (!request.channel) {
    throw new ValidationError('"channel" is required.');
  }
  if (!request.recipient_type) {
    throw new ValidationError('"recipient_type" is required.');
  }
  if (request.recipient_type === 'user' && !request.recipient_ref) {
    throw new ValidationError('"recipient_ref" is required when "recipient_type" is "user".');
  }
  if (!request.schedule_type) {
    throw new ValidationError('"schedule_type" is required.');
  }
  if (request.schedule_type === 'recurring' && !request.cron_expression) {
    throw new ValidationError('"cron_expression" is required when "schedule_type" is "recurring".');
  }
  if (request.schedule_type === 'once' && !request.run_at) {
    throw new ValidationError('"run_at" is required when "schedule_type" is "once".');
  }
}
