# supersosdk

**Unpublished 0.8.0 candidate.** Test with the paired local archive and matching backend. The installation instructions below target the published runtime until release. See CHANGELOG.md for Media request changes, Functions and resumable uploads.


Official unified TypeScript SDK for **Superso Core** — one client, one configuration, one HTTP layer for every Superso service: Auth, Database, Storage, Realtime, Media, Notifications, Payment, and AI.

Modeled after SDKs like Firebase, Supabase, Appwrite, Clerk, and Stripe: configure Superso once, then call any service through a single object.

New project API keys start with `superso_dev_` or `superso_live_`. Keys issued earlier with `sp_test_` or `sp_live_` keep working; the prefix is never proof of environment or authority.


> **Availability on superso.live for 0.8.0:** Auth, Database and Realtime were exercised against `https://api.superso.live` with a pre-release candidate; final acceptance on this release candidate is recorded in the release manifest. Notifications, Payments and AI keep their 0.7.0 behaviour. The 0.8.0 Storage additions need a storage provider configured for the project. The management entrypoint is for trusted developer tooling only, never for applications, and its end-to-end use against superso.live is not yet verified. **Functions are NOT available on superso.live**: the methods are included, but calls fail until a later platform release. **Media is NOT available on superso.live** (calls, SFU rooms, recording, RTMP/SIP ingest, live HLS, Media AI jobs, encrypted media): it is a separate future milestone. Some Media control routes respond with authentication, but transport, recording and processing do not work. Do not build production features on Functions or Media yet. This notice describes superso.live only; it makes no claim that Functions or Media work on self-hosted deployments.

## Installation

```bash
npm install supersosdk
```

Use one client with the versioned base URL (`https://api.superso.live/v1`) for every module, payments included. Since 0.6.0 a base without the version segment throws `ConfigurationError`. See the [changelog](CHANGELOG.md) for the 0.7.0 notification additions, the 0.6.0 breaking changes and migration notes, 0.5.3 fixes and the 0.5.4 payment additions (trusted order amounts, idempotency keys, server-only refunds).

### Auth vNext candidate migration

The existing authentication routes and response envelope remain unchanged. Project-defined metadata is optional on `auth.register`, `auth.phone.login` for first-time phone accounts, and `auth.profile.update`; unknown or privileged fields are rejected by the server. Phone-only users can add an email with `auth.email.change({ new_email })` after a recent sign-in, then `auth.email.confirmChange({ new_email, code })`. Password accounts must continue to send their current password in the change request. A linked phone uses the existing `auth.phone.change` and `confirmChange` OTP flow.

```typescript
await superso.auth.register({ email, password, name, metadata: { grade: 4 } });
await superso.auth.profile.update({ metadata: { grade: 5 } });
try {
  await superso.auth.phone.sendOTP({ phone, purpose: 'phone_login' });
} catch (error) {
  // RateLimitError exposes backendCode and retryAfterSeconds when supplied.
}
```

`auth.users.*` (`list`, `get`, `create`, `update`, `delete`, `disable`, `enable`) is allowed for either a signed-in app admin whom the project's policy for that action allows (`users.read`, `users.create`, `users.update`, `users.disable`, `users.delete`; all deny by default — e.g. a role kept in the project's own write-protected role collection), or a trusted server key (or a legacy key with exact `users:admin`) used only on your server. Never put a trusted or `users:admin` key in a web or mobile app, and never expect a public key alone to administer users. A denial is `PolicyDeniedError` (`err.policy` names the policy); acting on your own account (update/disable/delete) is 409.

```typescript
// Signed-in app admin (users.create policy) or a trusted server key:
await superso.auth.users.create({ email: "new@example.com", fullName: "New User", metadata: { team: "ops" } });
```

The signed-in user's own devices: `superso.auth.devices.list()`, `.trust(id)`, `.untrust(id)` (access token required).

## Initialization

```typescript
import { Superso } from "supersosdk";

const superso = new Superso({
  baseUrl: "https://api.superso.live/v1",
  apiKey: "superso_dev_xxxxxxxxx",
});
```

`baseUrl` and `apiKey` are configured once at construction. Every module (`auth`, `database`, `storage`, `realtime`, `media`, `notification`, `payment`, `ai`) shares that same configuration and HTTP client — no module builds its own headers or URLs, and applications never hardcode or concatenate endpoint paths themselves.

## Configuration

The SDK does not choose a default host. Use the production example above after the hosted API is deployed and verified, or pass your local or self-hosted endpoint explicitly. Keep the SDK prefix `/v1`; `/api/v1` is the dashboard API prefix.

