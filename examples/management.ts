/**
 * SOURCE-ONLY UNRELEASED example. These local helpers are not package APIs.
 * Requires this repository's candidate supersosdk/management entrypoint, not
 * published supersosdk 0.7.0. Trusted Node tooling only; never import into apps.
 * Importing this file performs no network requests and obtains no credentials.
 */
import {
  SupersoManagement,
  type Approval,
  type AuditQuery,
  type Configuration,
  type CredentialProvider,
  type IndexSpec,
  type Operation,
  type Plan,
} from 'supersosdk/management';

export function createManagementTool(
  baseUrl: string,
  projectId: string,
  credentialProvider: CredentialProvider,
): SupersoManagement {
  return new SupersoManagement({ baseUrl, projectId, credentialProvider });
}

/** Prepare desired state derived from an earlier pull; never silently rebase it. */
export async function prepareConfiguration(tool: SupersoManagement, desired: Configuration): Promise<Plan> {
  const baseline = desired.baseline;
  if (!baseline) throw new Error('Pull a baseline before editing desired state.');
  const validation = (await tool.configuration.validate(desired)).data;
  if (!validation.valid) throw new Error('Infrastructure validation failed; inspect its safe diagnostics.');
  return (await tool.configuration.plan({ configuration: desired, base_revision: baseline.project_revision })).data;
}

async function currentRevision(tool: SupersoManagement): Promise<string> {
  const current = (await tool.configuration.pull()).data;
  if (!current.baseline) throw new Error('Core did not return a project baseline.');
  // Leave current.base_url unchanged, even when a test transport is loopback.
  return current.baseline.project_revision;
}

/** Metadata preparation only. Owner confirmation and apply are separate calls. */
export async function prepareIndex(tool: SupersoManagement, index: IndexSpec): Promise<Plan> {
  return (await tool.configuration.plan({
    base_revision: await currentRevision(tool),
    commands: [{ method: 'POST', route: '/database/indexes', expected_revision: '0', spec: {
      collection_id: index.collection_id, name: index.name, index_type: index.index_type,
      fields: index.fields.map(field => ({field: field.field, type: field.type,
        ...(field.order === undefined ? {} : {order: field.order})})),
      ...(index.expire_after_seconds === undefined ? {} : {expire_after_seconds: index.expire_after_seconds}),
      ...(index.ttl === undefined ? {} : {ttl: {state: index.ttl.state, grace_seconds: index.ttl.grace_seconds,
        ...(index.ttl.catch_up_through === undefined ? {} : {catch_up_through: index.ttl.catch_up_through})}}),
    } }],
  })).data;
}

/** Plan 1: restore only. It leaves deny-live rules; it does not rebuild indexes. */
export async function prepareRestore(tool: SupersoManagement, collectionId: string, tombstoneRevision: string): Promise<Plan> {
  const id = encodeURIComponent(collectionId);
  return (await tool.configuration.plan({
    base_revision: await currentRevision(tool),
    commands: [{ method: 'POST', route: `/database/collections/${id}/restore`, expected_revision: tombstoneRevision, spec: { tombstone_revision: tombstoneRevision } }],
  })).data;
}

/** Open this path on the matching candidate dashboard; do not POST owner APIs. */
export function ownerConfirmationPath(projectId: string, planId: string): string {
  return `/dashboard/projects/${encodeURIComponent(projectId)}/management/plans/${encodeURIComponent(planId)}`;
}

/** Read only. A pending result never creates approval or applies anything. */
export async function readOwnerApproval(tool: SupersoManagement, planId: string): Promise<Approval | undefined> {
  const result = (await tool.configuration.getApproval(planId)).data;
  return 'id' in result ? result : result.approval;
}

/**
 * Call only after explicit owner confirmation and a separate apply decision.
 * Caller owns/reuses applyIdempotencyKey across uncertain responses; this helper
 * never retries, changes the key, approves, or creates a replacement plan.
 */
export async function applyConfirmedPlan(tool: SupersoManagement, plan: Plan, approval: Approval, applyIdempotencyKey: string): Promise<Operation> {
  if (approval.plan_id !== plan.id || approval.digest !== plan.digest ||
      !Number.isFinite(Date.parse(approval.expires_at)) || Date.parse(approval.expires_at) <= Date.now() ||
      !Number.isFinite(Date.parse(plan.expires_at)) || Date.parse(plan.expires_at) <= Date.now()) {
    throw new Error('A matching unexpired owner approval is required.');
  }
  return (await tool.configuration.apply(plan.id, approval.id, {
    idempotencyKey: applyIdempotencyKey, ifMatch: JSON.stringify(plan.base_revision),
  })).data;
}

/** Observes terminal failure/recovery as well as success; never retries apply. */
export async function observeOperation(tool: SupersoManagement, operationId: string, maxReads = 120, delayMs = 1000): Promise<Operation> {
  if (!Number.isInteger(maxReads) || maxReads < 1 || maxReads > 300 || !Number.isFinite(delayMs) || delayMs < 0 || delayMs > 30000) {
    throw new Error('Choose bounded observation options.');
  }
  for (let attempt = 0; attempt < maxReads; attempt++) {
    const operation = (await tool.operations.get(operationId)).data;
    if (['succeeded', 'failed', 'cancelled', 'recovery_required'].includes(operation.state ?? '')) return operation;
    if (attempt + 1 < maxReads) await new Promise(resolve => setTimeout(resolve, delayMs));
  }
  throw new Error('Observation ended without a terminal outcome; inspect the same operation.');
}

/** Fresh cleanup-only plan with new owner approval; no original command replay. */
export async function prepareCleanup(tool: SupersoManagement, priorOperationId: string): Promise<Plan> {
  return (await tool.configuration.plan({
    base_revision: await currentRevision(tool), recovery_operation_id: priorOperationId,
  })).data;
}

/** Keep identical filters/limit on later pages; Core binds the opaque cursor. */
export function readFilteredAudit(tool: SupersoManagement, query: AuditQuery) {
  return tool.audit.list(query);
}
