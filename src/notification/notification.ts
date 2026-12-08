import { HttpClient } from '../client/index.js';
import { ApiResponse } from '../types/index.js';
import { SdkModule } from '../interfaces/index.js';
import { AnalyticsModule } from './analytics.js';
import { NotificationBroadcastModule } from './broadcast.js';
import { NotificationChannelsModule } from './channels.js';
import { DevicesModule } from './devices.js';
import { NotificationEventsModule } from './events.js';
import { InboxModule } from './inbox.js';
import { PreferencesModule } from './preferences.js';
import { ProvidersModule } from './providers.js';
import { QueueModule } from './queue.js';
import {
  AnalyticsParams,
  BroadcastRequest,
  EventCreateRequest,
  EventHistoryParams,
  EventListParams,
  EventStatusUpdateRequest,
  EventTemplateMappingInput,
  EventTestRequest,
  EventUpdateRequest,
  NotificationSendRequest,
  TriggerRequest,
} from './requests.js';
import {
  BroadcastResult,
  EventHistoryResult,
  EventTemplatesResult,
  NotificationActionResult,
  NotificationSendResult,
  TriggerResult,
} from './responses.js';
import { SchedulesModule } from './schedules.js';
import { SendModule } from './send.js';
import { TemplatesModule } from './templates.js';
import { TriggerModule } from './trigger.js';
import { Analytics, EventTemplateMapping, NotificationEvent, NotificationPage } from './types.js';

/**
 * NotificationModule is the composition root for every endpoint documented
 * in docs/notification.md. Every submodule receives only the shared
 * `HttpClient` — no submodule builds its own headers, base URL, or
 * Authorization logic, and developers never write a raw
 * `/v1/notifications/...` URL themselves:
 *
 *   superso.notification.send(request)
 *   superso.notification.broadcast(request)
 *   superso.notification.trigger(request) / .triggerEvent(request)
 *   superso.notification.analytics()
 *
 *   superso.notification.createEvent() / .updateEvent() / .deleteEvent() /
 *     .listEvents() / .getEvent() / .getEventHistory() / .mapTemplates() /
 *     .updateStatus() / .getEventTemplates() / .testEvent() — flat, Event-suffixed methods (same pattern as
 *     `trigger()` above) rather than an `.events` submodule property.
 *
 *   superso.notification.templates.list() / .create() / .get() / .update() / .delete() / .preview()
 *   superso.notification.inbox.list() / .read() / .archive() / .star() / .delete() / ...
 *   superso.notification.preferences.get() / .update() / .categories() / .languages() / .preview()
 *   superso.notification.devices.register() / .unregister()
 *   superso.notification.schedules.list() / .create() / .update() / .delete()
 *   superso.notification.queue.list() / .retry() / .cancel()
 *   superso.notification.channels.list() / .get()
 *   superso.notification.providers.list() / .status()
 *
 * Authentication is always automatic — every call is routed through the
 * shared `HttpClient`, which attaches `x-api-key` from `SupersoConfig`.
 * Application code never touches headers, `Authorization`, or `Bearer`.
 */
export class NotificationModule implements SdkModule {
  private readonly sendModule: SendModule;
  private readonly broadcastModule: NotificationBroadcastModule;
  private readonly triggerModule: TriggerModule;
  private readonly analyticsModule: AnalyticsModule;
  private readonly eventsModule: NotificationEventsModule;

  readonly templates: TemplatesModule;
  readonly inbox: InboxModule;
  readonly schedules: SchedulesModule;
  readonly queue: QueueModule;
  readonly devices: DevicesModule;
  readonly preferences: PreferencesModule;
  readonly providers: ProvidersModule;
  readonly channels: NotificationChannelsModule;

  constructor(readonly client: HttpClient) {
    this.sendModule = new SendModule(client);
    this.broadcastModule = new NotificationBroadcastModule(client);
    this.triggerModule = new TriggerModule(client);
    this.analyticsModule = new AnalyticsModule(client);
    this.eventsModule = new NotificationEventsModule(client);

    this.templates = new TemplatesModule(client);
    this.inbox = new InboxModule(client);
    this.schedules = new SchedulesModule(client);
    this.queue = new QueueModule(client);
    this.devices = new DevicesModule(client);
    this.preferences = new PreferencesModule(client);
    this.providers = new ProvidersModule(client);
    this.channels = new NotificationChannelsModule(client);
  }