Realtime subscriptions, storage realtime, and media events derive `wss://api.superso.live/v1/realtime` from the HTTPS base URL. Media signaling derives `wss://api.superso.live/v1/media/signal`. Local HTTP bases still use `ws://`, and custom hosts are preserved.

| Option | Required | Description |
|---|---|---|
| `baseUrl` | yes | Explicit SDK base URL. Use `https://api.superso.live/v1` for the hosted production deployment, `http://localhost:8080/v1` for local development, or your own deployment’s SDK URL. |
| `apiKey` | no | Project API key, sent automatically as `x-api-key` on every request. |
| `accessToken` | no | Initial access token (JWT), sent automatically as `Authorization: Bearer <token>`. |
| `defaultHeaders` | no | Extra headers merged into every request. |
| `timeoutMs` | no | Per-request timeout in milliseconds. Defaults to `30000`. |
| `allowUnversionedBaseUrl` | no | Only for a reverse proxy that adds the API version itself: accept a `baseUrl` without `/v1` and use it exactly as given. Defaults to `false` (an unversioned base throws `ConfigurationError`). |

### Token management

```typescript
superso.setAccessToken(accessToken); // attach a JWT to all future requests
superso.getAccessToken();            // read the currently stored token
superso.clearAccessToken();          // e.g. on logout
```

## Basic usage

```typescript
// Register + log in (Auth module — implements docs/auth.md)
const { data } = await superso.auth.login({ email, password });
superso.setAccessToken(data.access_token);

const me = await superso.auth.me();
```

## Modules

| Module | Status |
|---|---|
| `superso.auth` | Implements every endpoint documented in `docs/auth.md` (register, login, logout, refresh, profile, email/phone auth, Google/Facebook OAuth, user management). |
| `superso.database` | Implements every endpoint documented in `docs/database.md` (collections, documents, query engine, batch writes). |
| `superso.storage` | Implements every `X-API-Key`-authenticated endpoint documented in `docs/storage.md`'s SDK API (buckets, file upload/list/get/delete, chunked upload sessions, realtime file events). `file.update()`, `tokens`, `providers`, `usage`, `logs`, and `webhooks` are Admin-Dashboard-JWT-only in the current backend and are not exposed here. |
| `superso.realtime` | Implements every endpoint and WebSocket protocol frame documented in `docs/realtime.md` (connection lifecycle, channels, presence, broadcast, database event bridge). |
| `superso.media` | The full SDK surface of the Media Engine contract v0.4.0 (`/v1/media`, see `docs/internal/MEDIA_CANONICAL_CONTRACT.md`): sessions (incl. `update`, `join`, participant reads), participant leave/media-state, voice rooms (incl. update, transfer-host, join and host actions), host moderation, Permission Engine self-service + permission requests/audit, waiting room, breakout rooms, speaker queue, attendance, active speakers, telemetry, usage/overview/settings, WebRTC signaling with participant tokens and contract reconnect rules (`media.websocket`/`media.publishers`/`media.subscribers`), and typed realtime events equal to the backend's canonical event list (`media.events`). Errors expose the backend `MEDIA_*` code (`err.code`). |
| `superso.notification` | Implements every endpoint documented in `docs/notification.md` (send, broadcast, trigger, in-app inbox, templates, schedules, queue incl. `queue.retry()`, devices, preferences incl. `categories()`/`languages()`/`preview()`, channels (`channels.list()`/`get()`), providers, analytics). Events (`createEvent`/`updateEvent`/`deleteEvent`/`listEvents`/`getEvent`/`mapTemplates`/`updateStatus`/`getEventHistory`/`getEventTemplates`/`testEvent`/`triggerEvent`) are flat, Event-suffixed methods — not a `.events` submodule — matching how `trigger`/`send`/`broadcast` are exposed. Template mapping is optional at creation; only `trigger()`/`triggerEvent()` requires at least one mapping to exist. |
| `superso.payment` | Multi-gateway: WaafiPay (`docs/payment-gateways/waafipay.md`) and Stripe (`docs/payment-gateways/stripe.md`) coexist under one `payment` module, both `X-API-Key`-authenticated. **WaafiPay:** `payment.gateway.get()`, `payment.purchase()`, `payment.reversal()`, `payment.preauthorize()`, `payment.commit()`, `payment.cancel()`, `payment.status()`, `payment.transaction()`/`payment.transactions.get()`, `payment.hpp.purchase()`, `payment.hpp.refund()`. **Stripe** (`payment.stripe`): `gateway.get()`, `paymentIntents.create()/get()/capture()/cancel()`, `customers.create()/get()`, `setupIntents.create()`, `checkout.create()`, `refunds.create()`, and a pure client-side `polling.wait()/status()/watch()` built on `paymentIntents.get()` (this backend uses polling, not webhooks, for Stripe confirmation). The public API is gateway-agnostic so further gateways (PayPal, M-Pesa, Razorpay) can plug in without breaking it. Admin-Dashboard-JWT-only or non-existent endpoints — WaafiPay's `gateway.health()`/`health()`, `transactions.list()`, `analytics()`, `logs()`, `webhooks`; Stripe's `customers.list()`, `checkout.get()`, `analytics()`, `logs()` — are documented and intentionally omitted at each submodule. |
| `superso.ai` | Implements the SDK's one real endpoint documented in `docs/ai.md`: `ai.chat()`/`ai.chat.create()`/`ai.chat.complete()` (`POST /v1/ai/chat`), plus a pure client-side `ai.chat.session()` for multi-turn history, and `ai.providers`/`ai.models` as static, doc-sourced reference lookups (no live endpoint exists for either). `usage`, `analytics`, `logs`, `limits`, and `settings` are Admin-JWT-dashboard-only (or, for settings, not a real backend route at all) and are not exposed here. |

