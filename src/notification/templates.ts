import { HttpClient } from '../client/index.js';
import { encodeSegment } from '../utils/url.js';
import { ApiResponse } from '../types/index.js';
import { toNotificationQuery } from './client.js';
import { TemplateError, withNotificationErrors } from './errors.js';
import { ITemplatesModule } from './interfaces.js';
import { TemplateCreateRequest, TemplateListParams, TemplateUpdateRequest } from './requests.js';
import { NotificationActionResult, NotificationSendResult } from './responses.js';
import { NotificationPage, Template } from './types.js';
import { validateTemplateCreateRequest, validateTemplateUpdateRequest } from './validators.js';

/**
 * TemplatesModule implements every `/v1/notifications/templates` endpoint
 * documented in docs/notification.md ("Templates — API"). Exposed at
 * `superso.notification.templates`.
 *
 * `preview()` has no dedicated endpoint in docs/notification.md — the
 * "Template Preview (Test Send)" section documents it as literally calling
 * `POST /v1/notifications/send` with a `template_id` and a test
 * `recipient_id`. Rather than fabricate a `/templates/:id/preview` route
 * that does not exist, `preview()` is implemented exactly as the doc
 * describes: a thin wrapper around the Send endpoint.
 */
export class TemplatesModule implements ITemplatesModule {
  constructor(private readonly client: HttpClient) {}

  /** `GET /templates` — docs/notification.md "List Templates". */
  list(params?: TemplateListParams): Promise<ApiResponse<NotificationPage<Template>>> {
    return withNotificationErrors(
      () => this.client.get<NotificationPage<Template>>('/notifications/templates', { query: toNotificationQuery(params) }),
      TemplateError
    );
  }

  /** `GET /templates/:id` — docs/notification.md "Get Template". */
  get(id: string): Promise<ApiResponse<Template>> {
    return withNotificationErrors(
      () => this.client.get<Template>(`/notifications/templates/${encodeSegment(id)}`),
      TemplateError
    );
  }

  /** `POST /templates` — docs/notification.md "Create Template". Validated against Template Validation Rules before sending. */
  create(request: TemplateCreateRequest): Promise<ApiResponse<Template>> {
    validateTemplateCreateRequest(request);
    return withNotificationErrors(
      () => this.client.post<Template>('/notifications/templates', request),
      TemplateError
    );
  }

  /** `PUT /templates/:id` — docs/notification.md "Update Template". All fields optional; only provided fields are updated. */
  update(id: string, request: TemplateUpdateRequest): Promise<ApiResponse<Template>> {
    validateTemplateUpdateRequest(request);
    return withNotificationErrors(
      () => this.client.put<Template>(`/notifications/templates/${encodeSegment(id)}`, request),
      TemplateError
    );
  }

  /** `DELETE /templates/:id` — docs/notification.md "Delete Template". */
  delete(id: string): Promise<ApiResponse<NotificationActionResult>> {
    return withNotificationErrors(
      () => this.client.delete<NotificationActionResult>(`/notifications/templates/${encodeSegment(id)}`),
      TemplateError
    );
  }

  /**
   * Renders and delivers a test send of a template — docs/notification.md
   * "Template Preview (Test Send)": "Test a template ... by sending it to
   * yourself" via `POST /send` with `template_id` + a test `recipient_id`.
   * There is no dry-run/preview-only variant documented for templates
   * specifically (that exists only for `trigger()` via `dry_run`). The
   * template's own `channel` is looked up first (`GET /templates/:id`) so
   * the test send goes out on the channel the template was authored for,
   * rather than guessing one.
   */
  async preview(
    templateId: string,
    recipientId: string,
    context?: Record<string, unknown>
  ): Promise<ApiResponse<NotificationSendResult>> {
    return withNotificationErrors(async () => {
      const template = await this.client.get<Template>(`/notifications/templates/${encodeSegment(templateId)}`);
      return this.client.post<NotificationSendResult>('/notifications/send', {
        channel: template.data.channel,
        recipient_id: recipientId,
        template_id: templateId,
        context,
      });
    }, TemplateError);
  }
}
