import { RequestOptions } from '../types/index.js';

export type FunctionJsonValue = null | boolean | number | string | FunctionJsonValue[] | { [key: string]: FunctionJsonValue };
export type FunctionExecutionState = 'queued' | 'leased' | 'running' | 'retry_wait' | 'succeeded' | 'failed' | 'timed_out' | 'canceled' | 'dead_letter';
export interface FunctionCallOptions extends RequestOptions { idempotencyKey: string }
export interface FunctionExecution {
  readonly id: string;
  readonly project_id: string;
  readonly environment: 'development' | 'production';
  readonly created_at: string;
  readonly function_id: string;
  readonly deployment_id: string;
  /** Preserve unknown metadata states. Completed results still require a known terminal state. */
  readonly state: FunctionExecutionState | (string & {});
  readonly attempt_count: number;
  readonly deadline_at: string;
  readonly cancel_requested: boolean;
  readonly error_code?: string;
  readonly logs_incomplete?: boolean;
}
export type FunctionResult<T = FunctionJsonValue> = {
  readonly execution_id: string; readonly expires_at: string;
} & ({ readonly state: 'succeeded'; readonly output: T } | {
  readonly state: 'failed' | 'timed_out' | 'canceled' | 'dead_letter';
  readonly error: { readonly code: string; readonly message: string };
});
export interface AcceptedInvocation { readonly kind: 'accepted'; readonly execution: FunctionExecution }
export interface CompletedInvocation<T = FunctionJsonValue> {
  readonly kind: 'completed'; readonly execution: FunctionExecution; readonly result: FunctionResult<T>;
}
export type InvocationOutcome<T = FunctionJsonValue> = AcceptedInvocation | CompletedInvocation<T>;
