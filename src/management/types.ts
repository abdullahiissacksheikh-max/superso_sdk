/** Release-candidate control-plane types. No management capability is implied by a runtime key. */
export type Revision = string;
export type Json = null | boolean | number | string | readonly Json[] | { readonly [key: string]: Json };
export type Expression = boolean | 'public' | 'auth' | 'owner' | { owner_field: string } | { role: { collection: string; field: string; in: readonly string[] } } | { any: readonly Expression[] } | { all: readonly Expression[] };
export type PolicyName = 'users.read' | 'users.create' | 'users.update' | 'users.disable' | 'users.delete' | 'payments.merchant' | 'storage.write' | 'storage.manage' | 'notifications.send' | 'ai.chat' | 'database.manage';
export type Scope = 'default' | string;
export interface CollectionSpec { path: string; name?: string; parent_id?: string;
  /** Explicit one-time metadata adoption at this exact rule head; preserves live/draft, never deploys or resets. */
  adopt_rule_head_revision?: Revision;
}
export interface Collection extends CollectionSpec { id: string; revision: Revision; state: string; rule_scope: string; index_ids: readonly string[]; role_source_references: readonly string[] }
export interface RuleSpec { read: Expression; write: Expression; list?: Expression; create?: Expression; update?: Expression; delete?: Expression }
export interface RuleDraft { scope: Scope; rules: RuleSpec }
export interface Rule extends RuleDraft { head_revision: Revision; draft_revision: Revision | null; live_revision: Revision | null; explicit: boolean; effective_source: string; digest: string }
export type IndexType = 'single_field' | 'composite' | 'unique' | 'text' | 'ttl';
export interface IndexField { field: string; type: 'string' | 'number' | 'boolean' | 'timestamp'; order?: 'asc' | 'desc' }
export interface TtlSpec { state: 'paused' | 'active'; grace_seconds: number; catch_up_through?: string }
export interface IndexSpec { collection_id: string; name: string; index_type: IndexType; fields: readonly IndexField[]; expire_after_seconds?: number; ttl?: TtlSpec }
export interface Index extends IndexSpec { id: string; revision: Revision; definition_fingerprint: string; implementation_state: string; state: string; generation: Revision; physical_verified: boolean; status: string; constraint_enforced: boolean; safe_error?: string; operation_id?: string; failure_code?: string; supported_query_signatures: readonly Json[] }
export interface IndexStatus { generation: Revision; state: string; status: string; physical_verified: boolean; constraint_enforced: boolean; last_heartbeat?: string; safe_error?: string; ttl?: Json }
export interface Policy { name: PolicyName; expression: Expression; explicit: boolean; effective_default: Expression; revision: Revision }
export type EnforcementMode = 'report_only' | 'enforced';
export interface EnforcementSpec { services: { notifications?: EnforcementMode; storage?: EnforcementMode; ai?: EnforcementMode }; coverage_evidence_ids?: readonly string[] }
export interface Enforcement extends EnforcementSpec {
  revision: Revision;
  /** UTC timestamps for stored modes. An implicit default has a null entry. Older Core versions omit this map. */
  service_updated_at?: Readonly<Partial<Record<keyof EnforcementSpec['services'], string | null>>>;
}
export interface WouldDenyBucket { service: string; policy: PolicyName; count: number; day: string; coverage?: Json }
export interface WouldDenySummary { totals: readonly Json[]; coverage: Json }
/** Representation returned by the Core evidence summary read. */
export interface ObservedWouldDenySummary extends WouldDenySummary {
  from: string;
  to: string;
  project_revision: Revision;
  totals: readonly { readonly policy: PolicyName; readonly count: number }[];
  coverage: {
    readonly best_effort: boolean;
    readonly request_logs: boolean;
    readonly tested_flows: readonly string[];
    readonly limitations: readonly string[];
  };
}
export interface Configuration { readonly observed?: Json; schema: 'superso.infrastructure/v1'; project_id: string; base_url: string; baseline?: { project_revision: Revision; digest: string }; collections?: readonly CollectionSpec[]; rules?: readonly (RuleDraft & { deploy?: boolean })[]; indexes?: readonly IndexSpec[]; policies?: readonly { name: PolicyName; expression: Expression }[]; enforcement?: EnforcementSpec; deletions?: readonly { resource_type: string; id: string; expected_revision: Revision; reason: string; confirmation_name: string }[] }
export interface Validation { valid: boolean; normalized?: Json; digest?: string; project_revision: Revision; errors: readonly { path: string; code: string }[]; warnings: readonly { path: string; code: string }[]; dependencies: readonly Json[] }
export interface CommandRequest { id?: string; expected_revision?: Revision; dependencies?: readonly string[]; method: 'POST' | 'PUT' | 'PATCH' | 'DELETE'; route: string; spec?: Json }
/** Fresh cleanup-only recovery plan; never implicitly replays the prior commands. */
export interface RecoveryPlanRequest { base_revision: Revision; recovery_operation_id: string; configuration?: never; commands?: never }
export type PlanRequest = { configuration: Configuration; commands?: never; base_revision: Revision; recovery_operation_id?: never } | { commands: readonly CommandRequest[]; configuration?: never; base_revision: Revision; recovery_operation_id?: never } | RecoveryPlanRequest;
/** Physical progress is separate from operation state; staged/activated is not success. */
export type OperationPhase = 'staged' | 'activated' | 'retired' | 'recovered';
export interface Plan { id: string; digest: string; project_id: string; base_revision: Revision; expires_at: string; commands: readonly Json[]; impact: Json; status: string; recovery_operation_id?: string }
export interface Approval { id: string; plan_id: string; digest: string; actor: string; approved_scopes: readonly string[]; expires_at: string; receipt_id: string }
export interface ApprovalStatus { status: string; approval?: Approval }
export interface Operation { phase?: OperationPhase; id?: string; operation_id?: string; plan_id: string; project_revision: Revision; state?: 'queued' | 'running' | 'succeeded' | 'failed' | 'cancel_requested' | 'cancelled' | 'recovery_required'; status_url?: string; steps?: readonly Json[]; residual_resources?: readonly Json[]; started_at?: string; completed_at?: string }
export interface Verification { converged: boolean; expected_digest: string; actual_digest: string; drift: readonly Json[]; runtime_evidence: readonly Json[]; limitations: readonly string[] }
export interface Discovery { project_id: string; project_revision: Revision; capabilities: Json; schema_version?: string }
export interface Page<T> { items: readonly T[]; next_cursor: string | null; project_revision: Revision; coverage?: Json }
export interface ManagementResult<T> { data: T; etag?: string; requestId?: string; status: number }
export interface ReadOptions { signal?: AbortSignal; ifNoneMatch?: string }
export interface PageQuery { cursor?: string; limit?: number }
export interface CollectionQuery extends PageQuery { path?: string; parent_id?: string; state?: string }
export interface RuleQuery extends PageQuery { scope?: string }
export interface IndexQuery extends PageQuery { collection_id?: string; state?: string }
export interface EvidenceQuery extends PageQuery { from?: string; to?: string; service?: string; policy?: PolicyName }
export interface AuditQuery extends PageQuery { from?: string; to?: string; actor?: string; resource?: string }
export interface DomainQuery { domains?: string }
/** Required exact plan/approval preconditions for every resource mutation. */
export interface MutationOptions { planId: string; approvalId: string; idempotencyKey: string; ifMatch?: string; ifNoneMatch?: '*'; signal?: AbortSignal }
export interface ApplyOptions { idempotencyKey: string; ifMatch: string; signal?: AbortSignal }
export interface WorkflowOptions { idempotencyKey?: string; ifMatch?: string; signal?: AbortSignal }
export interface ManagementCredential { accessToken: string; projectId: string; expiresAt?: string }
export type CredentialProvider = () => ManagementCredential | Promise<ManagementCredential>;
export interface AuthorizationRequest { requested_scopes: readonly string[]; client_label: string; code_challenge: string }
export interface DeviceAuthorization { authorization_id: string; device_code: string; user_code: string; verification_uri: string; expires_at: string; interval: number }
export type TokenRequest = { grant_type: 'device'; device_code: string; code_verifier: string } | { grant_type: 'client_credentials'; principal_id: string; client_secret: string; scopes: readonly string[] };
export interface ManagementToken { access_token: string; token_type: 'Bearer'; expires_at: string; project_id: string; scopes: readonly string[] }
