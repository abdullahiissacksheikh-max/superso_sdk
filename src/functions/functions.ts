import { HttpClient } from '../client/index.js';
import { ApiResponse, RequestOptions } from '../types/index.js';
import { SupersoError, ValidationError } from '../errors/index.js';
import { AcceptedInvocation, FunctionCallOptions, FunctionExecution, FunctionJsonValue, FunctionResult, InvocationOutcome } from './types.js';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function id(value: string): string {
  if (typeof value !== 'string' || !uuid.test(value)) throw new ValidationError('Functions identifiers and idempotency keys must be UUIDs.');
  return encodeURIComponent(value);
}
function mutationOptions(options: FunctionCallOptions): RequestOptions {
  id(options.idempotencyKey);
  const headers = Object.fromEntries(Object.entries(options.headers ?? {}).filter(([key]) => key.toLowerCase() !== 'idempotency-key'));
  return { ...options, headers: { ...headers, 'Idempotency-Key': options.idempotencyKey } };
}
function validateJson(value: unknown, ancestors = new Set<object>(), depth = 0): void {
  if (depth > 32) throw new ValidationError('Function input exceeds JSON depth 32.');
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return;
  if (typeof value === 'number' && Number.isFinite(value) && (!Number.isInteger(value) || Number.isSafeInteger(value))) return;
  if (typeof value !== 'object' || value === undefined || ancestors.has(value)) throw new ValidationError('Function input must be finite, safe JSON without cycles.');
  if (!Array.isArray(value) && Object.getPrototypeOf(value) !== Object.prototype && Object.getPrototypeOf(value) !== null) throw new ValidationError('Function input must contain only JSON objects.');
  ancestors.add(value);
  if (Array.isArray(value)) {
    if (Object.getPrototypeOf(value) !== Array.prototype && Object.getPrototypeOf(value) !== null) throw new ValidationError('Function input must contain only JSON arrays.');
    for (const key of Reflect.ownKeys(value)) {
      if (key !== 'length' && (typeof key !== 'string' || !/^(0|[1-9][0-9]*)$/.test(key) || Number(key) >= value.length)) throw new ValidationError('Function arrays must not contain custom properties.');
    }
    for (let i = 0; i < value.length; i++) {
      const entry = Object.getOwnPropertyDescriptor(value, String(i));
      if (!entry || !('value' in entry)) throw new ValidationError('Function arrays must not contain holes or accessors.');
      validateJson(entry.value, ancestors, depth + 1);
    }
  } else {
    for (const key of Reflect.ownKeys(value)) {
      if (typeof key !== 'string') throw new ValidationError('JSON object keys must be strings.');
      const field = Object.getOwnPropertyDescriptor(value, key)!;
      if (!('value' in field)) throw new ValidationError('Function input must not contain accessors.');
      validateJson(field.value, ancestors, depth + 1);
    }
  }
  ancestors.delete(value);
}
function invalid(): never {
  throw new SupersoError({message:'Invalid Functions response.', code:'INVALID_RESPONSE'});
}
function sameId(value: unknown, expected?: string): value is string {
  return typeof value === 'string' && uuid.test(value) &&
    (expected === undefined || value.toLowerCase() === expected.toLowerCase());
}
function timestamp(value: unknown): boolean {
  if (typeof value !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})T([01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/i.exec(value);
  if (!match || Number(match[1]) < 1 || !Number.isFinite(Date.parse(value.toUpperCase()))) return false;
  const day = Number(match[3]);
  const date = new Date(0);
  date.setUTCFullYear(Number(match[1]), Number(match[2]) - 1, day);
  return day > 0 && date.getUTCDate() === day && date.getUTCMonth() + 1 === Number(match[2]);
}
function execution(data: FunctionExecution, expectedId?: string, functionId?: string): FunctionExecution {
  if (!data || typeof data !== 'object' || !sameId(data.id, expectedId) ||
      !sameId(data.function_id, functionId) || !sameId(data.project_id) || !sameId(data.deployment_id) ||
      !['development', 'production'].includes(data.environment) ||
      !timestamp(data.created_at) || !timestamp(data.deadline_at) ||
      typeof data.state !== 'string' || data.state.length === 0 ||
      !Number.isSafeInteger(data.attempt_count) || data.attempt_count < 0 ||
      typeof data.cancel_requested !== 'boolean' ||
      (data.error_code !== undefined && typeof data.error_code !== 'string') ||
      (data.logs_incomplete !== undefined && typeof data.logs_incomplete !== 'boolean')) invalid();
  return data;
}
function result<T>(data: FunctionResult<T>, expectedId: string): FunctionResult<T> {
  if (!data || typeof data !== 'object' || !sameId(data.execution_id, expectedId) || !timestamp(data.expires_at)) invalid();
  const success = data.state === 'succeeded' && Object.hasOwnProperty.call(data, 'output') && !('error' in data);
  const failure = ['failed', 'timed_out', 'canceled', 'dead_letter'].includes(data.state) && 'error' in data && !('output' in data) && typeof data.error?.code === 'string' && data.error.code.trim().length > 0 && typeof data.error?.message === 'string';
  if (!success && !failure) invalid();
  return data;
}
function outcome<T>(data: InvocationOutcome<T>, functionId: string): InvocationOutcome<T> {
  if (!data || typeof data !== 'object') invalid();
  const receipt = execution(data.execution, undefined, functionId);
  if (data.kind === 'accepted' && !('result' in data)) return data;
  if (data.kind === 'completed' && result(data.result, receipt.id).state === receipt.state) return data;
  return invalid();
}
/** Application runtime operations only. Aborting a request does not cancel an admitted execution. */
export class FunctionsModule {
  constructor(private readonly client: HttpClient) {}
  invoke<T = FunctionJsonValue>(functionId: string, input: FunctionJsonValue, options: FunctionCallOptions): Promise<ApiResponse<InvocationOutcome<T>>> {
    const path = `/functions/${id(functionId)}/invoke`;
    validateJson(input);
    if (new TextEncoder().encode(JSON.stringify(input)).length > 256 * 1024) throw new ValidationError('Function input exceeds 256 KiB.');
    return this.client.post<InvocationOutcome<T>>(path, { input, mode: 'sync' }, mutationOptions(options)).then(response => ({ ...response, data: outcome(response.data, functionId) }));
  }
  invokeAsync(functionId: string, input: FunctionJsonValue, options: FunctionCallOptions): Promise<ApiResponse<AcceptedInvocation>> {
    const path = `/functions/${id(functionId)}/invoke`;
    validateJson(input);
    if (new TextEncoder().encode(JSON.stringify(input)).length > 256 * 1024) throw new ValidationError('Function input exceeds 256 KiB.');
    return this.client.post<InvocationOutcome>(path, { input, mode: 'async' }, mutationOptions(options)).then(response => {
      outcome(response.data, functionId);
      if (response.data.kind !== 'accepted') throw new SupersoError({message:'Expected accepted asynchronous invocation.',code:'INVALID_RESPONSE'});
      return { ...response, data: response.data };
    });
  }
  getExecution(executionId: string, options?: RequestOptions): Promise<ApiResponse<FunctionExecution>> {
    return this.client.get<FunctionExecution>(`/functions/executions/${id(executionId)}`, options)
      .then(response => ({ ...response, data: execution(response.data, executionId) }));
  }
  async getResult<T = FunctionJsonValue>(executionId: string, options?: RequestOptions): Promise<ApiResponse<FunctionResult<T>>> {
    const response = await this.client.get<FunctionResult<T>>(`/functions/executions/${id(executionId)}/result`, options);
    return { ...response, data: result(response.data, executionId) };
  }
  cancelExecution(executionId: string, reason: string, options: FunctionCallOptions): Promise<ApiResponse<FunctionExecution>> {
    const path = `/functions/executions/${id(executionId)}/cancel`;
    if (typeof reason !== 'string' || [...reason].length > 200) throw new ValidationError('Cancellation reason must be at most 200 characters.');
    return this.client.post<FunctionExecution>(path, { reason }, mutationOptions(options))
      .then(response => ({ ...response, data: execution(response.data, executionId) }));
  }
}
