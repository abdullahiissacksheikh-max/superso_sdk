# supersosdk

Official unified TypeScript SDK for **Superso Core** — one client, one configuration, one HTTP layer for every Superso service: Auth, Database, Storage, Realtime, Media, Notifications, Payment, and AI.

Modeled after SDKs like Firebase, Supabase, Appwrite, Clerk, and Stripe: configure Superso once, then call any service through a single object.

New project API keys start with `superso_dev_` or `superso_live_`. Keys issued earlier with `sp_test_` or `sp_live_` keep working; the prefix is never proof of environment or authority.

## Installation

```bash
npm install supersosdk
```

The source tree currently contains an **unpublished 0.5.2 candidate**. The package registry installation above remains the published version until the owner releases the candidate. See the Auth vNext migration notes below before using this checkout against a local upgraded backend.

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

`auth.users.*` now needs a separate project key carrying exact `users:admin` plus the matching action permission. That key belongs on a trusted server only. Existing web or mobile applications calling these methods must move those calls to a server endpoint and rotate any client-exposed administration key before the backend upgrade. A public client key remains project-scoped and permission-checked; it must not be treated as confidential.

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
| `superso.notification` | Implements every endpoint documented in `docs/notification.md` (send, broadcast, trigger, in-app inbox, templates, schedules, queue, devices, preferences, providers, analytics). Events (`createEvent`/`updateEvent`/`deleteEvent`/`listEvents`/`getEvent`/`mapTemplates`/`updateStatus`/`getEventHistory`/`triggerEvent`) are flat, Event-suffixed methods — not a `.events` submodule — matching how `trigger`/`send`/`broadcast` are exposed. Template mapping is optional at creation; only `trigger()`/`triggerEvent()` requires at least one mapping to exist. |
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

Part of the unpublished 0.5.2 candidate; needs a backend with the OAuth start/complete endpoints, and your `redirectUri` on the project's allowlist.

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

## Status

This package ships the shared client/config/errors/types layer plus fully wired `auth`, `database`, `realtime`, `notification`, `storage`, `media`, `ai`, and `payment` modules — every module originally scaffolded is now implemented against its documented, backend-confirmed surface.
