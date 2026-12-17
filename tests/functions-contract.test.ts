import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Superso } from '../index';
import { FunctionsModule } from '../src/functions';
import { HttpClient } from '../src/client';
import { SupersoConfig } from '../src/config';
import { SupersoError, ValidationError, NetworkError } from '../src/errors';
import { mockFetch, newClient } from './helpers';
const functionId = '00000000-0000-4000-8000-000000000001';
const executionId = '00000000-0000-4000-8000-000000000002';
const key = '00000000-0000-4000-8000-000000000003';
const execution = { id: executionId, project_id: functionId, environment: 'development', created_at: '2026-12-11T00:00:00Z', function_id: functionId, deployment_id: functionId, state: 'queued', attempt_count: 0, deadline_at: '2026-12-11T00:01:00Z', cancel_requested: false };

test('five SDK operations use four canonical routes, shared auth, and same-key mutation headers', async () => {
  const mock = mockFetch(req => ({status: req.method === 'POST' ? 202 : 200,body: {success:true,message:'ok',data: req.url.pathname.endsWith('/invoke') ? {kind:'accepted',execution} : req.url.pathname.endsWith('/result') ? {execution_id:executionId,state:'succeeded',output:null,expires_at:'2026-12-12T00:00:00Z'} : execution}}));
  try {
    const s = new Superso({baseUrl:'https://api.test/v1',apiKey:'test-key',accessToken:'user-jwt'});
    assert.ok(s.functions instanceof FunctionsModule);
    assert.equal((await s.functions.invoke(functionId,{name:'Ada 🌍'}, {idempotencyKey:key})).data.kind,'accepted');
    assert.equal((await s.functions.invokeAsync(functionId,null, {idempotencyKey:key})).data.kind,'accepted');
    await s.functions.getExecution(executionId);
    const result = await s.functions.getResult(executionId);
    assert.equal(result.data.state,'succeeded');
    if(result.data.state === 'succeeded') assert.equal(result.data.output,null);
    await s.functions.cancelExecution(executionId,'stop',{idempotencyKey:key});
    assert.deepEqual(mock.calls.map(r => [r.method,r.url.pathname]), [['POST',`/v1/functions/${functionId}/invoke`],['POST',`/v1/functions/${functionId}/invoke`],['GET',`/v1/functions/executions/${executionId}`],['GET',`/v1/functions/executions/${executionId}/result`],['POST',`/v1/functions/executions/${executionId}/cancel`]]);
    assert.deepEqual(mock.calls[0].body,{input:{name:'Ada 🌍'},mode:'sync'});
    assert.deepEqual(mock.calls[1].body,{input:null,mode:'async'});
    assert.deepEqual(mock.calls[4].body,{reason:'stop'});
    for(const r of mock.calls) {assert.equal(r.headers['x-api-key'],'test-key');assert.equal(r.headers.authorization,'Bearer user-jwt');if(r.method==='POST')assert.equal(r.headers['idempotency-key'],key);}
  } finally {mock.restore();}
});

test('completed function failure remains data; pending/expired are typed HTTP errors', async () => {
  const result = {execution_id:executionId,state:'failed',error:{code:'USER_ERROR',message:'failure'},expires_at:'2026-12-12T00:00:00Z'};
  const mock = mockFetch(req => req.url.pathname.endsWith('/invoke') ? {body:{success:true,message:'',data:{kind:'completed',execution:{...execution,state:'failed'},result}}} : {status:409,body:{success:false,error:{code:'RESULT_NOT_READY',message:'pending',retry_after:2}}});
  try {
    const f = new FunctionsModule(newClient());
    const response = await f.invoke(functionId,{}, {idempotencyKey:key});
    assert.equal(response.data.kind,'completed');
    if(response.data.kind === 'completed') assert.deepEqual(response.data.result,result);
    await assert.rejects(f.getResult(executionId),(e: unknown) => e instanceof SupersoError && e.status === 409 && e.backendCode === 'RESULT_NOT_READY' && e.retryAfterSeconds === 2);
  } finally {mock.restore();}
  const expired = mockFetch(() => ({status:410,body:{success:false,error:{code:'RESULT_EXPIRED',message:'expired'}}}));
  try {await assert.rejects(new FunctionsModule(newClient()).getResult(executionId),(e:unknown) => e instanceof SupersoError && e.status===410 && e.backendCode==='RESULT_EXPIRED');} finally {expired.restore();}
});