## Architecture

```
supersosdk/
  package.json
  tsconfig.json
  README.md
  index.ts          # Superso class — exposes every module
  src/
    client/          # Shared HttpClient — the only place requests are made
    config/          # SupersoConfig — the only place baseUrl/apiKey/headers live
    auth/             database/        storage/        realtime/
    media/            notification/    payment/         ai/
    types/           # Shared ApiResponse<T>, Pagination, RequestOptions, etc.
    errors/          # Shared SupersoError hierarchy
    interfaces/      # SdkModule contract every service module implements
    utils/           # Shared URL/query-string helpers
```

Design rules every module follows:

- No circular imports between modules.
- No duplicated HTTP logic, headers, URL building, API key handling, Authorization logic, or error handling — everything routes through the shared `HttpClient` and `SupersoConfig`.
- Every module implements the `SdkModule` interface and receives only the shared `HttpClient`.

## OAuth (Google, Facebook)

Available since 0.5.2; needs your `redirectUri` on the project's allowlist.

```typescript
import { createPkcePair } from "supersosdk";

// 1. Start, and keep the verifier on this device.
const { code_verifier, code_challenge } = await createPkcePair();
const { data } = await superso.auth.google.start({ redirect_uri: redirectUri, code_challenge });
sessionStorage.setItem("pkce_verifier", code_verifier);
window.location.assign(data.authorization_url);

// 2. On the redirect page: ?code=...&provider=google, or ?error=<code>.
const params = new URLSearchParams(window.location.search);
const code = params.get("code");
const verifier = sessionStorage.getItem("pkce_verifier");
if (code && verifier) {
  sessionStorage.removeItem("pkce_verifier");
  await superso.auth.google.complete({ code, code_verifier: verifier }); // tokens are stored
}
```

`superso.auth.facebook` works the same way. Neither call is retried automatically. `signIn()` is deprecated: the URL it returns cannot work.

## Error handling

All modules throw the same error hierarchy from `src/errors`:

```typescript
import { ValidationError, AuthenticationError, PermissionError, NetworkError, ServerError } from "supersosdk";

try {
  await superso.auth.login({ email, password });
} catch (err) {
  if (err instanceof AuthenticationError) {
    // invalid credentials
  }
}
```

Authorization failures are typed the same way in every module (all keep `err.status` and `err.backendCode`):

| Error | When | Extends |
|---|---|---|
| `PolicyDeniedError` | 403 `POLICY_DENIED` — the project's policy does not allow the signed-in user; `err.policy` names it (e.g. `users.create`, `notifications.send`, `database.manage`) | `PermissionError` |
| `TrustedKeyRequiredError` | 403 `TRUSTED_KEY_REQUIRED` — the caller lacks server-side authority: listing every user's inbox needs a trusted server key; payment refund/reversal/commit/cancel and Stripe capture/cancel/refund accept a trusted server key, a `payments:server` key, or a signed-in user allowed by the `payments.merchant` policy | `PermissionError` |
| `UserTokenRequiredError` | 401 `MISSING_ACCESS_TOKEN` — sign the user in first | `AuthenticationError` |

