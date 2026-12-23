import { ManagementTransport, segment, uuid } from './transport.js';
import type { ManagementOptions } from './transport.js';
import type * as T from './types.js';
import { ManagementValidationError } from './errors.js';
const id = (value: string) => segment(uuid(value));
const scope = (value: T.Scope) => value === 'default' ? value : id(value);
function collectionSpec(spec: T.CollectionSpec): T.CollectionSpec {
  const value = spec.adopt_rule_head_revision;
  if (value !== undefined && (typeof value !== 'string' || /^[1-9][0-9]*$/.exec(value)?.[0] !== value || value.length > 19 || (value.length === 19 && value > '9223372036854775807'))) throw new ManagementValidationError('Adoption requires a positive canonical rule-head revision string.', 'VALIDATION_FAILED');
  return spec;
}

export class ManagementCollections {
  constructor(private readonly transport: ManagementTransport) {}
  list(query: T.CollectionQuery = {}, options?: T.ReadOptions) { return this.transport.request<T.Page<T.Collection>>('GET', '/database/collections', undefined, query, options); }
  get(resourceId: string, options?: T.ReadOptions) { return this.transport.request<T.Collection>('GET', `/database/collections/${id(resourceId)}`, undefined, undefined, options); }
  async exists(path: string, options?: T.ReadOptions): Promise<boolean> { const page = await this.list({ path }, options); return page.data.items.some(item => item.path === path); }
  validate(spec: T.CollectionSpec) { return this.transport.request<T.Validation>('POST', '/database/collections/validate', collectionSpec(spec)); }
  create(spec: T.CollectionSpec, options: T.MutationOptions) { return this.transport.request<T.Operation>('POST', '/database/collections', collectionSpec(spec), undefined, options); }
  delete(resourceId: string, spec: { mode: 'soft_delete'; confirmation_name: string }, options: T.MutationOptions) { return this.transport.request<T.Operation>('DELETE', `/database/collections/${id(resourceId)}`, spec, undefined, options); }
  restore(resourceId: string, spec: { tombstone_revision: T.Revision }, options: T.MutationOptions) { return this.transport.request<T.Operation>('POST', `/database/collections/${id(resourceId)}/restore`, spec, undefined, options); }
}
export class ManagementRules {
  constructor(private readonly transport: ManagementTransport) {}
  list(query: T.RuleQuery = {}, options?: T.ReadOptions) { return this.transport.request<T.Page<T.Rule>>('GET', '/database/rules', undefined, query, options); }
  get(ruleScope: T.Scope, query: { revision?: T.Revision } = {}, options?: T.ReadOptions) { return this.transport.request<T.Rule>('GET', `/database/rules/${scope(ruleScope)}`, undefined, query, options); }
  validate(draft: T.RuleDraft & { configuration?: T.Configuration }) { return this.transport.request<T.Validation>('POST', '/database/rules/validate', draft); }
  create(draft: T.RuleDraft, options: T.MutationOptions) { return this.transport.request<T.Operation>('POST', '/database/rules', draft, undefined, options); }
  update(ruleScope: T.Scope, rules: T.RuleSpec, options: T.MutationOptions) { return this.saveDraft(ruleScope, rules, options); }
  saveDraft(ruleScope: T.Scope, rules: T.RuleSpec, options: T.MutationOptions) { return this.transport.request<T.Operation>('PUT', `/database/rules/${scope(ruleScope)}/draft`, { rules }, undefined, options); }
  deploy(ruleScope: T.Scope, draftRevision: T.Revision, options: T.MutationOptions) { return this.transport.request<T.Operation>('POST', `/database/rules/${scope(ruleScope)}/deploy`, { draft_revision: draftRevision }, undefined, options); }
  delete(ruleScope: T.Scope, options: T.MutationOptions) { return this.transport.request<T.Operation>('DELETE', `/database/rules/${scope(ruleScope)}`, undefined, undefined, options); }
  history(ruleScope: T.Scope, query: T.PageQuery = {}, options?: T.ReadOptions) { return this.transport.request<T.Page<T.Json>>('GET', `/database/rules/${scope(ruleScope)}/history`, undefined, query, options); }
  rollback(ruleScope: T.Scope, targetRevision: T.Revision, options: T.MutationOptions) { return this.transport.request<T.Operation>('POST', `/database/rules/${scope(ruleScope)}/rollback`, { target_revision: targetRevision }, undefined, options); }
}
export class ManagementIndexes {
  constructor(private readonly transport: ManagementTransport) {}
  list(query: T.IndexQuery = {}, options?: T.ReadOptions) { return this.transport.request<T.Page<T.Index>>('GET', '/database/indexes', undefined, query, options); }
  get(resourceId: string, options?: T.ReadOptions) { return this.transport.request<T.Index>('GET', `/database/indexes/${id(resourceId)}`, undefined, undefined, options); }
  validate(spec: T.IndexSpec) { return this.transport.request<T.Validation>('POST', '/database/indexes/validate', spec); }
  create(spec: T.IndexSpec, options: T.MutationOptions) { return this.transport.request<T.Operation>('POST', '/database/indexes', spec, undefined, options); }
  delete(resourceId: string, options: T.MutationOptions) { return this.transport.request<T.Operation>('DELETE', `/database/indexes/${id(resourceId)}`, undefined, undefined, options); }
  updateTtl(resourceId: string, spec: T.TtlSpec, options: T.MutationOptions) { return this.transport.request<T.Operation>('PATCH', `/database/indexes/${id(resourceId)}/ttl`, spec, undefined, options); }
  status(resourceId: string, options?: T.ReadOptions) { return this.transport.request<T.IndexStatus>('GET', `/database/indexes/${id(resourceId)}/status`, undefined, undefined, options); }
  rebuild(resourceId: string, generation: T.Revision, options: T.MutationOptions) { return this.transport.request<T.Operation>('POST', `/database/indexes/${id(resourceId)}/rebuild`, { expected_generation: generation }, undefined, options); }
}
export class ManagementPolicies {
  constructor(private readonly transport: ManagementTransport) {}
  list(query: T.PageQuery = {}, options?: T.ReadOptions) { return this.transport.request<T.Page<T.Policy>>('GET', '/policies', undefined, query, options); }
  get(name: T.PolicyName, options?: T.ReadOptions) { return this.transport.request<T.Policy>('GET', `/policies/${segment(name)}`, undefined, undefined, options); }
  validate(spec: { name: T.PolicyName; expression: T.Expression; configuration?: T.Configuration }) { return this.transport.request<T.Validation>('POST', '/policies/validate', spec); }
  update(name: T.PolicyName, expression: T.Expression, options: T.MutationOptions) { return this.transport.request<T.Operation>('PUT', `/policies/${segment(name)}`, { expression }, undefined, options); }
  reset(name: T.PolicyName, options: T.MutationOptions) { return this.transport.request<T.Operation>('DELETE', `/policies/${segment(name)}`, undefined, undefined, options); }
}
export class ManagementEnforcement {
  constructor(private readonly transport: ManagementTransport) {}
  get(options?: T.ReadOptions) { return this.transport.request<T.Enforcement>('GET', '/security/enforcement', undefined, undefined, options); }
  update(spec: T.EnforcementSpec, options: T.MutationOptions) { return this.transport.request<T.Operation>('PUT', '/security/enforcement', spec, undefined, options); }
}
export class ManagementWouldDeny {
  constructor(private readonly transport: ManagementTransport) {}
  list(query: T.EvidenceQuery = {}, options?: T.ReadOptions) { return this.transport.request<T.Page<T.WouldDenyBucket>>('GET', '/security/would-deny', undefined, query, options); }
  summary(query: Pick<T.EvidenceQuery, 'from' | 'to'> = {}, options?: T.ReadOptions) { return this.transport.request<T.ObservedWouldDenySummary>('GET', '/security/would-deny/summary', undefined, query, options); }
}
export class ManagementConfiguration {
  constructor(private readonly transport: ManagementTransport) {}
  discover(query: T.DomainQuery = {}, options?: T.ReadOptions) { return this.transport.request<T.Discovery>('GET', '/configuration', undefined, query, options); }
  pull(query: T.DomainQuery = {}, options?: T.ReadOptions) { return this.transport.request<T.Configuration>('GET', '/configuration/export', undefined, query, options); }
  validate(configuration: T.Configuration) { this.project(configuration); return this.transport.request<T.Validation>('POST', '/configuration/validate', configuration); }
  /** Prepares desired-state changes, or fresh cleanup-only recovery; never applies automatically. */
  plan(request: T.PlanRequest, options?: T.WorkflowOptions) {
    const recovery = request.recovery_operation_id !== undefined;
    if (recovery && (request.configuration !== undefined || request.commands !== undefined)) throw new ManagementValidationError('Cleanup recovery cannot include configuration or commands.', 'RECOVERY_MUST_BE_CLEANUP_ONLY');
    if (!recovery && ((request.configuration !== undefined) === (request.commands !== undefined))) throw new ManagementValidationError('Choose configuration or commands, or cleanup-only recovery.', 'VALIDATION_FAILED');
    if (request.configuration) this.project(request.configuration);
    if (recovery) uuid(request.recovery_operation_id!);
    return this.transport.request<T.Plan>('POST', '/configuration/plans', request, undefined, options);
  }
  getPlan(planId: string, options?: T.ReadOptions) { return this.transport.request<T.Plan>('GET', `/configuration/plans/${id(planId)}`, undefined, undefined, options); }
  /** Redeems an existing dashboard-confirmed receipt; cannot create owner approval. */
  approve(planId: string, receipt: { digest: string; receipt_id: string }) { return this.transport.request<T.Approval>('POST', `/configuration/plans/${id(planId)}/approvals`, receipt); }
  getApproval(planId: string, options?: T.ReadOptions) { return this.transport.request<T.Approval | T.ApprovalStatus>('GET', `/configuration/plans/${id(planId)}/approval`, undefined, undefined, options); }
  apply(planId: string, approvalId: string, options: T.ApplyOptions) { if (!options.idempotencyKey || !options.ifMatch) throw new ManagementValidationError('Apply requires idempotency key and project ETag.', 'PRECONDITION_REQUIRED'); return this.transport.request<T.Operation>('POST', `/configuration/plans/${id(planId)}/apply`, { approval_id: uuid(approvalId) }, undefined, options); }
  verify(expectedDigest: string, operationId?: string) { return this.transport.request<T.Verification>('POST', '/configuration/verify', { expected_digest: expectedDigest, ...(operationId ? { operation_id: uuid(operationId) } : {}) }); }
  history(query: T.PageQuery = {}, options?: T.ReadOptions) { return this.transport.request<T.Page<T.Json>>('GET', '/configuration/history', undefined, query, options); }
  rollback(targetRevision: T.Revision, baseRevision: T.Revision, options?: T.WorkflowOptions) { return this.transport.request<T.Plan>('POST', '/configuration/rollback', { target_revision: targetRevision, base_revision: baseRevision }, undefined, options); }
  private project(config: T.Configuration) { if (config.project_id !== this.transport.projectId) throw new ManagementValidationError('Configuration belongs to a different project.', 'PROJECT_SCOPE_DENIED'); for (const spec of config.collections ?? []) collectionSpec(spec); }
}
export class ManagementOperations {
  constructor(private readonly transport: ManagementTransport) {}
  get(operationId: string, options?: T.ReadOptions) { return this.transport.request<T.Operation>('GET', `/operations/${id(operationId)}`, undefined, undefined, options); }
  /** Requests cancellation only; it does not undo an acknowledged operation. */
  cancel(operationId: string, reason: string, options: T.WorkflowOptions) { return this.transport.request<T.Operation>('POST', `/operations/${id(operationId)}/cancel`, { reason }, undefined, options); }
}
export class ManagementAudit {
  constructor(private readonly transport: ManagementTransport) {}
  list(query: T.AuditQuery = {}, options?: T.ReadOptions) { return this.transport.request<T.Page<T.Json>>('GET', '/audit', undefined, query, options); }
}
export class ManagementAuthorization {
  constructor(private readonly transport: ManagementTransport) {}
  start(request: T.AuthorizationRequest) { return this.transport.request<T.DeviceAuthorization>('POST', '/authorizations', { ...request, project_id: this.transport.projectId }, undefined, undefined, false, true); }
  async complete(request: T.TokenRequest): Promise<T.ManagementResult<T.ManagementToken>> { const result = await this.transport.request<T.ManagementToken>('POST', '/token', request, undefined, undefined, false, true); if (result.data.project_id !== this.transport.projectId) throw new ManagementValidationError('Returned grant belongs to another project.', 'PROJECT_SCOPE_DENIED'); return result; }
  revoke() { return this.transport.request<void>('POST', '/revoke', undefined, undefined, undefined, true, true); }
}
/** Trusted-tooling control plane. Separate from the application Superso client. */
export class SupersoManagement {
  readonly database: { collections: ManagementCollections; rules: ManagementRules; indexes: ManagementIndexes };
  readonly policies: ManagementPolicies;
  readonly security: { enforcement: ManagementEnforcement; wouldDeny: ManagementWouldDeny };
  readonly configuration: ManagementConfiguration;
  readonly operations: ManagementOperations;
  readonly audit: ManagementAudit;
  readonly authorization: ManagementAuthorization;
  constructor(options: ManagementOptions) {
    const transport = new ManagementTransport(options);
    this.database = { collections: new ManagementCollections(transport), rules: new ManagementRules(transport), indexes: new ManagementIndexes(transport) };
    this.policies = new ManagementPolicies(transport); this.security = { enforcement: new ManagementEnforcement(transport), wouldDeny: new ManagementWouldDeny(transport) };
    this.configuration = new ManagementConfiguration(transport); this.operations = new ManagementOperations(transport); this.audit = new ManagementAudit(transport); this.authorization = new ManagementAuthorization(transport);
  }
}
