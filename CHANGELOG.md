# Changelog

## 0.8.0 (unpublished release candidate)

> **Availability on superso.live for 0.8.0:** Auth, Database and Realtime were exercised against `https://api.superso.live` with a pre-release candidate; final acceptance on this release candidate is recorded in the release manifest. Notifications, Payments and AI keep their 0.7.0 behaviour. The 0.8.0 Storage additions need a storage provider configured for the project. The management entrypoint is for trusted developer tooling only, never for applications, and its end-to-end use against superso.live is not yet verified. **Functions are NOT available on superso.live**: the methods are included, but calls fail until a later platform release. **Media is NOT available on superso.live** (calls, SFU rooms, recording, RTMP/SIP ingest, live HLS, Media AI jobs, encrypted media): it is a separate future milestone. Some Media control routes respond with authentication, but transport, recording and processing do not work. Do not build production features on Functions or Media yet. This notice describes superso.live only; it makes no claim that Functions or Media work on self-hosted deployments.

### Core changes

#### Storage (needs a storage provider configured for the project)

- Add storage.uploads.putPart, complete and abort. Resume via status using the server-selected chunk size. Optional path, tags and metadata accompany creation. Requires the matching resumable Storage API.
- Add `storage.files.createToken` (`POST /v1/storage/files/:fileId/tokens`): a time-limited download link for a private file, with optional download limit and IP allow-list. Needs the `storage.manage` policy, which trusted server keys pass by default. Additive; needs a Core that serves `GET /v1/storage/files/download`.
- `StorageActionResult` now describes the actual response, `deleted: true`.
  `StorageFile.cdn_url` is optional because the API omits it when the storage
  provider has no public URL.

### Trusted developer tooling (new, not for applications)

- Add the `supersosdk/management` entrypoint (`SupersoManagement`) for trusted Node developer tooling: `database.collections`, `database.rules`, `database.indexes`, `policies`, `security.enforcement`, `security.wouldDeny`, `configuration`, `operations`, `audit` and `authorization`. It is not re-exported by the runtime root and refuses browser use. It needs authorized, short-lived, project-bound management credentials from a caller-supplied provider; application keys, user tokens and trusted runtime keys are not management authorization. End-to-end use against superso.live is not yet verified for this release.
- `package.json` now declares `exports`. The root, `./management` and the existing `dist/...` deep paths remain resolvable.

### Included but NOT available on superso.live

Do not use these in production applications against superso.live.

#### Functions

- Add the five application runtime methods `functions.invoke`, `invokeAsync`, `getExecution`, `getResult` and `cancelExecution`, using the existing shared transport. No management, secret or worker API is exported.
- Preserve accepted versus completed outcomes and successful null output versus terminal execution failures. Require caller-supplied UUID idempotency keys for mutations; do not retry these POST requests automatically.
- Validate UUID paths and bounded, finite JSON input. Client cancellation is separate from explicit server execution cancellation.
- Not available on superso.live: calls fail until a later platform release. Development and Staging acceptance are in progress, and this release makes no Functions availability claim.

#### Media

- Added optional membership proofs to announced keys and a verifyMediaMembership helper. Use a separately pinned Ed25519 issuer and refresh listings before the 30-second proof expires.

- Use sessions.thumbnailUrl for the private poster of a completed video recording.
  Individual exports require a trusted server, capture_id and participant_id.
  Missing consent returns HTTP 404. Only HLS leases are available.
- TypeScript compatibility change. CreateJobRequest excludes standalone thumbnail
  and caption inputs. IssueViewerLeaseRequest excludes DASH and low-latency HLS.
  Update callers before upgrading. Existing response types retain historical values.

- Use pauseRecording and resumeRecording for session-wide capture controls.
  Supply breakoutRoomId only when controlling an explicit breakout.
  A camera grant uses video or camera. Screen sharing requires screen.
  A live HLS broadcast requires separate live_audio and live_camera grants.
  For the local SIP gateway, grant sip_audio separately. Leg metadata
  reports connected_ms after termination when available.
- Recording controls, AI, RTMP, SIP, consent and lease requests reuse
  the participant proof for the selected session. Speech transcription
  is unavailable. Request summary, moderation or sentiment for text.
  Obtain an HLS lease without a job for livePlaybackUrl. Use playbackUrl
  for completed jobs. Treat the returned URL as a bearer credential.
- AI jobs expose result, metadata, start and failure details. Payload IDs
  use ai_job_id, sip_leg_id and rtmp_source_id. Deduplicate worker events
  with event_id when supplied, then refresh job state using scoped REST.
- MediaFrameCipher protects encoded frames with AES-256-GCM. Provision
  distinct authenticated keys per track, direction and epoch. Refuse calls
  if encoded transforms cannot be attached. The adapter does not perform
  device authentication or establish trust in server-announced keys.

- recordingStatus includes paused and partial. Existing code referencing
  job_id, leg_id or source_id for AI, SIP or RTMP events must migrate to
  the wire IDs above. For encoded insertable streams use attach on the
  sender and receiver before negotiation and observe both lifetimes.
- Media: reading AI jobs and results needs a session host or trusted server key; job `source_ref` is hidden from other readers.
- Media: add server-side recording (`startRecording`, `stopRecording`, `recordingStatus`, events `recording.started`/`recording.stopped`). Needs a Core with FFmpeg and readable recording storage.
- Media: add AI job processing (`ai.process` / `processAIJob`) and `playbackUrl(leaseToken)` for recordings. A recording lease now sends the stored participant token.
- **Behaviour change in Core:** creating or cancelling processing jobs needs a session host or a trusted server key; listing SIP legs needs a host or trusted server key; a participant may record only their own consent.

All notable changes to `supersosdk` are documented in this file.

## 0.7.0

Additive minor release: eight notification methods for backend SDK routes that had no JS method. No breaking SDK API changes. The new routes exist on current backends; the backend behaviour notes below apply regardless of SDK version.

### Added

- `notification.queue.retry(id)` → `POST /v1/notifications/queue/:id/retry`. Server-side: needs the project's `notifications.send` policy (for the signed-in user) or a trusted server key.
- `notification.preferences.categories(userId?)` → `GET /v1/notifications/preferences/categories` (`PreferenceCategory[]`: `key`, `name`, `enabled`). `user_id` is sent only when given; with a signed-in user the backend takes it from the token.
- `notification.preferences.languages()` → `GET /v1/notifications/preferences/languages` (`LanguageOption[]`).
- `notification.preferences.preview(request?)` → `POST /v1/notifications/preferences/preview` (`PreferencePreviewRequest` → `PreferencePreviewResult`: `will_receive`, `blocked_by`, `channels`, `notes`). `user_id` is optional as above and omitted when not given.
- `notification.getEventTemplates(id)` → `GET /v1/notifications/events/:id/templates` (`EventTemplatesResult`: `{ items, total }`).
- `notification.testEvent(id, request)` → `POST /v1/notifications/events/:id/test` (`EventTestRequest`, `recipient_id` required; returns `TriggerResult`). Server-side (`notifications.send` policy or trusted server key). The backend does not default `dry_run` — pass `dry_run: true` to avoid real delivery.
- `notification.channels.list()` / `.get(channel)` → `GET /v1/notifications/channels[/:channel]` (`ChannelDetail`: `channel`, `name`, `description`, `enabled`). New `NotificationChannelsModule` / `INotificationChannelsModule` (named to avoid the Realtime `ChannelsModule`).
- Path segments are encoded and required arguments (`id`, `channel`, `recipient_id`) are validated before any request (`ValidationError`).
- Not added on purpose: the backend compatibility aliases `PUT /events/:id`, `PUT /events/:id/templates`, `GET /inbox/users/:userId` and `GET /preferences/users/:userId`. They duplicate routes the SDK already calls (`PATCH /events/:id`, `PATCH /events/:id/templates`, `GET /inbox?user_id=`, `GET /preferences?user_id=`).

### Changed (source-compatible)

- `user_id` is now optional for user-scoped preferences and devices and sent only when given: `preferences.get(params?)`, `preferences.update(request?)`, `preferences.reset(request?)`, `devices.register(request)` (`device_token` and `platform` are still required) and `devices.list()`. `PreferenceGetParams`, `PreferenceUpdateRequest`, `PreferenceResetRequest` and `DeviceRegisterRequest` mark `user_id` optional. With a signed-in user, omit it.
- `devices.update()` / `devices.unregister()` reject an empty `deviceId` with `ValidationError` before any request (previously an asynchronous `ProviderError`).
- Docs: `preferences.list()` / `listAll()` are project-wide listings for a trusted server key; with a user token use `preferences.get()`.
- Errors (unchanged mapping, now tested): 403 `TRUSTED_KEY_REQUIRED` → `TrustedKeyRequiredError` and 401 `MISSING_ACCESS_TOKEN` → `UserTokenRequiredError` pass through unchanged; 403 `FORBIDDEN_USER` and 415 `UNSUPPORTED_MEDIA_TYPE` stay in the module error class (`ProviderError` for preferences/devices) with `status` and `backendCode` set.

### Security notes (backend behaviour)
- **Notification preferences and devices** are user-scoped like the inbox. With a signed-in user the user id comes from the access token; a different `user_id` → 403 `FORBIDDEN_USER`, and another user's device → 404. Without a token a trusted server key may name any user. `GET /preferences/all` (project-wide) needs a trusted server key (403 `TRUSTED_KEY_REQUIRED`). Request bodies must be JSON objects (otherwise 415 `UNSUPPORTED_MEDIA_TYPE`; the SDK always sends JSON).
- **Applies even in report-only projects:** `FORBIDDEN_USER`, `TRUSTED_KEY_REQUIRED` for a signed-in (non-trusted) caller of `preferences/all`, and the 415. Only key-only calls without a user token depend on the enforcement mode: report-only projects continue (logged, `X-Superso-Policy: would-deny notifications.user_data`); enforced projects answer 401 `MISSING_ACCESS_TOKEN` (or 403 `TRUSTED_KEY_REQUIRED` for project-wide lists).
- **Payments:** reading a user's payment (`transaction`, `status`, Stripe `paymentIntents.get`, `customers.get`) requires that user's access token or a trusted / `payments:server` key. A public key without a user token now gets 404 for a user's payment (the 0.5.4 key-only transition reads are removed).

## 0.6.0

Minor release with breaking changes for misconfigured apps and removed no-op methods (ARCH-10, with backend ARCH-08). Requires a backend with ARCH-08 deployed for `auth.users.create()`, the typed policy errors and token-bound inbox behaviour.

### Breaking changes and migration

- **Strict base URL:** a `baseUrl` without an API version segment (e.g. `https://api.superso.live`) now throws `ConfigurationError` at construction (`baseUrl must include the API version, e.g. https://api.superso.live/v1`). The 0.5.3 warning and the payment-only `/v1` compatibility for unversioned bases are removed. *Migration:* use one client with `https://api.superso.live/v1` (or `http://localhost:8080/v1`); delete any second, payment-only client. A reverse proxy that adds the version itself can set `allowUnversionedBaseUrl: true`; its base is then used exactly as given (no `/v1` is added anywhere).
- **Removed dashboard-only methods:** `notification.queue.get()`, `.statistics()`, `.worker()`, `.history()`, `notification.logs()` and the `LogsModule` / `ILogsModule` exports. They never had an SDK route and rejected with `UnsupportedOperationError` since 0.5.3. *Migration:* delete the calls; use the dashboard. `queue.list()` and `queue.cancel()` remain.
- **Notification error types:** a `PolicyDeniedError`, `TrustedKeyRequiredError`, `UserTokenRequiredError` or 503 `POLICY_UNAVAILABLE` from a notification, storage, AI or payment call is no longer re-wrapped in the module's own error class (e.g. `InboxError`, `AIProviderError`, `PaymentGatewayError`). *Migration:* catch `PermissionError` / `AuthenticationError` / `ServerError` (or the new classes) or check `err.backendCode`; other errors keep their module classes.

