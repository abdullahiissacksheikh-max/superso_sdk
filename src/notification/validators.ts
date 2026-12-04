/**
 * Client-side request validation for the Notification module. These checks
 * mirror documented constraints exactly — docs/notification.md "Template
 * Validation Rules" (slug format/length, name length, required-when-email
 * subject, body length) and the required-field tables for Send/Broadcast/
 * Trigger — so obviously-invalid requests fail fast with a clear
 * `ValidationError` instead of a round-trip to the server. No rule is
 * invented beyond what the doc specifies.
 */

import { ValidationError } from '../errors/index.js';
import { BroadcastRequest, NotificationSendRequest, TemplateCreateRequest, TemplateUpdateRequest, TriggerRequest } from './requests.js';

const CHANNELS = ['inapp', 'push', 'email', 'sms'] as const;

/** `[a-z0-9][a-z0-9-]*`, max 128 chars (docs/notification.md "Template Validation Rules" — slug). */
const SLUG_PATTERN = /^[a-z0-9][a-z0-9-]*$/;
const SLUG_MAX_LENGTH = 128;
const NAME_MAX_LENGTH = 255;
const SUBJECT_MAX_LENGTH = 998; // RFC 5322, per docs/notification.md "Channel Constraints" — Email
const BODY_MAX_LENGTH = 65535;

function assertChannel(channel: string | undefined, field = 'channel'): void {
  if (!channel) {
    throw new ValidationError(`"${field}" is required.`);
  }
  if (!(CHANNELS as readonly string[]).includes(channel)) {
    throw new ValidationError(`"${field}" must be one of: ${CHANNELS.join(', ')}. Received "${channel}".`);
  }
}

/** Validates a `POST /send` request body before it is sent (docs/notification.md "Send a Notification"). */
export function validateSendRequest(request: NotificationSendRequest): void {
  assertChannel(request.channel);
  if (!request.recipient_id) {
    throw new ValidationError('"recipient_id" is required.');
  }
}

/** Validates a `POST /broadcast` request body before it is sent (docs/notification.md "Broadcast" — Request). */
export function validateBroadcastRequest(request: BroadcastRequest): void {
  assertChannel(request.channel);
  if (request.target_mode === 'selected_users' && (!request.recipient_ids || request.recipient_ids.length === 0)) {
    throw new ValidationError('"recipient_ids" is required when "target_mode" is "selected_users".');
  }
}

/** Validates a `POST /trigger` request body before it is sent (docs/notification.md "Trigger Event"). */
export function validateTriggerRequest(request: TriggerRequest): void {
  if (!request.event_key) {
    throw new ValidationError('"event_key" is required.');
  }
  if (!request.recipient_id) {
    throw new ValidationError('"recipient_id" is required.');
  }
}

/**
 * Validates a `POST /templates` request body against docs/notification.md
 * "Template Validation Rules": slug required/max128/kebab-case,
 * name required/max255, channel required/one-of-4, subject
 * required-when-email/max998, body required/max65535.
 */
export function validateTemplateCreateRequest(request: TemplateCreateRequest): void {
  if (!request.name) {
    throw new ValidationError('"name" is required.');
  }
  if (request.name.length > NAME_MAX_LENGTH) {
    throw new ValidationError(`"name" must be at most ${NAME_MAX_LENGTH} characters.`);
  }
  if (!request.slug) {
    throw new ValidationError('"slug" is required.');
  }
  validateTemplateSlug(request.slug);
  assertChannel(request.channel);
  if (request.channel === 'email' && !request.subject) {
    throw new ValidationError('"subject" is required when "channel" is "email".');
  }
  if (request.subject && request.subject.length > SUBJECT_MAX_LENGTH) {
    throw new ValidationError(`"subject" must be at most ${SUBJECT_MAX_LENGTH} characters.`);
  }
  if (!request.body) {
    throw new ValidationError('"body" is required.');
  }
  if (request.body.length > BODY_MAX_LENGTH) {
    throw new ValidationError(`"body" must be at most ${BODY_MAX_LENGTH} characters.`);
  }
}

/** Validates a `PUT /templates/:id` request body — every field is optional, but any field supplied must satisfy the same rules. */
export function validateTemplateUpdateRequest(request: TemplateUpdateRequest): void {
  if (request.name !== undefined && request.name.length > NAME_MAX_LENGTH) {
    throw new ValidationError(`"name" must be at most ${NAME_MAX_LENGTH} characters.`);
  }
  if (request.slug !== undefined) {
    validateTemplateSlug(request.slug);
  }
  if (request.channel !== undefined) {
    assertChannel(request.channel);
  }
  if (request.channel === 'email' && request.subject === '') {
    throw new ValidationError('"subject" is required when "channel" is "email".');
  }
  if (request.subject !== undefined && request.subject.length > SUBJECT_MAX_LENGTH) {
    throw new ValidationError(`"subject" must be at most ${SUBJECT_MAX_LENGTH} characters.`);
  }
  if (request.body !== undefined && request.body.length > BODY_MAX_LENGTH) {
    throw new ValidationError(`"body" must be at most ${BODY_MAX_LENGTH} characters.`);
  }
}

/** Validates a template `slug` against docs/notification.md "Template Validation Rules". */
export function validateTemplateSlug(slug: string): void {
  if (slug.length > SLUG_MAX_LENGTH) {
    throw new ValidationError(`"slug" must be at most ${SLUG_MAX_LENGTH} characters.`);
  }
  if (!SLUG_PATTERN.test(slug)) {
    throw new ValidationError('"slug" must be lowercase, start with a letter or digit, and contain only letters, digits, and hyphens.');
  }
}
