/**
 * Per-submodule contracts for the Notification module. Each submodule class
 * implements the corresponding interface below, so the composition root
 * (`notification.ts`) and consumers can depend on a narrow contract rather
 * than a concrete class — matching the pattern used by the Realtime module
 * (see realtime/interfaces.ts).
 */

import { ApiResponse } from '../types/index.js';
import {
  AnalyticsParams,
  BroadcastRequest,
  DeviceListParams,
  DeviceRegisterRequest,
  DeviceUpdateRequest,
  EventCreateRequest,
  EventHistoryParams,
  EventListParams,
  EventStatusUpdateRequest,
  EventTemplateMappingInput,
  EventUpdateRequest,
  InboxCategoriesParams,
  InboxCountParams,
  InboxHistoryParams,
  InboxListParams,
  InboxSearchParams,
  NotificationSendRequest,
  PreferenceGetParams,
  PreferenceListParams,
  PreferenceResetRequest,
  PreferenceUpdateRequest,
  QueueListParams,
  ScheduleCreateRequest,
  ScheduleListParams,
  ScheduleUpdateRequest,
  TemplateCreateRequest,
  TemplateListParams,
  TemplateUpdateRequest,
  TriggerRequest,
} from './requests.js';
import {
  BroadcastResult,
  EventHistoryResult,
  InboxActionResult,
  InboxCountResult,
  NotificationActionResult,
  NotificationSendResult,
  PreferenceResetResult,
  TriggerResult,
} from './responses.js';
import {
  Analytics,
  Device,
  EventTemplateMapping,
  InboxItem,
  InboxList,
  NotificationEvent,
  NotificationLog,
  NotificationPage,
  NotificationPreference,
  ProviderConfigMap,
  ProviderStatusMap,
  QueueItem,
  QueueStatistics,
  QueueWorkerStatus,
  Schedule,
  Template,
  TimezoneOption,
  DeliveryFrequencyOption,
} from './types.js';

export interface ISendModule {
  send(request: NotificationSendRequest): Promise<ApiResponse<NotificationSendResult>>;
}

/**
 * Named `INotificationBroadcastModule` (not the bare `IBroadcastModule`)
 * because the Realtime module already exports an `IBroadcastModule` — see
 * realtime/interfaces.ts — and both are re-exported from the SDK root via
 * `export *`, so a bare name would collide.
 */
export interface INotificationBroadcastModule {
  broadcast(request: BroadcastRequest): Promise<ApiResponse<BroadcastResult>>;
}

export interface ITriggerModule {
  trigger(request: TriggerRequest): Promise<ApiResponse<TriggerResult>>;
}

export interface IInboxModule {
  list(params?: InboxListParams): Promise<ApiResponse<InboxList>>;
  listAll(params?: Omit<InboxListParams, 'user_id'>): Promise<ApiResponse<InboxList>>;
  get(id: string): Promise<ApiResponse<InboxItem>>;
  read(id: string): Promise<ApiResponse<InboxActionResult>>;
  unread(id: string): Promise<ApiResponse<InboxActionResult>>;
  readAll(userId: string): Promise<ApiResponse<InboxActionResult>>;
  archive(id: string): Promise<ApiResponse<InboxActionResult>>;
  restore(id: string): Promise<ApiResponse<InboxActionResult>>;
  archiveAll(userId: string): Promise<ApiResponse<InboxActionResult>>;
  star(id: string): Promise<ApiResponse<InboxActionResult>>;
  unstar(id: string): Promise<ApiResponse<InboxActionResult>>;
  click(id: string): Promise<ApiResponse<InboxActionResult>>;
  count(params?: InboxCountParams): Promise<ApiResponse<InboxCountResult>>;
  categories(params?: InboxCategoriesParams): Promise<ApiResponse<string[]>>;
  history(params?: InboxHistoryParams): Promise<ApiResponse<InboxList>>;
  search(params: InboxSearchParams): Promise<ApiResponse<InboxList>>;
  delete(id: string): Promise<ApiResponse<InboxActionResult>>;
  deletePermanent(id: string): Promise<ApiResponse<InboxActionResult>>;
  deleteAll(userId: string): Promise<ApiResponse<InboxActionResult>>;
}