test('invalid path, keys, unsafe numbers, unsupported objects, cycles and sparse inputs never send', () => {
  const mock = mockFetch();const f = new FunctionsModule(newClient());
  try {
    assert.throws(() => f.getExecution('../secrets'),ValidationError);
    assert.throws(() => f.invoke(functionId,{}, {idempotencyKey:'bad'}),ValidationError);
    for(const value of [NaN,Infinity,9007199254740992,new Date(),undefined,[,1],{bad:undefined}]) assert.throws(() => f.invoke(functionId,value as never,{idempotencyKey:key}),ValidationError);
    const cyclic: any = {};cyclic.x=cyclic;
    assert.throws(() => f.invoke(functionId,cyclic,{idempotencyKey:key}),ValidationError);
    assert.throws(() => f.cancelExecution(executionId,'x'.repeat(201),{idempotencyKey:key}),ValidationError);
    assert.equal(mock.calls.length,0);
  } finally {mock.restore();}
});

test('shared transport enforces timeout even with caller signal and aborts caller wait once', async () => {
  const original = globalThis.fetch;
  let requests = 0;
  globalThis.fetch = ((_u: unknown, init?: RequestInit) => {requests++; return new Promise((_resolve,reject) => {
    if(init?.signal?.aborted) reject(new Error('aborted'));
    else init?.signal?.addEventListener('abort',() => reject(new Error('aborted')),{once:true});
  });}) as typeof fetch;
  try {
    const f = new FunctionsModule(new HttpClient(new SupersoConfig({baseUrl:'https://api.test/v1',timeoutMs:10})));
    await assert.rejects(f.invoke(functionId,null,{idempotencyKey:key,signal:new AbortController().signal}),NetworkError);
    const abort = new AbortController();
    const pending = f.invoke(functionId,null,{idempotencyKey:key,signal:abort.signal});abort.abort();
    await assert.rejects(pending,NetworkError);
    assert.equal(requests,2);
  } finally {globalThis.fetch=original;}
});

test('malformed terminal results and mismatched completed outcomes are rejected', async () => {
  for(const data of [
    {kind:'completed',execution:{...execution,state:'failed'},result:{execution_id:functionId,state:'failed',error:{code:'x',message:'x'},expires_at:'2026-12-12T00:00:00Z'}},
    {kind:'completed',execution:{...execution,state:'succeeded'},result:{execution_id:executionId,state:'succeeded',expires_at:'2026-12-12T00:00:00Z'}},
  ]) {
    const mock=mockFetch(()=>({body:{success:true,message:'',data}}));
    try {await assert.rejects(new FunctionsModule(newClient()).invoke(functionId,null,{idempotencyKey:key}),(e:unknown)=>e instanceof SupersoError && e.code==='INVALID_RESPONSE');} finally {mock.restore();}
  }
});

test('uncertain invocation transport is attempted once and preserves caller idempotency on replay', async () => {
  const original=globalThis.fetch;const keys:string[]=[];
  globalThis.fetch=(async (_input:unknown,init?:RequestInit)=>{keys.push((init?.headers as Record<string,string>)['Idempotency-Key']);throw new Error('offline');}) as typeof fetch;
  try {
    const f=new FunctionsModule(newClient());
    await assert.rejects(f.invoke(functionId,null,{idempotencyKey:key}),NetworkError);
    await assert.rejects(f.invoke(functionId,null,{idempotencyKey:key}),NetworkError);
    assert.deepEqual(keys,[key,key]);
  } finally {globalThis.fetch=original;}
});


test('array accessors and custom toJSON cannot run during Functions serialization', () => {
  const mock = mockFetch();
  let executed = false;
  const accessor: unknown[] = [1];
  Object.defineProperty(accessor, '0', {get() {executed = true; return 1;}});
  const alternate = Object.assign([1], {toJSON() {executed = true; return {secret:'unexpected'};}});
  try {
    for (const input of [accessor, alternate]) assert.throws(() => new FunctionsModule(newClient()).invoke(functionId,input as never,{idempotencyKey:key}),ValidationError);
    assert.equal(executed,false);
    assert.equal(mock.calls.length,0);
  } finally {mock.restore();}
});

const invalidResponse = (e: unknown) => e instanceof SupersoError && e.code === 'INVALID_RESPONSE';
const goodResult = { execution_id: executionId, state: 'succeeded', output: null, expires_at: execution.deadline_at };

test('receipts require complete execution fields and the requested function', async () => {
  for (const value of [{}, {...execution,id:undefined}, {...execution,function_id:key},
    {...execution,project_id:'invalid'}, {...execution,environment:'unknown'},
    {...execution,deployment_id:null}, {...execution,created_at:'bad'}, {...execution,deadline_at:null},
    {...execution,attempt_count:-1}, {...execution,cancel_requested:0}, {...execution,logs_incomplete:'false'}]) {
    const mock = mockFetch(() => ({status:202,body:{success:true,message:'ok',data:{kind:'accepted',execution:value}}}));
    try {
      const f = new FunctionsModule(newClient());
      await assert.rejects(f.invokeAsync(functionId,null,{idempotencyKey:key}),invalidResponse);
      await assert.rejects(f.invoke(functionId,null,{idempotencyKey:key}),invalidResponse);
    } finally {mock.restore();}
  }
});