- **Error names:** the new typed errors report `err.name` as `PolicyDeniedError`, `TrustedKeyRequiredError` or `UserTokenRequiredError` (was `PermissionError` / `AuthenticationError` for the same responses). `instanceof PermissionError` / `AuthenticationError` still match. *Migration:* code that compares `err.name` should use `instanceof` or `err.backendCode`.
- **Backend behaviour (since backend 20b7625), independent of the SDK version:** SDK collection rename/delete need the project's `database.manage` policy or a trusted server key. Once a project is enforced (new projects are; existing projects start report-only, per service), key-only notification send, storage writes/management and AI chat are denied; `storage.write` and `ai.chat` default to "signed-in user". The notification inbox user is taken from the access token.

### Added

- `auth.users.create({ email?, phone?, fullName?, password?, metadata? })` → `POST /v1/users`. At least one of `email`/`phone` (checked before any request). Allowed for a signed-in app admin whom the project's `users.create` policy allows, or a trusted server key on your server — never a public key in a client app.
- `auth.devices.list()`, `.trust(id)`, `.untrust(id)` → `/v1/auth/devices*` for the signed-in user (type `AuthDevice`).
- Typed authorization errors mapped centrally by the shared HTTP client, so every module throws them: `PolicyDeniedError` (403 `POLICY_DENIED`, `err.policy` from `error.details.policy`), `TrustedKeyRequiredError` (403 `TRUSTED_KEY_REQUIRED`), `UserTokenRequiredError` (401 `MISSING_ACCESS_TOKEN`). They extend `PermissionError` / `AuthenticationError`, keep `status`, `code` and `backendCode`, so existing `instanceof` checks keep working. `isAuthorizationPolicyError()` returns `true` exactly for those three classes and any error whose `backendCode` is `POLICY_UNAVAILABLE` (503).
- `AuthorizationErrorCodes`: `POLICY_DENIED`, `TRUSTED_KEY_REQUIRED`, `MISSING_ACCESS_TOKEN`, `POLICY_UNAVAILABLE`, `ROLE_SOURCE_NOT_PROTECTED`, `ROLE_SOURCE_IN_USE`, `FORBIDDEN_USER`, `USER_ID_REQUIRED`.

### Changed

- **Notification inbox:** with a signed-in user the backend takes the inbox user from the token. `inbox.readAll()`, `archiveAll()` and `deleteAll()` take an optional `userId` (sent only when given; `InboxUserScopedRequest.user_id` is optional); list/count/categories/history/search already sent `user_id` only when given. A different `user_id` is rejected with 403 `FORBIDDEN_USER`; non-trusted callers never get a project-wide listing (`USER_ID_REQUIRED`, or `TRUSTED_KEY_REQUIRED` for `listAll()`).
- `auth.users.*` documentation: a signed-in user allowed by the project's `users.*` policy, or a trusted / `users:admin` key on a server.
- Payments (unchanged from 0.5.4): a signed-in user only sees and acts on their own transactions; use `order: { collection, docId }` for server-trusted amounts. Refund/reversal/commit/cancel and Stripe capture/cancel/refund accept a trusted server key, a `payments:server` key, or a signed-in user allowed by the project's `payments.merchant` policy (otherwise `TrustedKeyRequiredError`).
- Intentional difference from the Flutter SDK: plain 403s such as `FORBIDDEN_USER` stay wrapped in the module error (`InboxError`) in JS; Flutter rethrows `PermissionError`.

## 0.5.4

Backward-compatible additions for the backend payment hardening (ARCH-07). Requires a backend with ARCH-07 deployed; against an older backend the new fields and header are ignored.

- **Trusted amounts:** `purchase`, `preauthorize`, `hpp.purchase` and `stripe.paymentIntents.create` accept `order: { collection, docId }`. The server reads the price from that database document (the collection must deny writes to end users) and ignores the client amount; `amount`/`amountMinor` become optional when `order` is given.
- **Idempotency:** payment calls accept `options.idempotencyKey` (sent as `Idempotency-Key`); the backend uses it for refund, reversal, commit, cancel and Stripe refunds — reuse it to retry one of those safely. `stripe.refunds.create` sends a new key per call when none is given, so two partial refunds of one order are never merged. Purchases, holds and HPP sessions are de-duplicated by `referenceId` alone; `PaymentResult.idempotentReplay` is `true` when the server returned the stored result of an earlier identical request.
- **Server-only operations:** refunds, reversals, commit, cancel and Stripe capture/cancel/refund now need a server key with the `payments:server` scope; other keys get `403 TRUSTED_KEY_REQUIRED`. Never call them from a browser or mobile app.
- **Error codes:** new `PaymentErrorCodes` constants for `error.backendCode` (`TRUSTED_KEY_REQUIRED`, `INVALID_TRANSACTION_STATE`, `REFUND_EXCEEDS_ORIGINAL`, `CURRENCY_MISMATCH`, `IDEMPOTENCY_KEY_REUSED`, `IN_PROGRESS`, `PAYMENT_NOT_RECORDED`, `CALLBACK_HOST_NOT_ALLOWED`, `RATE_LIMITED`, `ORDER_NOT_PAYABLE`).
- **Types:** `amount` / `amountMinor` on the purchase, preauthorize, HPP and PaymentIntent request types are now optional (an `order` may replace them); code that reads these fields as `number` under `strict` needs a check. Call sites that build requests are unaffected.
- **Errors:** a purchase failure re-thrown as `PurchaseError` keeps the real HTTP status (404/503 were reported as 402).
- Reads (`transaction`, `status`, Stripe `paymentIntents.get`, `customers.get`): a signed-in user never sees another user's payment; non-server keys get a masked phone number and no provider raw data. Reading a user's payment with a key and no user token still works but is deprecated (response `Deprecation` header) and will need a `payments:server` key in 0.6.0.
- A repeated purchase with the same `referenceId` returns the stored result only for the same caller, amount, currency and phone; otherwise `409 IDEMPOTENCY_KEY_REUSED`. An HPP retry returns the same `hppUrl`.

## 0.5.3

Backward-compatible fixes (ARCH-05). Canonical configuration: one client with `baseUrl: "https://api.superso.live/v1"` and your project API key.

- **Payments fixed:** all 19 WaafiPay and Stripe methods sent `<baseUrl>/v1/payment/...` (`/v1/v1/...` with the documented base) and failed with 404. Paths are now relative to the versioned base. A second, payment-only client is no longer needed; apps that used one with an unversioned origin keep their exact 0.5.2 payment URLs and see a deprecation warning.
- **Base URL validation:** the base is trimmed and normalized; invalid values (no http/https, no host, credentials, query, fragment, empty/`.`/`..` segments, repeated version segments) throw `ConfigurationError` (an `Error`/`SupersoError`). A base without a version segment logs a one-time warning and will be rejected in 0.6.0.
- **Ids encoded:** user and database ids are percent-encoded; empty, `.` and `..` ids are rejected with `ValidationError`.
- **Dashboard-only methods deprecated:** `notification.queue.get/statistics/worker/history` and `notification.logs()` called routes that do not exist on the SDK API; they now reject with `UnsupportedOperationError` without a request and will be removed in 0.6.0.
- **Payment reference:** `purchase` and `hpp.purchase` require `referenceId` or `invoiceId`, `preauthorize` requires `referenceId` (the backend always required them).
- **Errors:** `backendCode` and `retryAfterSeconds` now read the real envelope (`error.code`, `error.retry_after`); new `requiredPermission`.
- A caller-supplied `signal` no longer disables the request timeout.

## 0.5.2 (published 2026-12-07)

- Add `auth.google` / `auth.facebook` `start()` and `complete()` (redirect handoff with PKCE S256) and `createPkcePair()`. Neither call is retried automatically. Requires the matching backend endpoints.
- Deprecate `signIn()` on both: the URL it returns cannot work.
- Examples show the `superso_` API key prefix. No SDK code change; earlier `sp_` keys keep working.

- Add optional project metadata to email registration, first-time phone login, and profile updates; decode optional user metadata and owner-managed role labels without changing the existing route or token contracts.
- Allow `auth.email.change({new_email})` for a passwordless phone account with a recently authenticated session. Password accounts still require the current password on the server. The confirmation OTP remains actor-bound and single-use.
- Expose `backendCode` and `retryAfterSeconds` on SDK errors when the server supplies policy metadata. Authentication requests are never automatically retried.
- `/v1/users/*` now requires a separately issued `users:admin` key plus the matching read/write/delete permission. Use that key only on a trusted server; existing client-held keys must be rotated and removed from privileged user-administration calls.
- This candidate has not been published. Its new fields and documentation require the Auth vNext backend migrations and policy enforcement before release.

## 0.5.1

- Updated hosted setup examples to use `https://api.superso.live/v1` and the published npm package name, `supersosdk`.
- Clarified that callers still provide `baseUrl` explicitly, including for local and self-hosted installations. Realtime and media signaling continue to derive WebSocket URLs from that setting.
- No SDK runtime behavior or public API changes.

## 0.5.0

Minor release: additive Media APIs plus fixes. One observable behaviour change for 0.4.0 callers — `ValidationError.status` reports 422 for a backend 422 (see Migration).

Added:

- `parseRemoteStreamId(streamId)` / `MEDIA_SCREEN_STREAM_SUFFIX` / `RemoteStreamIdentity`: identity now travels with the media. The SFU rewrites the MediaStream id of every forwarded track to the publisher's **participant id** (`<participant_id>` for camera + microphone, `<participant_id>-screen` for a screen share), so `pc.ontrack` → `parseRemoteStreamId(e.streams[0]?.id)` resolves the owning participant with no REST lookup and no stale mapping after leave/rejoin.
- `MEDIA_SUPERSEDED` disconnect code (`MEDIA_DISCONNECT_CODES`): sent to an older connection of the same participant+role when a newer one opens. Terminal — `mediaReconnectDecision` returns `{ reconnect: false }` and `MEDIA_TERMINAL_DISCONNECT_CODES` includes it.
- Media-state control lifecycle (`src/media/controls.ts`; Dart twin in `superso_flutter_sdk`): `MediaStateControl` (one request in flight, last click wins, ON applied only after server confirmation, revert + error on failure, stale reads ignored, host restriction kept separate from the user's own preference), `ScreenShareLifecycle` (start/stop confirmed by the server-reported `screen_share_active`; platform "Stop sharing", denial, cancel, leave and publisher changes all settle), `ServerConfirmation`, `SerialTask`, and the row mappers `microphoneServerState` / `cameraServerState` / `screenShareServerState` / `hostMuteServerState`. Purely client-side helpers: no new endpoint or event.

Fixed:

- `MediaConnection.connect()` (and `media.websocket.connect()`) now always settles: when the signalling handshake is refused and the runtime fires `error` without `close` (Node 22's WebSocket on an HTTP 403), the promise rejects with `WebSocketError` instead of hanging, and a refused reconnect attempt keeps backing off instead of stalling.
- `ValidationError.status` is now the real HTTP status (400 or 422); previously every 422 reported `status: 400`. `code` is still `VALIDATION_ERROR`.
- `package.json` `"module"` pointed at a non-existent `dist/index.mjs`; it now points at `dist/index.js`.
- `NetworkError` (code `NETWORK_ERROR`) now names the failing request: `<METHOD> <path> failed before a response was received: <reason>`. A browser-blocked request (a CORS preflight, for example) now points at its endpoint instead of a bare "Load failed" / "Failed to fetch".

Backend (not an SDK change, required for repeated screen sharing): the SFU's answer to a publisher re-offer now satisfies RFC 3264 directions. After `pc.removeTrack(screenSender)` the m-line is `recvonly` in the offer and the SFU answered `recvonly`, which current browsers and flutter_webrtc reject ("Failed to set remote answer sdp: Incompatible send direction"), breaking every later renegotiation; it now answers `inactive`.

Backend (not an SDK change, required for browser use of 0.5.0 self-service calls): the API's CORS policy now allows the `X-Media-Participant-Token` request header. Before this, every browser self-service call failed its preflight with `NETWORK_ERROR`. Affected calls: `participants.updateMediaState`, `participants.leave`, permission requests and the speaker queue.

Server-side (no SDK change needed): a reconnecting publisher now replaces its stale connection (no duplicate/ghost tracks); realtime participant events carry the Auth-resolved `display_name`.

Migration: code that tested `err.status === 400` to detect a backend 422 must test `err instanceof ValidationError` (or `status === 422`). Apps that mapped remote tracks to people via the browser-chosen stream id must switch to `parseRemoteStreamId`; the browser-chosen id is no longer forwarded.

## 0.4.0

**Media Engine v0.4.0 contract.** `src/media` now maps 1:1 onto `backend/internal/modules/media/api/routes.go` (SDK router `/v1/media`). Breaking for Media callers.

Added:

- Participant tokens: `sessions.join()` / `voiceRooms.join()` (`POST …/join`) store the issued token in `media.participantTokens`; self-service calls send it as `X-Media-Participant-Token` (override with `{ participantToken }`), signaling sends it as `participant_token`, and `join()` resumes with it.
- `sessions.update()`, `sessions.join()`, `sessions.getParticipant()`, `participants.leave()`, `participants.updateMediaState()`; `participants.get()` now returns `{participant, tracks}`.
- Voice rooms: `update()`, `transferHost()`, `join()`, host actions `promote/demote/mute/unmute/acceptHand/rejectHand/addModerator/removeModerator`.
- Moderation: the full host set incl. `forceMute`, `clearForceMute`, `assignRole`, `kick`, `ban` (all return the updated participant).
- Permissions: `stopScreenShare()`, `listRequests()`, `audit()`; self-service actions return `{participant, request?}`.
- Waiting room under `/media/sessions/:id/waiting-room/…`: `queue`, `status`, `admit`, `reject`, `ban`, `admitAll`.
- Breakout rooms: full host set incl. `closeAll()` (`{closed}`) and `returnToMain()`.
- `media.speakerQueue` (`list/join/leave/promote/endTurn/remove/setPriority`) and `media.attendance` (`summary/events`).
- Participant list filters `status`, `publishers_only`, `is_publisher`, `voice_role`, `limit`, `offset`; paginated lists return `{items,total,limit,offset,has_more}`.
- Signaling: `ready` exposes participant id/token, breakout room and `media_constraints` (`websocket.mediaConstraints()`); `sendTrackInfo(trackId, source)`; `disconnect` frames; reconnect rules (never after MEDIA_KICKED/MEDIA_BANNED/MEDIA_SESSION_ENDED/MEDIA_LEFT, no publisher reconnect after MEDIA_PUBLISH_REVOKED, breakout re-routing on MEDIA_BREAKOUT_MOVED/MEDIA_BREAKOUT_CLOSED, backoff otherwise) — `mediaReconnectDecision()`.
- Errors carry the backend `MEDIA_*` code; MEDIA_NOT_HOST / MEDIA_INSUFFICIENT_RANK raise `HostAuthorizationError`.
- Events: the nine moderator permission decisions (`camera_permission_granted|revoked|rejected`, `microphone_permission_*`, `screen_permission_*`) with typed payloads and `on…Permission…` helpers (77 canonical events).
- `npm test`: contract tests (mocked transport) for every public media method, reconnect-rule tests and an event-list equality test against backend `AllEvents`; in the monorepo the tests also parse `backend/…/service/events.go` and `docs/internal/media-routes.txt` and fail on any SDK↔backend route or event drift.

Changed:

- `permissions.cancelRequest()` accepts `camera | microphone | screen | stage` (`speaking` exists only on legacy rows and is rejected client-side and by the server).

Removed:

- Session-level `moderation.raiseHand/lowerHand/requestScreenShare/acceptStageInvite/declineStageInvite` (use `permissions.requestStage/cancelStageRequest/requestScreen/acceptStageInvite/declineStageInvite`), `waitingRoom.enqueue` (use `sessions.join`), `media.classroom` (use `media.attendance` / `media.speakerQueue`), `speakers.onChange` (use `events.onSpeakingChanged`), `timeline`/`tracks` submodules (use `sessions.timeline/tracks`).
- Settings fields `simulcast_enabled`, `adaptive_bitrate_enabled`; session fields `reactions_enabled`, `polls_enabled`, `classroom_mode`, `stage_locked`, `speaker_timer_seconds`, `spatial_audio_enabled`.
- Events `stage.*`, `classroom.*`, `publisher_joined`, `subscriber_joined`, `permissions_updated`, `participant_permission_updated`; signaling pseudo-events `participant_joined/participant_left/session_ended`.

## 0.3.12

**Public Media endpoint synchronization audit.** Every active Media feature's documented endpoint set (Video, Audio, Voice Rooms, Screen Share, SFU, Participants, Moderation, Waiting Room, Stage, Permissions, Breakout Rooms, Speaker Queue, Analytics, Telemetry) was inventoried against `docs/media.md`, the backend routers, and this SDK. One real gap was found and fixed; everything else already matched exactly.

Added:

- `media.speakers.list(sessionId)` — `GET /v1/media/sessions/:sessionId/speakers` (docs §19 "Active Speaker Detection"). This route was always documented as an SDK (`X-API-Key`) endpoint but the backend only ever registered it on the Admin-JWT router; `speakers.ts` previously disclosed the mismatch instead of shipping a method that would 404. The backend gap is now closed (`SDKHandler.GetActiveSpeakers`, delegating to the same, already-implemented `MediaServices.GetActiveSpeakers`), so this is now a real, working call. New type: `ActiveSpeakersResult`.

No routes were removed, renamed, or rerouted through the Admin API. No other gaps were found — every other documented Video/Audio/Voice Room/Screen Share/Participant/Moderation/Waiting Room/Stage/Permission/Breakout Room/Speaker Queue/Analytics/Telemetry endpoint already had a corresponding, correctly-scoped (non-Admin-coupled) SDK method.

## 0.3.11

**Feature removal — Classroom, Polls, Whiteboard, Reactions, Chat, and Webhooks were removed from Media Core.** See `docs/media.md` for the full removal record. This is a breaking change for any caller using the removed methods/types/events; there are no replacement endpoints.

Removed:

- `media.classroom.sendReaction()`, `.reactionSummary()`, `.createPoll()`, `.listPolls()`, `.vote()`, `.pollResults()`, `.raiseHand()`, `.lowerHand()` — the backend Admin routes and SDK routes backing these were removed. `media.classroom` now exposes only its still-supported subset: `attendanceSummary()`, `listSpeakerQueue()`, `joinSpeakerQueue()`, `leaveSpeakerQueue()` (class kept as `ClassroomModule`, not renamed).
- `media.webhooks` (`WebhooksModule`) — Webhooks were never SDK (`X-API-Key`)-accessible for CRUD; the standalone signature-verification helper is removed along with the feature it verified.
- Types: `ClassroomReaction`, `ReactionSummary`, `SessionPoll`, `PollResult`, `PollStatus`, `SendReactionRequest`, `CreatePollRequest`, `SubmitPollVoteRequest`, `ClassroomRaiseHandRequest`, `ClassroomLowerHandRequest`, `ReactionSummaryResult`, `ListPollsResult`, `SubmitPollVoteResult`.
- Realtime events: `classroom.reaction`, `classroom.poll_created`, `classroom.poll_activated`, `classroom.poll_ended`, `classroom.poll_results`, `classroom.poll_vote_received`, `classroom.hand_raised`, `classroom.hand_lowered`, `classroom.stage_locked`, `classroom.stage_unlocked`. `events.onPollUpdated()` and `events.onReactionAdded()` are removed; `events.onHandRaised()`/`onHandLowered()` no longer fan in `classroom.hand_raised`/`classroom.hand_lowered` (they still fan in `stage.*` and `voice.*`, which are unrelated, still-active features).

Unaffected (kept as-is): Attendance, Speaker Queue, and Classroom role assignment/force-mute (`classroom.role_changed`, `classroom.force_muted`, `classroom.force_mute_cleared` events still fire — these back the still-active SDK Moderation API, not Classroom). Chat and Whiteboard had already been fully removed from the SDK in an earlier release; this release removes their last remaining backend database tables and doc references, with no SDK-facing change.

## 0.3.10

Analytics + Telemetry audit (#21/#22). Route coverage
(`sessions.timeline()`, `sessions.tracks()`/`tracks.list()`,
`usage.get()`, `telemetry.push()`) already matched the real backend
contract exactly — `GET /usage`, `GET /sessions/:id/timeline`,
`PATCH /participants/:id/telemetry` — so no routes were added, removed, or
changed.

Two response-type defects were found and fixed:

- **`SessionTimelineResult`** was missing `session_id` —
  `SDKHandler.GetSessionTimeline` responds with `{session_id, events,
  total}`, not just `{events, total}`.
- **`SessionTracksResult`** was missing `total`/`has_more` —
  `SDKHandler.ListSessionTracks` responds with `{tracks, total, has_more}`,
  matching `dto.TrackListResponse` exactly, not just `{tracks}`.

On the backend, in the same pass:

- **Connection quality scoring used undocumented thresholds.** The
  RTT/packet-loss/jitter penalty bands in `computeQuality` did not match
  the formula documented in docs/media.md §26 at all. Corrected to
  implement the documented formula precisely (quality-label bands were
  already correct).
- **Partial telemetry pushes understated real connection problems.** The
  score was computed from only the fields present in a given `PATCH`
  request, treating any omitted metric as `0` (perfect) instead of its real
  last-known stored value. Fixed to merge with the current stored record
  before scoring.
- **`live_usage.total_duration_sec` and `peak_concurrent_participants`
  were never written**, so `GET /usage` (and the identically-sourced
  fields on `GET /overview`) always reported `0` regardless of real
  activity. Wired using existing, already-allowlisted mechanisms.
  `total_bandwidth_bytes`, `total_errors`, and `peak_concurrent_publishers`
  remain unwired — disclosed, not fabricated (no existing signal to derive
  them from without new instrumentation).
- **`connection.lost`/`connection.recovered` session-timeline events were
  never dispatched from telemetry** (`connection.recovered` did fire from
  the unrelated WebSocket-reconnect path already). Both are now also
  dispatched from `UpdateTelemetry` based on `ice_state` transitions.
  `subscriber.joined/left`, `track.started/ended`, `screen.started/stopped`,
  and `ice.restart` remain undispatched — disclosed gaps requiring
  Participant-lifecycle, SFU, or Screen-Share changes out of scope for
  this pass.

`superso_flutter_sdk` required a real fix: `pushTelemetry()` previously
discarded its entire response body (`ApiResponse<void>`); see that SDK's
own changelog.

## 0.3.9

Speaker Queue + Attendance audit. Both features' SDK route coverage
(`classroom.ts`'s `listSpeakerQueue`/`joinSpeakerQueue`/`leaveSpeakerQueue`/
`attendanceSummary`) already matched the real backend contract exactly —
`GET/POST/DELETE .../speaker-queue` and `GET .../attendance` — so no routes
were added, removed, or changed.

Two real defects were found and fixed:

- **`ListSpeakerQueueResult`/`AttendanceSummaryResult` were wrong response
  types.** Both were typed as wrapper objects (`{ queue: [...] }` /
  `{ summary: [...] }`), but `ClassroomHandler`/`SDKClassroomHandler` send
  the bare array directly as `data` (confirmed against
  `response.Success`'s pass-through and the handlers' literal
  `response.Success(c, ..., queue)` calls) — there is no wrapper object in
  the real response. `result.queue`/`result.summary` were `undefined` on
  every real call. Fixed by converting both to array type aliases. The
  identical bug exists in `ReactionSummaryResult`/`ListPollsResult`
  (Reactions/Polls) — flagged, not fixed, as out of scope for this pass.
- **`SpeakerQueueEntry`/`ParticipantAttendanceSummary` were missing real
  fields.** Added `project_id`, `started_at`, `ended_at`, `duration_sec` to
  `SpeakerQueueEntry`, and `user_id` to `ParticipantAttendanceSummary` — all
  real fields on the corresponding Go models that the TypeScript types
  omitted.

Also tightened the `classroom.speaker_queue_updated` realtime event payload
from `{ session_id, queue: Record<string, unknown>[] }` to
`{ session_id, queue: SpeakerQueueEntry[] }`.

On the backend, a separate pre-existing bug was fixed in the same pass:
Attendance recording was completely dead — `ClassroomService.RecordJoin`/
`RecordLeave` were never called by the real participant join/reconnect/leave
lifecycle, so `GET .../attendance` always returned empty regardless of real
session activity. Now wired: fresh joins record `"joined"`, genuine rejoins
(participant had actually left) record `"rejoined"`, same-session
reconnects (e.g. ICE restarts) record nothing, and leaves record `"left"`
with the real duration. `"kicked"`/`"timeout"` attendance events remain
unwired (disclosed gap, not fabricated). The `present` field's computation
was also fixed — it previously stayed `false` forever after a
participant's first leave even if they'd since rejoined.

`superso_flutter_sdk` required no changes: its `_resourceList` decoder
already handled bare-array responses correctly.

## 0.3.8

Breakout Rooms + Classroom audit. Both features' route coverage was already
complete: the 2 SDK Breakout Rooms routes (`breakout-rooms.ts` —
`list`/`get`, correctly read-only) and all 12 Classroom Engine SDK routes
(`classroom.ts` — reactions, polls, attendance, speaker queue, hand-raise)
matched the real backend exactly, and `moderation.ts` already correctly
implemented `forceMute`/`clearForceMute`/`assignRole` as the SDK-reachable
equivalents of the Admin dashboard's classroom-prefixed force-mute/
clear-force-mute/role routes.

The real gaps were all in type accuracy, not route coverage:

- **`BreakoutRoom` interface** claimed `closed_by`/`closed_at` fields that
  `model.BreakoutRoom`/`dto.BreakoutRoomResponse` do not have — the real
  field is `ended_at`, with no `closed_by` at all. Fixed.
- **`breakout.closed`** event type claimed an optional `closed_by` field
  that `BreakoutService.CloseRoom`'s broadcast never sends (`{ room_id }`
  only). Fixed.
- **`breakout.participant_left`** event type used `breakout_room_id`, but
  the real broadcast field is `room_id`. Fixed.
- **`breakout.participant_joined`** was typed as `Record<string, unknown>`;
  tightened to the real `{ room_id, participant_id }` shape.
  `breakout.created`/`breakout.updated` were also tightened from
  `Record<string, unknown>` to `BreakoutRoom`, matching
  `BreakoutService.CreateRoom`/`UpdateRoom`'s actual broadcast of the full
  room row.
- **`MediaSessionMode`** was missing the real `'voice'` value (backend:
  `model.LiveSession.SessionMode` comment documents
  `conference | classroom | webinar | voice`).
- **`MediaSession`** was missing `spatial_audio_enabled` (a real, existing
  `model.LiveSession` field) and declared two fields, `whiteboard_enabled`
  and `chat_enabled`, that were removed from the backend entirely when
  Whiteboard/Chat were removed from the Media Engine in an earlier release
  — they never existed on `model.LiveSession` or any DTO and could never
  have been populated. Removed.
- All of `MediaSession`'s classroom-configuration fields
  (`session_mode`/`classroom_mode`/`attendance_enabled`/etc.) were already
  declared correctly here but had never actually appeared in any real
  session response — the backend never selected those columns back out of
  `live_sessions` nor returned them on `SessionResponse`. Fixed on the
  backend (`repository.GetSession`/`ListSessions`,
  `dto.SessionResponse`, both `sessionToDTO` mappers); no SDK code change
  was needed for this specific item since the type already had the fields.

`docs/media.md` had the matching set of inaccuracies (fictional
`closed_by`/`closed_at` in both the DTO reference and the raw Migration 009
SQL block, wrong `breakout.*` event payload shapes, a nonexistent
`GET /sessions/:sessionId/reactions` "list recent reactions" admin route
that has no handler or route registered anywhere, three Speaker Queue admin
routes documented at the wrong path/method, `classroom.poll_vote` and
`classroom.role_assigned` event names that no backend code dispatches, and
three real events — `classroom.poll_results`, `classroom.speaker_promoted`,
`classroom.speaker_done` — missing from the events table entirely). All
fixed; see `docs/media.md`'s inline "Corrected (v0.3.8)" notes for exact
before/after detail at each location.

## 0.3.7

Stage + Permission Engine audit. Both features' REST route coverage was
already complete and correct: all 6 canonical Permission Engine SDK routes
(`permissions.ts` — `requestStage`/`cancelStageRequest`/`requestCamera`/
`requestMicrophone`/`requestScreen`/`cancelRequest`) and the 6 Stage
Management self-service routes (`moderation.ts` — `raiseHand`/`lowerHand`/
`acceptStageInvite`/`declineStageInvite`/`requestScreenShare`/
`stopScreenShare`) already matched the real backend exactly, including
already using the correct, differently-shaped `PermissionRequest` return
type for the three camera/microphone/screen request methods.

The gaps were entirely in realtime event coverage and were, in every case,
a byproduct of the same root cause: this codebase has two independent,
both-real event-emitting engines for conceptually similar stage actions —
the older migration-007 Stage Management engine (`MediaServices`, dotted
`stage.*` names) and the newer migration-008 Permission Engine
(`PermissionService`, underscore names) — and three real dotted events from
the first engine had never been added to this SDK's catalog, even though
this SDK's own self-service methods trigger two of them directly:

- `stage.hand_lowered` — dispatched by `MediaServices.StageLowerHand`,
  triggered by this SDK's own `moderation.lowerHand()`. `stage.hand_raised`
  was already modeled; this had no counterpart, and `docs/media.md` §24.2
  incorrectly claimed none existed.
- `stage.invite_accepted` / `stage.invite_declined` — dispatched by
  `MediaServices.AcceptStageInvite`/`DeclineStageInvite`, triggered by this
  SDK's own `moderation.acceptStageInvite()`/`declineStageInvite()`.

Also found and fixed: `docs/media.md`'s "27 Events" Permission Engine table
listed several event name strings (`stage_request_cancelled`,
`stage_request_approved`, `stage_request_rejected`,
`participant_invited_to_stage`, `stage_invite_accepted`/
`stage_invite_declined` as underscore names, `participant_removed_from_stage`)
that no backend code anywhere dispatches — this SDK's own event map was
already correct for every one of these (`participant_cancelled_request`,
`participant_stage_approved`, `participant_stage_rejected`,
`participant_removed_stage`), so no SDK change was needed there, only a
documentation fix. A separate, unrelated documentation bug was also found
and fixed: §34's "Best Practices" section told developers to fetch
participant state from `GET /sessions/:sessionId/participants/:participantId`
and to listen for `stage_request_approved`/`camera_granted` — none of which
are real (the route doesn't exist at any layer; the real events are
`participant_stage_approved`/`camera_permission_granted`).

### Added

- `stage.hand_lowered`, `stage.invite_accepted`, `stage.invite_declined` to
  `MediaEventPayloadMap` (`src/media/events.ts`), plus
  `EventsModule.onStageInviteAccepted()` / `.onStageInviteDeclined()`.
  `onHandLowered()` now also fans in `stage.hand_lowered`, for parity with
  `onHandRaised()`, which already fanned in `stage.hand_raised`.

## 0.3.6

Moderation + Waiting Room audit. Both features were already ~95% complete:
every documented Moderation action (`approveCamera`/`rejectCamera`/
`revokeCamera`, the microphone/screen equivalents, `mute`/`unmute`/
`forceMute`/`clearForceMute`, `hideVideo`/`showVideo`, `pin`/`unpin`/
`spotlight`/`unspotlight`, the stage actions, `promote`/`demote`,
`assignRole`, and `kick` on `ParticipantsModule`) was verified against the
actual Go route registration and its `sdk/middleware/host_auth.go`
authorization chain (`writeKey()` + `userAuth()` + `requireHost()` — never
client-side), and found correct. Waiting Room's SDK surface (`enqueue`,
`status`) was verified to correctly and deliberately omit the Admin-JWT-only
management actions (`admit`/`reject`/`ban`/`admit-all`), matching
`docs/media.md`'s already-accurate documentation of that boundary exactly.

Two real gaps found, both in realtime event correctness, neither requiring
any route change:

1. `KickParticipant` (`backend/internal/modules/media/service/media_services.go`)
   updated participant state and tore down the SFU connection but never
   broadcast anything to the Realtime Hub — a disclosed, known limitation
   (`docs/media.md` §8.3). Fixed on the backend to emit `participant_kicked`,
   the same name already (but until now inaccurately) documented in §24.2.
   `onKicked()` added here to receive it.
2. `participant_updated` was modeled in `MediaEventPayloadMap` but no
   backend code anywhere ever broadcasts it — confirmed by checking every
   `broadcastMedia`/`permEvent`/`stageEvent` call site in the Go service
   layer. It slipped through the v0.3.0 "Realtime Event Parity" cleanup
   undetected. Removed, along with `onParticipantUpdated()`, following the
   same precedent set by that cleanup's removal of `onSpeakerChanged`/
   `onInviteAccepted`.

### Added

- `participant_kicked` to `MediaEventPayloadMap` (`src/media/events.ts`),
  plus `EventsModule.onKicked()`.

### Removed

- `participant_updated` from `MediaEventPayloadMap` — never dispatched by
  the backend. `EventsModule.onParticipantUpdated()` removed with it. Each
  moderation action already emits its own specifically-named event
  (`participant_muted`, `participant_pinned`, `participant_video_hidden`,
  `participant_kicked`, ...); there was never a generic catch-all.

## 0.3.5

Voice Rooms + Screen Share audit. Both features were already ~90% complete
and correct — every documented REST route (`voice-rooms.ts`,
`moderation.ts`'s `request-screen`/`approve-screen`/`reject-screen`/
`revoke-screen`, `publishers.ts`'s `request-screen-share`/
`stop-screen-share`) was verified against the actual Go route registration
(`sdk_media_routes.go` for the SDK layer, `media_routes.go` for the
Admin-JWT layer) and found correct, including the SDK's deliberate omission
of Admin-only Voice Room moderation (`promote`/`demote`/`mute`/`unmute`/
`transferHost`/`acceptHand`/`rejectHand`/`addModerator`/`removeModerator`)
and Admin-only screen-share approval (`allow-screen-share`/
`approve-screen-share`) — the SDK's own API-key auth cannot reach either.

The one real gap: `MediaEventPayloadMap` was missing all five Stage
Management Engine screen-share events, even though `docs/media.md` §Screen
Share already documented them and the backend already broadcasts them
(`stageEvent()` in `service/media_services.go`). Nothing else needed a
code change — this is purely additive.

### Added

- `stage.screen_share_requested`, `stage.screen_share_approved`,
  `stage.screen_share_rejected`, `stage.screen_share_revoked`,
  `stage.screen_share_stopped` to `MediaEventPayloadMap`
  (`src/media/events.ts`), plus `EventsModule.onStageScreenShareRequested()`
  / `.onStageScreenShareApproved()` / `.onStageScreenShareRejected()` /
  `.onStageScreenShareRevoked()` / `.onStageScreenShareStopped()`. Distinct
  from the pre-existing `onScreenStarted`/`onScreenStopped` (Permission
  Engine's `screen_share_started`/`screen_share_stopped`) — both event
  families are real and independent.

## 0.3.4

Video/Audio signaling completeness fix: the raw WebRTC signaling socket
(`GET /v1/media/signal`) sends a `ready` message immediately after connect,
carrying the ICE server list the application's `RTCPeerConnection` must be
configured with before creating (publisher) or answering (subscriber) an
offer — see docs/media.md §12/§13/§24.1. This SDK never modeled that
message: `ServerSignalingMessage` had no `ready` variant and
`MediaConnection`/`WebSocketModule` silently dropped the frame, so
applications had no SDK-level way to learn the correct STUN/TURN servers for
this session. This is an additive fix — no existing signaling behavior
(`offer`/`answer`/`ice_candidate`/`ping`/`pong`) changed.

### Added

- `IceServerConfig` type (`src/media/types.ts`) — `{ urls, username?,
  credential? }`, matching the backend's `ice_servers` payload shape exactly.
- `ready` message support in `ServerSignalingMessage`
  (`src/media/signaling.ts`).
- `ready` event on `MediaConnection` (`src/media/connection.ts`) and
  `WebSocketModule.onReady()` (`src/media/websocket.ts`), firing with
  `{ role, iceServers }` on every connect and reconnect.

## 0.3.3

Media Engine cleanup: removed four obsolete Media features end-to-end
(backend, docs, both SDKs) — Invitations, Session Share Links, Lobby Chat,
and Session Chat/Whiteboard (Classroom Engine drawing subsystem). Working
Media/Live Classroom functionality (sessions, participants, publishers,
subscribers, tracks, voice rooms, breakout rooms, waiting room, moderation,
reactions, polls, attendance, speaker queue, classroom controls) is
unaffected.

### Removed (breaking)

- `media.invites` (`InvitationsModule`) and `media.links` (`LinksModule`) —
  the `session_invitations`/`session_links` Admin+SDK routes no longer
  exist. `Invitation`, `SessionLink`, `CreateInvitationRequest`,
  `CreateSessionLinkRequest`, `ValidateInviteRequest`, `AcceptInviteRequest`,
  `InviteType`, `InviteStatus`, `LinkType`, `InviteValidationResult`,
  `ShareLinkResolution`, `InvitationError`, `LinkError` are all gone.
- `media.lobbyChat` (`LobbyChatModule`) — the Enterprise v6 lobby-chat
  routes no longer exist. `LobbyChatMessage`, `SendLobbyChatRequest`,
  `ListLobbyChatResult` are gone. The `lobby.message`/`lobby.deleted`/
  `lobby.cleared` realtime events are no longer emitted.
- `media.whiteboard` (`WhiteboardModule`, the v0.3.0 Whiteboard Drawing
  Engine) and `media.classroom.activeWhiteboard()` — the whiteboard
  lifecycle and drawing-engine routes no longer exist. `WhiteboardSession`,
  `WhiteboardAction`, `WhiteboardStatus`, `StartWhiteboardRequest`,
  `UpdateWhiteboardPermissionsRequest`, `DrawStrokeRequest`,
  `WhiteboardObjectRequest`, `EraseObjectRequest`, `WhiteboardPointerRequest`,
  `ListWhiteboardActionsResult`, and every `on Whiteboard*`
  realtime-event convenience method on `EventsModule` are gone.
- `media.classroom.sendChatMessage()` / `.listChat()` (Session Chat) — the
  `/sessions/:sessionId/chat` routes no longer exist. `SessionChatMessage`,
  `SendSessionChatRequest`, `ChatMessageType`, `ListSessionChatResult` are
  gone. The `classroom.chat_message`/`chat_message_pinned`/
  `chat_message_unpinned`/`chat_message_deleted`/`chat_message_reaction`
  realtime events are no longer emitted.

None of the above touched Media session lifecycle, participants,
publishers, subscribers, tracks, audio, mute/unmute, raise hand, screen
sharing, leave, presence, moderation, classroom controls, reactions, polls,
attendance, speaker queue, breakout rooms, or the waiting room — every one
of those routes, types, and realtime events is unchanged.

## 0.3.2

Notification Event Engine completion: the backend, docs, and both SDKs are
now fully synchronized on the Event API. See `docs/notification.md`'s
"Events" section for the full reference.

> Note: the originating spec for this release called for a bump to `0.3.1`,
> but that version number was already used by the OTP migration entry below.
> This release is `0.3.2` instead so no history is overwritten.

### Added

- `notification.createEvent()` / `.updateEvent()` / `.deleteEvent()` /
  `.listEvents()` / `.getEvent()` / `.mapTemplates()` / `.updateStatus()` /
  `.triggerEvent()` (alias of `.trigger()`) — flat, Event-suffixed methods on
  `NotificationModule`, backed by a new internal `NotificationEventsModule`
  (`src/notification/events.ts`).
- `notification.getEventHistory(id)` — the backend's `GET
  /notifications/events/:id/history` endpoint is new in this release; this
  method did not previously exist because the endpoint didn't either.
- `NotificationEvent.active` / `.mapped_channels` fields (`src/notification/types.ts`),
  returned by every Event endpoint.
- `EventError` (`src/notification/errors.ts`), `EventHistoryResult`
  (`src/notification/responses.ts`), and the full set of Event request types
  (`EventCreateRequest`, `EventUpdateRequest`, `EventStatusUpdateRequest`,
  `EventListParams`, `EventHistoryParams`, `EventTemplateMappingInput`) in
  `src/notification/requests.ts`.

### Changed

- Template mapping is now optional when creating or updating an event
  (`create({ event_key, name })` with no `templates` is valid — map channels
  later with `mapTemplates()`). Only `trigger()`/`triggerEvent()` still
  requires at least one mapping, failing with `EventError`/`TriggerError`
  (HTTP 422, `event_no_templates`) if none exist.

### Fixed

- `TriggerResult.dry_run` renamed to `dry_run` → `is_dry_run` to match the
  field the backend actually returns (the old name was never populated).
- `TriggerResult.channels_skipped` retyped from `NotificationChannel[]` to
  `SkippedChannel[]` (`{ channel, reason }`) to match the backend's actual
  response shape (the old type silently dropped the `reason` the backend
  always sends).

## 0.3.1

Backend upgrade: Email Verification and Password Reset are now exclusively
OTP-based across the whole platform (backend, both SDKs, Admin Dashboard).
See the backend and `superso_flutter_sdk` changelogs for the full account of
what changed there.

### Audit — no SDK code changes required

`supersosdk/src/auth` was audited end-to-end against this migration and found
to already be fully OTP-first:

- `auth.email.sendVerification(email)` / `auth.email.verify(email, code)` —
  always sent and validated a numeric code; there was never a link-based
  variant (`verifyLink`, `VerifyLinkRequest`, or similar) anywhere in this
  package.
- `auth.password.forgot(email)` / `auth.password.reset({ email, code,
  new_password })` — `ResetPasswordRequest` has always taken `code`, never a
  reset token. Password reset was OTP-only on day one.

No `link`, `token`, or callback-URL concept exists anywhere in `src/auth`
(verified by search). The retired backend flow
(`POST /auth/email/verify-link`, `AuthSettings.VerificationMethod`) was never
reachable through this SDK and required no client-side removal.

### Changed

- JSDoc on `EmailModule.sendVerification`/`verify` and
  `PasswordModule.forgot` now states explicitly that these flows are
  OTP-only, so nobody mistakes the absence of a link method for a gap.
- Version bumped to `0.3.1` to track the platform-wide OTP migration, even
  though this package's public API and behavior are unchanged.

## 0.3.0

Media Engine enterprise completion: Host Authorization Model, real SDK-facing participant moderation, and a complete collaborative Whiteboard drawing engine. Backend + SDK release. See `docs/media.md`'s "Enterprise v8" section for the full reference.

### Added — backend

- **Host Authorization Model** (`sdk/middleware/host_auth.go`, new) — `RequireHost` resolves an authenticated end-user JWT to a per-session participant record and enforces host/teacher/assistant_teacher/co_host/moderator standing before any moderation call proceeds. Reuses the existing extauth JWT infrastructure (already used by Media WebSocket signaling since 0.2.7) and the existing `ClassroomRole`/`VoiceRole`/generic `Role`/`HostParticipantID` fields — no new identity system, no new privilege source.
- **Host bootstrap** — a session's creator (resolved from their JWT at `POST /v1/media/sessions`, now optionally authenticated) automatically becomes `ClassroomRoleOwner` and `session.host_participant_id` the moment they first join. New repository method `SetParticipantClassroomRole`; new service method `GetParticipantByUser`.
- **26 new SDK moderation routes** under `/v1/media/sessions/:sessionId/participants/:participantId/...` — camera/microphone/screen approve+reject+revoke, mute/unmute/force-mute/clear-force-mute, hide/show video, pin/unpin, spotlight/unspotlight, stage approve/reject/invite/remove, promote/demote, assign-role. All mounted behind `writeKey()+userAuth()+requireHost()`. New handler: `sdk/handler/sdk_moderation_handler.go`.
- **Security fix:** `POST .../kick` retrofitted with `userAuth()+requireHost()` — previously any write-scoped API key could kick any participant, including the host.
- **Whiteboard Drawing Engine** — migration `012_media_whiteboard_engine_v030.sql` adds `whiteboard_actions` (event-sourced append log: draw, shape, text, erase, clear, undo, redo). 13 new routes: 4 host-only lifecycle/clear routes, 2 read routes (active whiteboard, full replay log), 7 self-service drawing routes (draw/shapes/text/erase/undo/redo/pointer). New model `model.WhiteboardAction`; new DTOs in `dto/whiteboard_dto.go`; new repository methods on `ClassroomRepository`; new service methods on `ClassroomService` (`DrawStroke`, `AddShape`, `AddText`, `EraseObject`, `ClearCanvas`, `UndoLast`, `RedoLast`, `ListWhiteboardActions`, `BroadcastPointer`).
- **`session_started` realtime event** — `StartSession` previously broadcast nothing; it now emits `session_started` like every other lifecycle transition.
- **Corrected realtime event catalog** — several previously-documented/SDK event names did not correspond to any real backend emission (most notably `camera_granted` → real name is `camera_permission_granted`, and the fictitious `active_speaker` event, which never fired). All corrected via direct verification against backend emission call sites.

### Added — SDK

- `media.moderation.*` — 26 new host moderation methods (see `moderation.ts`).
- `media.whiteboard` — new module, 13 methods (`start`, `getActive`, `end`, `updatePermissions`, `clear`, `listActions`, `draw`, `addShape`, `addText`, `erase`, `undo`, `redo`, `sendPointer`).
- `media.participants.kick` — gained an optional `reason` parameter.
- `media.events` — ~15 corrected event payload types, 9 new `onWhiteboard*` subscription methods, new `onSessionArchived`/`onRoomEmpty`/`onHostLeft`/`onHostReturned`/`onParticipantReconnected` and others.
- New request/response types: `ModerationReasonRequest`, `AssignRoleRequest`, `StartWhiteboardRequest`, `UpdateWhiteboardPermissionsRequest`, `DrawStrokeRequest`, `WhiteboardObjectRequest`, `EraseObjectRequest`, `WhiteboardPointerRequest`, `ListWhiteboardActionsResult`, `WhiteboardAction`.

### Breaking changes

- `MediaModule.onSpeakerChanged` and the `active_speaker` event subscription are removed — they never fired against any real backend event. Use `media.speakers.onChange()`, which now subscribes to the real `voice.speaker_promoted`/`voice.speaker_removed` events.

### Compatibility

Anonymous session creation and Guest participation are unaffected. Every pre-0.3.0 self-service route is untouched. `participants.kick`'s new parameter is optional — existing two-argument calls keep working. All migrations are additive and idempotent; no existing table or column was changed.

### Known limitations

- `MediaServices.KickParticipant` (used by the SDK kick route) still does not broadcast a realtime event — a pre-existing 0.2.x asymmetry versus `PermissionService.Kick`, intentionally not changed in this release to avoid an undisclosed behavior change.
- The Admin Dashboard's whiteboard UI was not extended with the new drawing-engine actions in this release.
- Backend Go changes were verified by manual review and structural cross-referencing; no Go toolchain was available to run `go build`/`go vet` in this environment. The TypeScript SDK was verified with a real `tsc --noEmit` and `npm run build` pass (zero errors).

## 0.2.9

Media Engine session lifecycle. Backend feature release; SDK ships matching types.

### Added — backend

- **Migration 011** — `ended_reason`, `archived_at`, `host_left_at`, `host_leave_timeout_sec` (default 600), `last_activity_at`, plus two partial indexes so the lifecycle sweeper stays O(hostless sessions). Additive; `last_activity_at` is backfilled.
- **Validated state machine** — `scheduled → waiting → live → ended → archived`, with `cancelled` reachable only before a session runs. Enforced in the domain model (clean 409) *and* in SQL (`status IN (...)` guard), so concurrent writers cannot both win. Self-transitions are idempotent.
- **`EndSessionWithReason`** — the single terminal-transition entry point. Every ender (host end, dashboard, auto-cleanup, host timeout, shutdown) funnels through it, so SFU teardown, `ended_reason`, audit log, timeline event, and realtime broadcast can never be applied inconsistently. `EndSession` is retained as a wrapper (`host_ended`) — no caller changed.
- **Auto-cleanup** — the last participant leaving ends the session (`room_empty`), closes the SFU room, and emits `room_empty`.
- **Host leave ≠ end** — the last host leaving stamps `host_left_at` and starts a grace period; students keep talking. A returning host clears it and resumes the *same* session. `LifecycleSweeper` ends sessions whose host never returned (`host_leave_timeout`). The deadline is persisted, not an in-memory timer, so it survives restarts; stopped before HTTP shutdown and waits for the in-flight sweep.
- **`ArchiveSession`** + `POST /sessions/:sessionId/archive` (admin) — non-destructive, 409 unless already terminal.

### Added — SDK

- `MediaSessionStatus` gains `'archived'`; new `MediaSessionEndedReason` union.
- `MediaSession` gains `ended_reason`, `archived_at`, `host_left_at`, `host_leave_timeout_sec`, `last_activity_at` — all optional, so older servers that omit them still typecheck.

### Compatibility

Fully backward compatible. No route, request shape, or SDK method signature changed; every new field and status is additive. Existing `EndSession` callers keep working unchanged.

## 0.2.8

Automatic session propagation. Fixes authenticated users being recorded as Guests in Media.

### Root cause

`login()`, `register()`, `email.login()`, `email.register()`, `phone.login()` and `refresh()` all returned an `AuthSession` containing `access_token`/`refresh_token` — **but never stored it**. The application was silently expected to notice and call `auth.tokens.setAccessToken(res.data.access_token)` itself. Any app that didn't left the shared `HttpClient` holding no token, which meant REST calls went out with no `Authorization` header and `MediaConnection.buildUrl()`'s `token: client.getAccessToken()` resolved to `undefined`. The backend then correctly recorded the participant as a Guest — `has_query_token=false`, `authenticated=false`, `stored_user_id=<nil>`.

The user was authenticated. The SDK never told itself. 0.2.7 wired the token onto the WebSocket URL but there was never a token in the client to wire.

### Fixed

- **`src/auth/capture.ts`** (new) — `captureSession`/`withSessionCapture`: one place where every auth response is inspected and any tokens are stored on the shared client. Structurally validated at runtime (not trusting the declared type), and only non-empty strings are stored, so a partial response never clears a live token.
- **`src/auth/session.ts`, `email.ts`, `phone.ts`** — all six token-returning calls now capture automatically. `auth.login()`/`auth.register()` delegate to `SessionModule`, so they inherit it.
- **`src/auth/session.ts` — `logout()`** now clears both tokens after the server accepts the logout (the mirror of capture). Previously a signed-out client kept sending a stale `Authorization` header and kept attaching the dead token to Media sockets, so a logged-out user could still join under their old identity. Tokens are cleared only on success, so a failed logout is retryable.
- **`src/media/connection.ts`** — the token is now resolved inside `buildUrl()` on every open, so a token acquired, refreshed, or cleared after the connection object was constructed is always the one used, including on automatic reconnects. When no token is present the connection still proceeds as a Guest (unchanged behaviour) but now emits the new `auth_missing` event and logs a console warning naming the cause and the fix, instead of downgrading silently.

### Added

- `auth_missing` event on `MediaConnection` — `{ sessionId, role, reason: 'no_access_token' }`.

### Compatibility

Fully backward compatible. No method signature, route, or response shape changed; responses are returned untouched. Apps that already call `setAccessToken()` manually keep working — they now set a value that is already there. Guest mode is unchanged and still fully supported for apps that never sign in.

## 0.2.7 (identity ownership refinement — backend addendum 2)

Architecture refinement, not a new feature: Media now stores **no** profile data at all for authenticated participants. Backend-only; SDK source and version unchanged. Two additive, `omitempty` response fields (`username`, `avatar_url`) are the only contract change.

### What changed and why

The previous addendum (below) resolved the profile from Auth at join time but still **persisted** the resolved `display_name`/`email` into `live_participants`. That left duplicated profile data in Media and meant a name changed in Auth stayed stale on existing participant rows. Ownership is now strict:

- **Auth owns** `user_id`, `full_name`, `username`, `email`, `avatar_url`.
- **Media owns** `session_id`, `user_id`, `role`, publisher/subscriber flags, media state, `joined_at`/`left_at`, `reconnect_count`, connection/telemetry state — runtime participation only.

For an authenticated participant the profile columns are left NULL and the client-supplied `?display_name=`/`?email=` are **discarded** (not overridden), which also removes the client's ability to choose the name it appears under. Profiles are resolved from Auth **at response time** on every REST, SDK, dashboard and WebSocket-event payload, so a rename/avatar/username change in Auth appears on the very next response with zero Media writes.

### Implementation

- **`media/service/identity_repository.go`** (new) — an `identityEnrichingRepository` decorator over `MediaRepository`. Participants are returned from ~60 service methods and serialized at ~90 handler call sites; enriching each would be repetitive and easy to miss, and one forgotten site silently regresses to a blank name. All of them funnel through this one interface, so decorating it makes enrichment structurally unbypassable and required **zero** service or handler edits (Go embedding passes every non-overridden method straight through). Overrides: `CreateParticipant`, `GetParticipant`, `GetParticipantByUser`, `ListParticipants`, `ListProjectParticipants`, `GetActiveSpeakers`, `ListVoiceParticipants`.
- **Batched resolution** — `UserDirectory.LookupUsers` + `auth/repository.UserRepository.FindByIDs` (new, additive) mean a 50-row participant list costs one Auth query, not fifty. IDs are deduplicated first.
- **`media/model/live_participant.go`** — `Username`/`AvatarURL` added as `db:"-"` transient fields (never read from or written to the table); the Identity block documents the ownership rule inline.
- **`media/repository/media_repository.go`** — `UpdateParticipant` reverted to runtime state only; it no longer writes `display_name`/`email`/`is_guest`.
- **`media/service/media_services.go`** — `RecordJoin` discards client profile params for authenticated users; `reconnectParticipant` touches runtime state only; `SetUserDirectory` installs the decorator and re-points the Permission and Classroom services at the decorated instance so no holder of the repository can bypass it.
- **`media/dto/participant_dto.go`** + both DTO mappers — `username`/`avatar_url` exposed, `omitempty`.

### Behaviour on edge cases

A missing Auth record (account deleted while the token is still valid) or a failed lookup leaves the runtime record intact and logs it; the participant is **not** downgraded to a guest, because `is_guest` derives from `user_id`, which is still present. An unwired `UserDirectory` installs no decorator and degrades to plain persistence.

### Compatibility

No route, request shape, or SDK method changed; the two new response fields are additive and omitted when empty. Guests are untouched — no Auth record, client `display_name` persisted and returned exactly as before.

## 0.2.7 (identity resolution — backend addendum)

Follow-up to the identity work below, closing the second half of the same defect. Backend-only: no SDK source change, so the published SDK surface and version are unchanged.

### Root cause

Wiring the JWT through (below) gave Media a `user_id`, but Media still had no way to turn that into a name. It stored the raw client-supplied `?display_name=` verbatim and never consulted the Authentication module — so the dashboard displayed whatever string the application chose to send, while `is_guest` and the `guest_<id>` fallback were driven by unrelated logic. Two consequences: an authenticated participant could be recorded under a client-chosen name (identity spoofing surface — a client could claim any name it liked), and a participant with a valid `user_id` could still render as "Guest". Media was, in effect, storing duplicate/unverified profile data instead of resolving identity from its owner.

### Fixed

- **`backend/internal/modules/media/service/identity.go`** (new) — `UserDirectory` port + `UserIdentity` read-only projection + `NewAuthUserDirectory` adapter over the Authentication module's `UserRepository`. Media's service layer depends on an interface it defines, not on another module's concrete type (dependency inversion); the adapter is injected from `cmd/api/main.go`, the same pattern already used for `SetHub` and the notification module's shared auth integration repository. Documented precedence: `full_name` → `username` → `email`, never "Guest" for an authenticated user.
- **`media/service/media_services.go`** — new `SetUserDirectory` + `resolveIdentity`; `RecordJoin` now resolves the Auth-owned profile and lets it override client-supplied `display_name`/`email` for authenticated users. `reconnectParticipant` re-resolves on every reconnect, so a mid-session rename in Auth propagates. Identity-lookup failure is logged and degrades to previous behaviour — it never blocks a join.
- **`media/repository/media_repository.go`** — `UpdateParticipant` now also persists `display_name`/`email` (via `COALESCE`, so a nil pointer never blanks a stored value) and `is_guest`, which the reconnect path requires; previously these columns were only ever written at INSERT.
- **`cmd/api/main.go`** — `mediaSvcs.SetUserDirectory(mediaService.NewAuthUserDirectory(extUserRepo))`.
- **`docs/media.md` §11.1** — documents that identity is owned by Authentication, the resolution precedence, the mid-session-rename behaviour, and that client-supplied `display_name` stays honoured for genuine guests only.

### Compatibility

Additive and backward compatible. No route, request/response shape, or SDK method changed. Guests behave exactly as before. The only behaviour change for authenticated participants is the intended one: their name now comes from Auth rather than from the client.

## 0.2.7

Media identity audit — authenticated end-users no longer appear as Guest; the previous turn's `(session_id, user_id)` reconnect-dedup logic now actually receives a `user_id` for real authenticated connections.

### Root cause

`/v1/media/signal` had no mechanism whatsoever for an authenticated end-user's identity to reach the backend. The route's middleware chain was `readKey()` (project-scoped API key only) → `CheckUpgrade` → WebSocket upgrade — no JWT parsing anywhere. Every other SDK module that supports end-user identity (Database, Realtime) wires `extauth`'s end-user JWT into its SDK routes; Media never did. `RegisterSDKMediaRoutes` already received a `jwtSecret` parameter (threaded in from `main.go`) but never used it. The result: `Handle()`'s existing `c.Locals("user_id")` read was always empty, `RecordJoin` always treated `userID` as `nil`, and every participant — authenticated or not — was recorded as a Guest. Confirmed by enumerating every call site: `OptionalUserAuthMiddleware`/`UserAuthMiddleware` had zero occurrences anywhere in `internal/modules/media`, versus real usage in `database/sdk/routes` and `realtime/sdk/routes`.

### Fixed

- **`backend/internal/modules/media/handler/signaling_handler.go`** — `NewSignalingHandler` now takes `jwtSecret`; `CheckUpgrade` optionally validates an end-user access token from `?token=` (primary — a browser cannot set custom headers during a WebSocket handshake, the same constraint that already forced the API key itself onto a query parameter for this route) or an `Authorization: Bearer` header (fallback, for non-browser clients), using the same `extauth/service.JWTService` REST routes already use — not a reimplementation. An absent or invalid token is never an error: the connection proceeds and the participant is recorded as a Guest, exactly as before this existed.
- **`backend/internal/modules/media/sdk/routes/sdk_media_routes.go`** — `jwtSecret` (previously an unused parameter) is now actually passed to `NewSignalingHandler`.
- **`src/media/connection.ts`** — `buildUrl()` now sends `token: this.client.getAccessToken()`. Omitted from the URL entirely when no access token is set (`buildQueryString` skips undefined values), so anonymous/Guest connections are byte-for-byte unchanged.
- **`docs/media.md`** — §9.3's WebSocket Connection URL section now documents `?token=` as a distinct, optional, end-user-identity parameter (separate from `?api_key=`'s project auth) instead of the previous prose which flatly stated no such fallback existed while the example URL just below it already (inconsistently) showed `&token=<jwt>`. New §11.1 documents the `(session_id, user_id)` identity/reconnect-dedup model end to end, including the explicit Guest exception.

### Also fixed (found during this audit, same root-cause class)

- **`DeleteSession` cancel/end collapse** and the **`UpdateVoiceRoom` lost-update race condition** from the two immediately preceding investigations are included in this release's backend changes (see project history) — both are backend-only, no SDK-visible change.

### Compatibility

Fully additive and backward compatible. No REST/WebSocket route, request/response shape, or existing query parameter changed or was removed. Applications that never call `client.auth.signIn()` (or otherwise set an access token) see no behavior change at all — `token` simply never appears in their WebSocket URL, identical to pre-0.2.7 output.

## 0.2.6

Root-cause fix for the Media WebSocket handshake authentication failure reported after 0.2.5. Canonical WebSocket query parameter renamed `key` → `api_key`, backend and SDK now both use it, and the previously-stale `dist/` build has been regenerated.

### Root cause

Two independent things were both true, which is why the previous fix (0.2.5) did not resolve the symptom in the field:

1. **The compiled `dist/` output was stale.** 0.2.5 fixed `src/media/connection.ts` to send `?key=` instead of `?api_key=`, but `dist/` (the artifact actually imported by consuming applications, per `package.json`'s `"main": "dist/index.js"`) was never rebuilt afterward. `dist/src/media/connection.js` still contained the pre-0.2.5 code sending `?api_key=`. This is exactly why a browser's network console could show `api_key=...` in the WebSocket URL even though the TypeScript source had already been corrected — the deployed/imported JavaScript did not match the source.
2. **`?key=` was the wrong name to standardize on in the first place.** The platform already had a second, independent WebSocket endpoint — the Realtime module's `/v1/realtime` — whose own (separately implemented, non-shared) auth code has always read `?api_key=`, never `?key=`. Renaming Media's shared-middleware fallback to `?key=` in 0.2.5 "fixed" the SDK/backend mismatch for Media alone but left Media and Realtime using two different query parameter names for the same category of problem (WebSockets can't set custom headers). That inconsistency was flagged but not resolved in the 0.2.5 report.

### Fixed

- **`backend/internal/modules/extauth/middleware/apikey.go`** — `extractRawKey()` now reads `?api_key=` (was `?key=`). This is shared middleware used by every SDK module, but Media's `/v1/media/signal` is the only route in the entire backend that exercises the query-param fallback in practice (confirmed by enumerating every `websocket.New(...)` registration backend-wide — there are exactly two WebSocket routes, and Realtime's does not use this shared middleware at all). Renaming it is safe for Database/Storage/Notification/Payment/AI/Auth, none of which have a WebSocket route or document `?key=`/`?api_key=` as a valid REST auth method — REST clients everywhere use the `x-api-key` header, unaffected by this change.
- **`src/media/connection.ts`** — `buildUrl()` reverted to send `?api_key=` (matching the backend above, and matching Realtime's existing convention — one canonical name platform-wide instead of two).
- **`dist/` regenerated** via `npm run build` — this is the change that actually fixes the reported symptom for anyone consuming the published package; the source-only fix in 0.2.5 was never shipped in the compiled output.
- `docs/media.md` — every remaining `?key=`/`key: apiKey` occurrence across all per-language SDK integration examples (TypeScript, React, Vue, Angular, React Native, Swift, Kotlin, Flutter, Go, Python) corrected to `api_key`, plus an explicit new callout in §9.3 stating the transport-specific auth split: HTTP REST → `X-API-Key` header, WebSocket → `?api_key=` query parameter, with no `Authorization`/Bearer fallback for project auth on either.
- `docs/database.md` — the shared `MISSING_API_KEY` error description updated to reference `?api_key=` for consistency with the (rarely-exercised outside Media) shared fallback mechanism.

### Compatibility

No public method signatures changed. Any application still on the 0.2.4-or-earlier compiled output, or on a 0.2.5 install that was never rebuilt/republished, needs to upgrade to 0.2.6 (or rebuild) to pick up the working `dist/`.

## 0.2.5

Media module enterprise auth audit — X-API-Key standardization, one critical SDK fix, no breaking changes.

### Fixed

- **`src/media/connection.ts`'s `buildUrl()` sent the API key as `?api_key=` instead of `?key=` when opening the `/v1/media/signal` WebSocket.** The backend's shared API-key middleware (`extauth/middleware/apikey.go`) only recognizes the `x-api-key` header or a `?key=` query parameter for WebSocket upgrades — `?api_key=` is a different endpoint's convention (the Realtime module's bespoke `/v1/realtime/ws` handler) and was never read by `/v1/media/signal`. Every entry point that opens the Media signaling socket — `media.websocket.connect()`, `media.publishers.join()`, `media.subscribers.join()` — went through this single function, so this was a genuine, universal bug: no SDK client could have successfully authenticated a Media WebSocket connection before this fix. `media/events.ts`'s separate connection to `/v1/realtime/ws` (channel-event subscriptions) correctly continues to use `?api_key=`, since that is the Realtime module's own, different endpoint.

### Documentation

- `docs/media.md` corrected 8 places where SDK-facing `/v1/media/...` endpoints (join-token resolution, voice room SDK routes, invitation create/validate/accept, share link create, breakout rooms SDK base path) were documented with `Authorization: Bearer <key>` instead of the actual, enforced `x-api-key` header / `?key=` query param. These examples would not have worked against the real backend — `APIKeyMiddleware` never reads the `Authorization` header. Admin-dashboard-only endpoints (JWT `Authorization: Bearer <jwt>`) were left unchanged; that separation is correct and intentional.
- Fixed the Breakout Rooms "SDK REST API" subsection, which documented a malformed, non-existent base path (`GET /sdk/v1/projects/:projectId/media`) — the real, registered path is `GET /v1/media/sessions/:sessionId/breakout-rooms`, consistent with every other SDK route in the module.

## 0.2.4

Database module transparency audit — no breaking changes, no code changes required.

### Audited (no fix needed)

- Every file in `supersosdk/src/database/` (15 files: `database.ts`, `documents.ts`, `collections.ts`, `queries.ts`, `filters.ts`, `batch.ts`, `transactions.ts`, `references.ts`, `converters.ts`, `pagination.ts`, `types.ts`, `interfaces.ts`, `errors.ts`, `index.ts`) plus the shared transport layer (`src/client/HttpClient.ts`, `src/utils/url.ts`) was read in full and searched for any logic that removes, strips, filters, sanitizes, renames, or whitelists document fields. None was found. Every method that accepts a document payload (`documents.create/set/update/patch`, `batch().create/update/patch`, `transaction()`, `bulkUpsert()`) already typed `data` as `Record<string, unknown>` and forwarded it into the request body untouched; the shared `HttpClient` sends every body through one unmodified `JSON.stringify()` call. The SDK was already a fully transparent transport layer for document data before this release — this audit is a confirmation, following up on the backend's own reserved-field fix (0.2.4's companion change, see docs/database.md's new "Principle 3 — Document Data Transparency").
- Confirmed `apiKey`/`accessToken`/`refreshToken` remain scoped to `HttpClient`'s header-building logic only, entirely separate from any document `data` payload — this release does not touch or weaken that separation.

### Documentation

- docs/database.md: added "Principle 3 — Document Data Transparency" to the Architecture Principles section, formalizing the guarantee this audit confirmed: the SDK never hardcodes timestamp field names, never maintains a whitelist of "known" document fields, and requires no SDK update for applications to send new/future/custom fields. Cross-referenced from the Table of Contents alongside Principles 1 and 2.

## 0.2.3

Payment module (WaafiPay + Stripe) production upgrade audit — no breaking changes.

### Added

- `PaymentResult.providerResponseCode` / `providerErrorCode` / `httpStatus` (`src/payment/responses.ts`) — WaafiPay's own `responseCode`/`errorCode`, verbatim, and the raw HTTP status of the gateway call, now surfaced on every operation that returns a `PaymentResult` (`purchase`, `reversal`, `preauthorize`, `commit`, `cancel`, `hpp.purchase`, `hpp.refund`, `status`). These fields were already being returned by the backend (`dto.PaymentResult.ProviderResponseCode`/`ProviderErrorCode`/`HTTPStatus`, added earlier in this project's WaafiPay-decline forensic work) but were previously dropped by `normalizePaymentResult()` — this is a bug fix that also closes a debugging gap: applications integrating WaafiPay no longer have to fall back to a generic "declined" message to understand *why* a transaction failed.
- Optional trailing `options?: { signal?: AbortSignal }` (exported as `CallOptions` from `src/payment/types.ts`) on every payment and Stripe SDK method that issues an HTTP request — `purchase`, `reversal`, `preauthorize`, `commit`, `cancel`, `status`, `transactions.get`, `gateway.get`, `hpp.purchase`, `hpp.refund`, `stripe.gateway.get`, `stripe.paymentIntents.create/get/capture/cancel`, `stripe.customers.create/get`, `stripe.setupIntents.create`, `stripe.checkout.create`, `stripe.refunds.create`. Lets callers cancel an in-flight payment request (e.g. on component unmount or navigation) using a standard `AbortController`/`AbortSignal`, exactly like a native `fetch()` call. Purely additive — every method continues to work exactly as before when the new parameter is omitted.

### Fixed (documentation only — `docs/payment-gateways/waafipay.md` and `docs/payment-gateways/stripe.md`)

- WaafiPay's SDK route table listed a non-existent `POST /hpp/refund` route; the real, registered route is `POST /refund` (already correct in the SDK's own `hpp.refund()` implementation — only the documentation was stale).
- WaafiPay's "Purchase Request Example" included `merchant_uid`/`api_user_id` request-body fields that the real backend DTO does not accept (they are gateway-level credentials configured once via the Admin Dashboard, not per-request fields), and its response example used a `waafi_transaction_id` field that doesn't exist on the real `PaymentResult` DTO. Both examples now match the real request/response shape, including the new `provider_response_code`/`provider_error_code`/`http_status` fields above.
- WaafiPay's "Save gateway" request/response examples were missing the `currency` field (added to `payment_gateways` earlier in the backend-owned-currency work); Stripe's equivalent admin gateway endpoints had the same gap for `stripe_gateways.currency`. Both are now documented.
- WaafiPay's Health Check was documented as `POST /api/v1/projects/:projectId/payment/gateway/health`; the real registered route is `GET`.
- WaafiPay's Error Codes table used sentinel names (`ErrInvalidRequest`, `ErrGatewayInactive`, `ErrMissingAPICredentials`, `ErrMissingHPPCredentials`, `ErrGatewayAlreadyExists`, `ErrWaafiBadGateway`) that don't exist anywhere in `backend/internal/modules/payment/errors/errors.go`, and mapped some real sentinels to the wrong HTTP status (`ErrGatewayNotActive`/`ErrCredentialsNotSet`/`ErrHPPCredentialsNotSet` were documented as 422; the SDK handler actually returns 503 for these — and `ErrWaafiTimeout` was documented as 502 alongside a non-existent `ErrWaafiBadGateway`, when it is in fact grouped with `ErrWaafiDeclined`/`ErrWaafiCancelled` at 402). The table has been rewritten against the real sentinel list and `handler/sdk_handler.go`'s `mapSDKErr`, and now also documents `ErrInvalidCurrency` (400).
- Stripe's `POST /v1/stripe/payment-intents` request table marked `currency` as required; the backend has resolved it automatically (SDK-supplied → merchant gateway config → `"usd"` default) since the currency-refactor work earlier this session. Marked optional, with the resolution order documented inline.

### Verification

- `npx tsc --noEmit` passes with no errors after every change in this release.
- Full field-by-field cross-reference of `supersosdk/src/payment/` (30 files) against the real backend route tables (`sdk_payment_routes.go` — 10 WaafiPay routes; `sdk_routes.go` — 9 Stripe routes) and DTOs (`payment/dto/dto.go`, `stripe/dto/dto.go`) confirms 1:1 coverage: every documented, SDK-reachable endpoint is implemented, and no implemented method contradicts backend behavior.

## Unreleased

Query Explain — new opt-in diagnostic on the query engine. Package version intentionally left unchanged (`0.2.1`).

### Added

- `DatabaseQuery.explain` / `QueryBuilder.explain()` — sets `explain: true` on `POST /database/query`, triggering a real Postgres `EXPLAIN (ANALYZE, FORMAT JSON)` run server-side. The resolved page's new `.explain` field (`DatabaseQueryExplain`) carries scan type, index used, cost, rows scanned/returned, planning/execution time, the full raw plan, and (when a sequential scan is detected on an uncovered field) a ready-to-submit `recommended_index` suggestion plus `warnings`. See docs/database.md's new "Query Explain" section.
- `DatabasePage.explain` — plumbed through `toPage()` so `database.query()` and `collection().get()` both surface explain diagnostics when requested, not just a raw endpoint call.

Database SDK ↔ backend parity audit — closed every confirmed gap found between `supersosdk/src/database/` and the SDK-facing backend surface (`sdk_routes.go`, `/v1/database/*`). Every route in that surface already had SDK coverage; the gaps were in response completeness and error-class coverage, not missing methods. Package version intentionally left unchanged (`0.2.1`).

### Added

- `QueryBuilder.exists()` / `database.exists(collection, where?)` — the query-based "Mode 2" of `POST /database/exists` (does any document matching these filters exist) had no SDK method at all; only the doc-ID lookup mode (`documents.exists(collection, docId)`) was covered.
- Four new dedicated error classes in `mapDatabaseError()`: `ReservedFieldConflictError` (`RESERVED_FIELD_CONFLICT`), `QueryPatternInvalidError` (`QUERY_PATTERN_INVALID`), `CollectionLimitReachedError` (`COLLECTION_LIMIT_REACHED`), `IndexRequiredError` (`INDEX_REQUIRED`) — previously these four codes fell through to the generic HTTP-status-based classification instead of a named, catchable class.

### Fixed

- `database.count()` / `QueryBuilder.count()` previously discarded `total`, `collection`, and `execution_ms` from the backend's `/database/count` response, returning only `{ count }` even though the backend always sends all four fields (and docs/database.md's own example shows all four). `DatabaseCountResult` now carries the full shape.
- `DatabaseCollection.parent_path` retyped as optional (`parent_path?: string | null`) — the backend omits the field entirely for top-level collections (`omitempty` on a `*string`) rather than sending `null`.

### Documentation

- docs/database.md: removed two references to a `collection.add()` method that has never existed in this SDK (the fluent `collection()` builder has no `.add()`/`.create()` — document creation is `documents.create()`).
- docs/database.md §14: corrected a claim that "SDKs can parse the embedded JSON to create the index automatically" from an `INDEX_REQUIRED` error. Index management is admin/dashboard-only (`/api/v1/projects/:projectId/database/indexes`, admin JWT) — the external-app-facing `/v1/database/*` surface this SDK wraps has no index endpoints, so an application can surface the suggestion to a developer but cannot act on it via this SDK.

Query Engine Phase 2 — new `where` operators. Package version intentionally left unchanged (`0.2.1`) per this task's explicit instruction not to bump `package.json` before the SDK's first publish.

### Added

- Nine new operators added to `WHERE_OPERATORS` (`filters.ts`), usable via the existing `.where(field, op, value)` builder method with no new API surface required: `exists`, `not_exists`, `is_null`, `is_not_null`, `matches_regex`, `text_search`, `has_key`, `has_value`, `json_path`. All nine are genuinely implemented end-to-end on the backend (`query_repository.go`'s `buildFilter`), not just added to the type union — see docs/database.md §11's Where Operators table for exact semantics and examples.
- `exists`/`not_exists`/`is_null`/`is_not_null` take no `value` — the backend ignores whatever is passed for these four.
- Malformed `matches_regex`/`json_path` patterns now return a clean `400 QUERY_PATTERN_INVALID` from the backend instead of a generic 500.

### Explicitly not included in this pass

- `ILIKE`, `NOT_LIKE`, and case-insensitive variants of `starts_with`/`ends_with` were requested but skipped — `contains` already performs case-insensitive substring matching, and adding near-duplicate operators for the other two wasn't judged worth the surface-area increase without a specific use case driving it.

## 0.2.1

Documentation-only clarification pass on the Database module's ID architecture — no behavior changes, no API changes.

### Documented

- `documents.ts`'s module-level JSDoc now states explicitly that this module never generates a document ID (confirmed by direct audit: no `crypto.randomUUID`, `Math.random`, `uuid`, or `nanoid` usage anywhere in `supersosdk/`) and cross-references docs/database.md's new "Architecture Principles" section.
- Clarified that relationships between documents (bookmarks, likes, comments, follows, etc.) should be modeled as their own document with a server-generated ID and a plain field referencing the related document's ID — not by concatenating IDs together (`"user123_post456"`), which this module does not support and which defeats automatic ID generation.
- This release does not change `create()`/`set()`'s signatures or behavior — custom document IDs (passing `docId` explicitly) remain a fully supported, documented feature (docs/database.md §9, §19.7). An audit for this release confirmed there was no actual client-side ID-generation bug to fix; the SDK already deferred entirely to the backend whenever `docId` was omitted.

## 0.2.0

Database module fixes and additions, produced during a full backend/SDK/docs audit of the Database module (`src/database/`). No other module was touched.

### Breaking

- **`database.transaction()` return type changed** from `DatabaseBatchResult` (`{ succeeded, failed, errors[] }`) to `DatabaseTransactionResult` (`{ succeeded }`). This corrects a mismatch introduced when `transaction()` was moved off the best-effort `/database/batch` endpoint onto the genuinely atomic `/database/transactions` endpoint — a transaction either commits completely (only `succeeded` is meaningful) or rolls back entirely and rejects with a `TransactionFailedError`, so `failed`/`errors` never applied. Code reading `.data.failed` or `.data.errors` off a `transaction()` result must be updated to rely on the promise rejecting instead.

### Fixed

- `database.transaction()` now actually calls `POST /database/transactions` (the atomic endpoint). It previously posted to `/database/batch` (the best-effort, partial-failure endpoint), so a "transaction" could partially apply — defeating the point of calling it a transaction.
- `documents.exists()` now calls the dedicated `POST /database/exists` endpoint instead of `get()` + catching `DocumentNotFoundError`. Behavior is unchanged for callers; the previous approach transferred the full document body just to answer a yes/no question and duplicated "not found" handling.
- `count()` (both `database.count()` and `QueryBuilder.count()`) now calls the dedicated `POST /database/count` endpoint instead of `POST /database/query` with `count: true`. The backend executes identical logic either way, so this is not a behavior fix, just alignment with the documented endpoint.

### Added

- `documents.restore(collection, docId)` — `POST .../documents/:docId/restore`, previously routed and documented but missing from the SDK entirely, leaving no way to recover a soft-deleted document short of a raw `fetch` call.
- `batch().toOperations()` — exposes a `BatchBuilder`'s queued operations as a plain array, used internally by the atomic transaction path so operations are only ever queued in one place regardless of which endpoint they're ultimately submitted to.
- `errors.TransactionFailedError` (`409 TRANSACTION_FAILED`) — thrown when `database.transaction()` rolls back.
- `collections.rename(path, newName)` — `PATCH /database/collections/:collection`. This route existed on the backend and in docs/database.md §19.19 with no corresponding SDK method until now.
- `database.bulkUpsert(collection, documents)` — `POST /database/bulk`, a mass-upsert endpoint for up to 500 documents into a single collection with one rules check for the whole batch. Existed on the backend (`SDKBatchHandler.Bulk`) and in docs/database.md §19.15 with no corresponding SDK method until now.

### Corrected

- `filters.ts`'s `WHERE_OPERATORS` no longer lists `exists`, `is_null`, `regex`, or `prefix` — these were never implemented by the query engine and would have failed at request time with `QUERY_OPERATOR_UNKNOWN`. Added `starts_with` and `ends_with`, which the engine has always supported but which were missing from this list.

### Known gaps (not addressed in this release)

- No retry logic and no response caching exist anywhere in the SDK's HTTP transport (`src/client/HttpClient.ts`) — a single request failure or a rate limit response is never automatically retried. This applies to every module, not just Database, and would be a shared-infrastructure change; it is called out here rather than silently fixed because it affects the whole SDK, not just this module.