  /** `POST /notifications/send` — docs/notification.md "Send a Notification". */
  send(request: NotificationSendRequest): Promise<ApiResponse<NotificationSendResult>> {
    return this.sendModule.send(request);
  }

  /** `POST /notifications/broadcast` — docs/notification.md "Broadcast". */
  broadcast(request: BroadcastRequest): Promise<ApiResponse<BroadcastResult>> {
    return this.broadcastModule.broadcast(request);
  }

  /** `POST /notifications/trigger` — docs/notification.md "Trigger Event". */
  trigger(request: TriggerRequest): Promise<ApiResponse<TriggerResult>> {
    return this.triggerModule.trigger(request);
  }

  /** Alias of `trigger()` — same endpoint, same behavior. Named to match the other Event-suffixed methods below. */
  triggerEvent(request: TriggerRequest): Promise<ApiResponse<TriggerResult>> {
    return this.trigger(request);
  }

  /** `GET /notifications/events` — docs/notification.md "List Events". */
  listEvents(params?: EventListParams): Promise<ApiResponse<NotificationPage<NotificationEvent>>> {
    return this.eventsModule.list(params);
  }

  /** `GET /notifications/events/:id` — docs/notification.md "Get Event". */
  getEvent(id: string): Promise<ApiResponse<NotificationEvent>> {
    return this.eventsModule.get(id);
  }

  /**
   * `POST /notifications/events` — docs/notification.md "Create Event".
   * `templates` is optional: omit it (or send `[]`) to create the event
   * without any channel mapped yet, and map channels later with
   * `mapTemplates()` — the backend stores this as a valid event either way.
   * It just can't be triggered until at least one channel is mapped.
   */
  createEvent(request: EventCreateRequest): Promise<ApiResponse<NotificationEvent>> {
    return this.eventsModule.create(request);
  }

  /** `PATCH` (or `PUT`) `/notifications/events/:id` — docs/notification.md "Update Event". */
  updateEvent(id: string, request: EventUpdateRequest): Promise<ApiResponse<NotificationEvent>> {
    return this.eventsModule.update(id, request);
  }

  /** `DELETE /notifications/events/:id` — docs/notification.md "Delete Event". */
  deleteEvent(id: string): Promise<ApiResponse<NotificationActionResult>> {
    return this.eventsModule.delete(id);
  }

  /**
   * `PATCH` (or `PUT`) `/notifications/events/:id/templates` —
   * docs/notification.md "Update Event Templates". Fully replaces the
   * mapping set (set semantics, not a partial merge).
   */
  mapTemplates(id: string, templates: EventTemplateMappingInput[]): Promise<ApiResponse<EventTemplateMapping[]>> {
    return this.eventsModule.mapTemplates(id, templates);
  }

  /**
   * `PATCH /notifications/events/:id/status` — docs/notification.md "Update
   * Event Status". Activates/deactivates only — leaves every other field
   * untouched.
   */
  updateStatus(id: string, request: EventStatusUpdateRequest): Promise<ApiResponse<NotificationEvent>> {
    return this.eventsModule.updateStatus(id, request);
  }

  /**
   * `GET /notifications/events/:id/history` — docs/notification.md "Event
   * History". New in v0.3.1.
   */
  getEventHistory(id: string, params?: EventHistoryParams): Promise<ApiResponse<EventHistoryResult>> {
    return this.eventsModule.getHistory(id, params);
  }

  /**
   * `GET /notifications/events/:id/templates` — the event's current
   * channel → template mappings (`{items, total}`). Added in 0.7.0.
   */
  getEventTemplates(id: string): Promise<ApiResponse<EventTemplatesResult>> {
    return this.eventsModule.templates(id);
  }

  /**
   * `POST /notifications/events/:id/test` — test-fires an event for one
   * recipient. Server-side (`notifications.send` policy or trusted server
   * key). Pass `dry_run: true` to avoid real delivery. Added in 0.7.0.
   */
  testEvent(id: string, request: EventTestRequest): Promise<ApiResponse<TriggerResult>> {
    return this.eventsModule.test(id, request);
  }

  /** `GET /notifications/analytics` — docs/notification.md "Analytics". */
  analytics(params?: AnalyticsParams): Promise<ApiResponse<Analytics>> {
    return this.analyticsModule.get(params);
  }
}