`AuthorizationErrorCodes` lists these plus `POLICY_UNAVAILABLE` (503, fail closed — retry later), `ROLE_SOURCE_NOT_PROTECTED` (422), `ROLE_SOURCE_IN_USE` (409), `FORBIDDEN_USER` (403, inbox `user_id` of another user) and `USER_ID_REQUIRED` (400).

`isAuthorizationPolicyError(err)` returns `true` exactly for `PolicyDeniedError`, `TrustedKeyRequiredError`, `UserTokenRequiredError`, and any `SupersoError` whose `backendCode` is `POLICY_UNAVAILABLE` (503, a `ServerError`); it returns `false` for everything else, including plain 401/403s and `FORBIDDEN_USER`, `USER_ID_REQUIRED` and `ROLE_SOURCE_*`. The notification, storage, AI and payment modules rethrow these four unchanged; all other errors keep their module error classes.

### Differences from the Flutter SDK

Intentional parity difference: a plain 403 that is not one of the typed errors above (e.g. `FORBIDDEN_USER` from the inbox) is wrapped in the module's error class in JS (`InboxError`, with `status` 403 and `backendCode` `FORBIDDEN_USER`), whereas the Flutter SDK rethrows it as `PermissionError`. Check `err.status` / `err.backendCode` for portable handling.

### Notification inbox ownership

With a signed-in user the backend takes the inbox owner from the access token, so `user_id` is optional in every `notification.inbox` method (`list`, `count`, `readAll()`, `archiveAll()`, `deleteAll()`, …) and is sent only when you pass it. Another user's id is rejected with `FORBIDDEN_USER`. Only a trusted server key may act on an explicit `user_id` without a token or list every user's inbox (`listAll()`).

Preferences and devices follow the same rule (backend behaviour, SDK 0.7.0): with a signed-in user the user id comes from the token, so `user_id` is optional and sent only when given in `preferences.get()` / `update()` / `reset()` / `categories()` / `preview()` and `devices.register()` / `list()`. A different `user_id` → 403 `FORBIDDEN_USER` (a `ProviderError` with that `backendCode`), even in report-only projects. Reading another user's preferences/devices requires a trusted server key without a user token. `preferences.list()` / `listAll()` are project-wide listings for a trusted server key (`TrustedKeyRequiredError` otherwise); with a user token use `preferences.get()`. Payments: a public key without a user token gets 404 for a user's payment. `queue.retry()` and `testEvent()` are server-side operations (`notifications.send` policy or a trusted server key); `testEvent()` really delivers unless you pass `dry_run: true`.

The backend compatibility aliases `PUT /events/:id`, `PUT /events/:id/templates`, `GET /inbox/users/:userId` and `GET /preferences/users/:userId` are intentionally not exposed: the SDK already calls the equivalent `PATCH` / `?user_id=` routes.

## Status

This package ships the shared client/config/errors/types layer plus `auth`, `database`, `realtime`, `notification`, `storage`, `media`, `ai`, and `payment` modules — every module originally scaffolded is now implemented against its documented, backend-confirmed surface. Implemented in the SDK does not mean available on superso.live: Media and Functions are NOT available there (see the availability notice above).

## Functions (included in 0.8.0, NOT available on superso.live)

Functions are not available on superso.live yet: calls fail until a later platform release. The package exposes only application runtime operations. Configure `baseUrl` as `https://api.superso.live/v1` (or an authorized nonproduction URL), `apiKey` from `SUPERSO_API_KEY`, and the current application access token. Existing keys do not automatically gain Functions scopes: invocation/cancellation require the exact `functions:invoke` scope and legacy write permission; status/results require `functions:read-execution` and legacy read permission. Function policy, project ancestry and current application subject still apply.

```ts
const call = await superso.functions.invoke<{hello: string}>(functionId,
  {name: 'Ada'}, {idempotencyKey: crypto.randomUUID()});
if (call.data.kind === 'completed') {
  if (call.data.result.state === 'succeeded') console.log(call.data.result.output);
} else {
  const status = await superso.functions.getExecution(call.data.execution.id);
  // Poll with bounded backoff; getResult returns 409 until terminal.
}
const accepted = await superso.functions.invokeAsync(functionId, null,
  {idempotencyKey: crypto.randomUUID()});
await superso.functions.cancelExecution(accepted.data.execution.id, 'user canceled',
  {idempotencyKey: crypto.randomUUID()});
```