test('execution read, result and cancellation reject another execution ID', async () => {
  const mock = mockFetch(req => ({status:req.method === 'POST' ? 202 : 200,body:{success:true,message:'ok',
    data:req.url.pathname.endsWith('/result') ? {...goodResult,execution_id:key} : {...execution,id:key}}}));
  try {
    const f = new FunctionsModule(newClient());
    await assert.rejects(f.getExecution(executionId),invalidResponse);
    await assert.rejects(f.getResult(executionId),invalidResponse);
    await assert.rejects(f.cancelExecution(executionId,'stop',{idempotencyKey:key}),invalidResponse);
  } finally {mock.restore();}
});

test('result metadata is mandatory even when both completed IDs are missing', async () => {
  for (const data of [{...goodResult,execution_id:undefined},{...goodResult,expires_at:undefined},{...goodResult,expires_at:'later'},{...goodResult,expires_at:'2026-02-30T00:00:00Z'},{...goodResult,expires_at:'2026-02-28T24:00:00Z'}]) {
    const mock = mockFetch(req => ({body:{success:true,message:'ok',data:req.method==='POST' ?
      {kind:'completed',execution:{...execution,state:'succeeded',id:data.execution_id},result:data} : data}}));
    try {
      const f = new FunctionsModule(newClient());
      await assert.rejects(f.getResult(executionId),invalidResponse);
      await assert.rejects(f.invoke(functionId,null,{idempotencyKey:key}),invalidResponse);
    } finally {mock.restore();}
  }
});

test('success status and body discriminant must agree across all four routes', async () => {
  const accepted = {kind:'accepted',execution};
  const completed = {kind:'completed',execution:{...execution,state:'succeeded'},result:goodResult};
  for (const [status,data,success] of [[200,accepted,true],[202,completed,true],[202,accepted,false],[201,completed,true]] as const) {
    const mock = mockFetch(() => ({status,body:{success,message:'ok',data}}));
    try {await assert.rejects(new FunctionsModule(newClient()).invoke(functionId,null,{idempotencyKey:key}),invalidResponse);}
    finally {mock.restore();}
  }
  for (const message of [undefined, 123]) {
    const mock = mockFetch(() => ({status:202,body:{success:true,message,data:accepted}}));
    try {await assert.rejects(new FunctionsModule(newClient()).invokeAsync(functionId,null,{idempotencyKey:key}),invalidResponse);}
    finally {mock.restore();}
  }
  const mock = mockFetch(req => ({status:req.method==='GET'?202:200,body:{success:true,message:'ok',data:req.url.pathname.endsWith('/result')?goodResult:execution}}));
  try {
    const f = new FunctionsModule(newClient());
    await assert.rejects(f.getExecution(executionId),invalidResponse);
    await assert.rejects(f.getResult(executionId),invalidResponse);
    await assert.rejects(f.cancelExecution(executionId,'stop',{idempotencyKey:key}),invalidResponse);
  } finally {mock.restore();}
});

test('UUID comparison ignores case and unrelated services retain transport semantics', async () => {
  const mixed = 'abcdef01-0000-4000-8000-000000000002';
  const mock = mockFetch(req => (req.url.pathname.endsWith('/unrelated') || req.url.pathname.endsWith('/functions/other') || req.url.pathname.endsWith('/invoke')) ? {status:201, body:{success:true,message:'ok',data:42}} :
    {body:{success:true,message:'ok',data:{...execution,id:mixed}}});
  try {
    const client = newClient();
    assert.equal((await new FunctionsModule(client).getExecution(mixed.toUpperCase())).data.id,mixed);
    assert.equal((await client.get('/unrelated')).data,42);
    assert.equal((await client.get('/functions/other')).data,42);
    assert.equal((await client.get(`/functions/${functionId}/invoke`)).data,42);
  } finally {mock.restore();}
});

test('preserves forward-compatible execution metadata and RFC3339 casing', async () => {
  const data = {...execution, state: 'future_state', created_at:'2026-12-11t00:00:00z', extra_field: true};
  const mock = mockFetch(() => ({body:{success:true,message:'',data}}));
  try {
    const f = new FunctionsModule(newClient());
    assert.deepEqual((await f.getExecution(executionId)).data,data);
  } finally {mock.restore();}
});

test('rejects wire year zero and empty execution state', async () => {
  for (const data of [{...execution,created_at:'0000-01-01T00:00:00Z'}, {...execution,state:''}]) {
    const mock = mockFetch(() => ({body:{success:true,message:'',data}}));
    try { await assert.rejects(new FunctionsModule(newClient()).getExecution(executionId),invalidResponse); }
    finally {mock.restore();}
  }
});