export interface ITemplatesModule {
  list(params?: TemplateListParams): Promise<ApiResponse<NotificationPage<Template>>>;
  get(id: string): Promise<ApiResponse<Template>>;
  create(request: TemplateCreateRequest): Promise<ApiResponse<Template>>;
  update(id: string, request: TemplateUpdateRequest): Promise<ApiResponse<Template>>;
  delete(id: string): Promise<ApiResponse<NotificationActionResult>>;
  preview(
    templateId: string,
    recipientId: string,
    context?: Record<string, unknown>
  ): Promise<ApiResponse<NotificationSendResult>>;
}

export interface ISchedulesModule {
  list(params?: ScheduleListParams): Promise<ApiResponse<NotificationPage<Schedule>>>;
  get(id: string): Promise<ApiResponse<Schedule>>;
  create(request: ScheduleCreateRequest): Promise<ApiResponse<Schedule>>;
  update(id: string, request: ScheduleUpdateRequest): Promise<ApiResponse<Schedule>>;
  delete(id: string): Promise<ApiResponse<NotificationActionResult>>;
}

export interface INotificationEventsModule {
  list(params?: EventListParams): Promise<ApiResponse<NotificationPage<NotificationEvent>>>;
  get(id: string): Promise<ApiResponse<NotificationEvent>>;
  create(request: EventCreateRequest): Promise<ApiResponse<NotificationEvent>>;
  update(id: string, request: EventUpdateRequest): Promise<ApiResponse<NotificationEvent>>;
  delete(id: string): Promise<ApiResponse<NotificationActionResult>>;
  mapTemplates(id: string, templates: EventTemplateMappingInput[]): Promise<ApiResponse<EventTemplateMapping[]>>;
  updateStatus(id: string, request: EventStatusUpdateRequest): Promise<ApiResponse<NotificationEvent>>;
  getHistory(id: string, params?: EventHistoryParams): Promise<ApiResponse<EventHistoryResult>>;
}

export interface IQueueModule {
  list(params?: QueueListParams): Promise<ApiResponse<NotificationPage<QueueItem>>>;
  get(id: string): Promise<ApiResponse<QueueItem>>;
  statistics(): Promise<ApiResponse<QueueStatistics>>;
  worker(): Promise<ApiResponse<QueueWorkerStatus>>;
  history(params?: QueueListParams): Promise<ApiResponse<NotificationPage<QueueItem>>>;
  cancel(id: string): Promise<ApiResponse<NotificationActionResult>>;
}

export interface IDevicesModule {
  register(request: DeviceRegisterRequest): Promise<ApiResponse<Device>>;
  list(params?: DeviceListParams): Promise<ApiResponse<NotificationPage<Device>>>;
  update(deviceId: string, request: DeviceUpdateRequest): Promise<ApiResponse<Device>>;
  unregister(deviceId: string): Promise<ApiResponse<NotificationActionResult>>;
}

export interface IPreferencesModule {
  listAll(params?: PreferenceListParams): Promise<ApiResponse<NotificationPage<NotificationPreference>>>;
  list(params?: PreferenceListParams): Promise<ApiResponse<NotificationPage<NotificationPreference>>>;
  get(params: PreferenceGetParams): Promise<ApiResponse<NotificationPreference>>;
  update(request: PreferenceUpdateRequest): Promise<ApiResponse<NotificationPreference>>;
  reset(request: PreferenceResetRequest): Promise<ApiResponse<PreferenceResetResult>>;
  defaults(): Promise<ApiResponse<NotificationPreference>>;
  timezones(): Promise<ApiResponse<TimezoneOption[]>>;
  frequencies(): Promise<ApiResponse<DeliveryFrequencyOption[]>>;
}

export interface IProvidersModule {
  list(): Promise<ApiResponse<ProviderConfigMap>>;
  status(): Promise<ApiResponse<ProviderStatusMap>>;
}

export interface ILogsModule {
  list(params?: QueueListParams): Promise<ApiResponse<NotificationPage<NotificationLog>>>;
}

export interface IAnalyticsModule {
  get(params?: AnalyticsParams): Promise<ApiResponse<Analytics>>;
}