`getResult<T>(executionId)` returns a success with output (including null), or a terminal failure with safe error data. HTTP errors remain `SupersoError`; inspect `status` and `backendCode` (`RESULT_NOT_READY` at 409, `RESULT_EXPIRED` at 410). A generic output type expresses the caller's expectation and does not validate application JSON. An aborted HTTP wait does not stop an admitted execution. Reuse the same idempotency key and input after an uncertain transport outcome. The SDK never generates a replacement key or automatically repeats invocation. No runtime language is advertised as qualified by SDK compilation.

These methods are included for future use; not available on superso.live.

## Infrastructure management from trusted Node tooling (0.8.0)

The `supersosdk/management` entrypoint is new in 0.8.0 (not in 0.7.0). It is for trusted developer tooling only. End-to-end use against superso.live has not yet been verified for this release.

The application still uses its ordinary `Superso` client with `SUPERSO_BASE_URL` and `SUPERSO_API_KEY`. Infrastructure tooling imports `SupersoManagement` from `supersosdk/management` separately. It needs an explicit project and a caller-supplied credential provider returning authorized, short-lived, project-bound management credentials. An application key, app-user token, application-admin role or trusted runtime key is not management authorization. Never embed management credentials in browser/mobile/desktop applications, persist them in generated config, or log provider results. The client refuses browser use; Core enforces authority independently.

[Source-only example helpers](examples/management.ts) perform no network request on import. They are local examples, not extra SDK methods:

1. Obtain authorized developer access through the official management authorization flow (`authorization.start` / `authorization.complete`) and existing owner confirmation, or a separately authorized supported CI grant. Supply it through `credentialProvider`; no default secret or implicit owner-session fallback is provided.
2. Pull configuration, retain its baseline and exported `base_url`, edit the desired infrastructure, then explicitly call `prepareConfiguration`. Validation and planning do not deploy anything. A stale baseline must produce a conflict for review; do not silently rebase dashboard changes. Keep read-only `observed` metadata as observation, not authority.
3. Inspect the returned plan ID, digest, commands and impact. Open `ownerConfirmationPath(projectId, plan.id)` on the matching candidate dashboard. Only that separate owner flow records approval. `readOwnerApproval` only reads; SDK `configuration.approve` redeems an already confirmed receipt and cannot create owner consent.
4. After a separate apply decision, call `applyConfirmedPlan` with the matching unexpired approval and a **caller-retained UUID**. Core enforces plan/approval/project CAS. Keep the same UUID if the response is uncertain; do not generate a replacement key or automatically retry apply. A failed response does not establish that nothing was queued.
5. Explicitly observe the operation. HTTP acceptance and phases `staged`/`activated` are not completion. Inspect the terminal state, steps and residual resources. Physical builds must also reach their verified final phase and index status; `physical_verified` and unique `constraint_enforced` are separate facts. An unknown state is not success.
6. If recovery is required, inspect the existing operation first, then explicitly prepare a **fresh cleanup-only** plan with `prepareCleanup`. It contains only `base_revision` and `recovery_operation_id`; obtain new owner approval and apply separately. It never replays the old commands. Cancellation is best effort, not rollback, and cancelled index definitions can remain reserved until a separately approved deletion or rebuild.

Collection restoration has a **two-plan index boundary**: prepare/approve/apply a restore-only plan and observe success first. Restore initializes deny-live rules; it does not reopen application access or rebuild indexes. Pull a fresh baseline, then separately prepare/approve/apply the required index plan. Reopening access requires explicit later rule deployment. Combining restore with an index change on the restored collection/descendants is rejected with `COLLECTION_RESTORE_REQUIRES_SEPARATE_PLAN`. The example never chains these approvals or actions automatically.

`readFilteredAudit` uses official `audit.list`: `from`/`to` are RFC3339 instants with half-open `[from,to)` semantics and at most 30 days; `actor` is an exact actor UUID; `resource` is an exact canonical command route such as `/database/indexes`, **not** a collection name, generated resource-ID lookup or prefix. Keep the same filters and limit when reusing a cursor. Audit records are evidence, not permission or runtime verification. No provider calls, Production access, publication or live application acceptance are demonstrated by this source example.

## Signed Media membership in 0.8.0

Use `media.e2ee.listKeys` to obtain the latest key and optional `membership` proof. Pin the raw 32-byte Ed25519 issuer through an independent trusted channel. Pass the listed row, issuer and expected project, session, participant and epoch to `verifyMediaMembership`. Supply the expected values from trusted application state. Reject an absent, expired or mismatched proof when signed membership is required. Refresh the listing before the 30-second lifetime expires and require a fresh proof on membership changes. Keep clocks synchronized. Bind device identity and key possession separately and rotate frame keys when the participant set changes.
