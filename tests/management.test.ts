import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SupersoManagement, ManagementAuthenticationError, ManagementConflictError, ManagementNotModifiedError, ManagementPermissionError, ManagementValidationError, type MutationOptions, type ManagementOptions, type PlanRequest, type Operation } from '../management';
import { Superso } from '../index';

const P = '11111111-1111-4111-8111-111111111111';
const I = '22222222-2222-4222-8222-222222222222';
const A = '33333333-3333-4333-8333-333333333333';
const K = '44444444-4444-4444-8444-444444444444';
const mutation: MutationOptions = { planId: I, approvalId: A, idempotencyKey: K, ifMatch: '"revision-9007199254740993"' };
const rules = { read: false, write: false };
const index = { collection_id: I, name: 'by-name', index_type: 'single_field' as const, fields: [{ field: 'name', type: 'string' as const, order: 'asc' as const }] };
const config = { schema: 'superso.infrastructure/v1' as const, project_id: P, base_url: 'https://api.test/v1' };
function fixture(body: unknown = { operation_id: I, plan_id: I, project_revision: '9007199254740993' }, status = 200) {
  const calls: { url: URL; init: RequestInit }[] = [];
  const fetcher = (async (url: RequestInfo | URL, init?: RequestInit) => { calls.push({ url: new URL(String(url)), init: init! }); return new Response(status === 204 || status === 304 ? null : JSON.stringify({ success: status < 400, data: body, error: status >= 400 ? body : undefined }), { status, headers: { ETag: '"9007199254740993"', 'X-Request-ID': 'request-fixture', 'Retry-After': '5' } }); }) as typeof fetch;
  const options: ManagementOptions = { baseUrl: 'https://api.test/v1', projectId: P, credentialProvider: () => ({ accessToken: 'fixture-management-grant', projectId: P }), fetch: fetcher };
  return { sdk: new SupersoManagement(options), options, calls };
}

test('management full method wire inventory preserves approved paths, bodies and preconditions', async () => {
 const f = fixture(); const s = f.sdk;
 const cases: [string, string, () => Promise<unknown>, unknown?][] = [
 ['GET','/database/collections',()=>s.database.collections.list({path:'notes/a',limit:1})],
 ['GET',`/database/collections/${I}`,()=>s.database.collections.get(I)],
 ['POST','/database/collections/validate',()=>s.database.collections.validate({path:'notes'}),{path:'notes'}],
 ['POST','/database/collections',()=>s.database.collections.create({path:'notes'},mutation),{path:'notes'}],
 ['DELETE',`/database/collections/${I}`,()=>s.database.collections.delete(I,{mode:'soft_delete',confirmation_name:'notes'},mutation),{mode:'soft_delete',confirmation_name:'notes'}],
 ['POST',`/database/collections/${I}/restore`,()=>s.database.collections.restore(I,{tombstone_revision:'9007199254740993'},mutation),{tombstone_revision:'9007199254740993'}],
 ['GET','/database/rules',()=>s.database.rules.list()],['GET','/database/rules/default',()=>s.database.rules.get('default',{revision:'9007199254740993'})],
 ['POST','/database/rules/validate',()=>s.database.rules.validate({scope:'default',rules}),{scope:'default',rules}],
 ['POST','/database/rules',()=>s.database.rules.create({scope:'default',rules},mutation),{scope:'default',rules}],
 ['PUT','/database/rules/default/draft',()=>s.database.rules.saveDraft('default',rules,mutation),{rules}],
 ['PUT','/database/rules/default/draft',()=>s.database.rules.update('default',rules,mutation),{rules}],
 ['POST','/database/rules/default/deploy',()=>s.database.rules.deploy('default','9007199254740993',mutation),{draft_revision:'9007199254740993'}],
 ['DELETE','/database/rules/default',()=>s.database.rules.delete('default',mutation)],
 ['GET','/database/rules/default/history',()=>s.database.rules.history('default')],
 ['POST','/database/rules/default/rollback',()=>s.database.rules.rollback('default','1',mutation),{target_revision:'1'}],
 ['GET','/database/indexes',()=>s.database.indexes.list()],['GET',`/database/indexes/${I}`,()=>s.database.indexes.get(I)],
 ['POST','/database/indexes/validate',()=>s.database.indexes.validate(index),index],['POST','/database/indexes',()=>s.database.indexes.create(index,mutation),index],
 ['DELETE',`/database/indexes/${I}`,()=>s.database.indexes.delete(I,mutation)],
 ['PATCH',`/database/indexes/${I}/ttl`,()=>s.database.indexes.updateTtl(I,{state:'paused',grace_seconds:86400},mutation),{state:'paused',grace_seconds:86400}],
 ['GET',`/database/indexes/${I}/status`,()=>s.database.indexes.status(I)],
 ['POST',`/database/indexes/${I}/rebuild`,()=>s.database.indexes.rebuild(I,'2',mutation),{expected_generation:'2'}],
 ['GET','/policies',()=>s.policies.list()],['GET','/policies/users.read',()=>s.policies.get('users.read')],
 ['POST','/policies/validate',()=>s.policies.validate({name:'users.read',expression:false}),{name:'users.read',expression:false}],
 ['PUT','/policies/users.read',()=>s.policies.update('users.read',false,mutation),{expression:false}],['DELETE','/policies/users.read',()=>s.policies.reset('users.read',mutation)],
 ['GET','/security/enforcement',()=>s.security.enforcement.get()],
 ['PUT','/security/enforcement',()=>s.security.enforcement.update({services:{ai:'enforced'}},mutation),{services:{ai:'enforced'}}],
 ['GET','/security/would-deny',()=>s.security.wouldDeny.list()],['GET','/security/would-deny/summary',()=>s.security.wouldDeny.summary()],
 ['GET','/configuration',()=>s.configuration.discover()],['GET','/configuration/export',()=>s.configuration.pull()],
 ['POST','/configuration/validate',()=>s.configuration.validate(config),config],
 ['POST','/configuration/plans',()=>s.configuration.plan({configuration:config,base_revision:'9007199254740993'}),{configuration:config,base_revision:'9007199254740993'}],
 ['POST','/configuration/plans',()=>s.configuration.plan({base_revision:'9007199254740993',recovery_operation_id:I}),{base_revision:'9007199254740993',recovery_operation_id:I}],
 ['GET',`/configuration/plans/${I}`,()=>s.configuration.getPlan(I)],
 ['POST',`/configuration/plans/${I}/approvals`,()=>s.configuration.approve(I,{digest:'d',receipt_id:A}),{digest:'d',receipt_id:A}],
 ['GET',`/configuration/plans/${I}/approval`,()=>s.configuration.getApproval(I)],
 ['POST',`/configuration/plans/${I}/apply`,()=>s.configuration.apply(I,A,{ifMatch:'"9"',idempotencyKey:K}),{approval_id:A}],
 ['POST','/configuration/verify',()=>s.configuration.verify('digest',I),{expected_digest:'digest',operation_id:I}],
 ['GET','/configuration/history',()=>s.configuration.history()],
 ['POST','/configuration/rollback',()=>s.configuration.rollback('1','2'),{target_revision:'1',base_revision:'2'}],
 ['GET',`/operations/${I}`,()=>s.operations.get(I)],['POST',`/operations/${I}/cancel`,()=>s.operations.cancel(I,'owner requested',{ifMatch:'"1"'}),{reason:'owner requested'}],
 ['GET','/audit',()=>s.audit.list()],
 ];
 for(const [method,path,call,body] of cases){await call();const c=f.calls[f.calls.length-1];assert.equal(c.init.method,method);assert.equal(c.url.pathname,`/v1/management/projects/${P}${path}`);assert.deepEqual(c.init.body===undefined?undefined:JSON.parse(String(c.init.body)),body);assert.equal(c.init.redirect,'error');assert.equal(c.init.credentials,'omit');assert.equal((c.init.headers as Record<string,string>).Authorization,'Bearer fixture-management-grant');assert.equal((c.init.headers as Record<string,string>)['x-api-key'],undefined);}
 assert.equal(f.calls[0].url.searchParams.get('path'),'notes/a');
 assert.equal((f.calls[3].init.headers as Record<string,string>)['X-Superso-Plan-ID'],I);
 assert.equal((f.calls[3].init.headers as Record<string,string>)['X-Superso-Approval-ID'],A);
 assert.equal((f.calls[3].init.headers as Record<string,string>)['Idempotency-Key'],K);
});

test('management project binding, local validation and browser guard precede credential use', async()=>{
 const f=fixture();let reads=0;const options={...f.options,credentialProvider:()=>{reads++;return {accessToken:'fixture',projectId:A};}};
 await assert.rejects(new SupersoManagement(options).configuration.discover(),ManagementAuthenticationError);assert.equal(f.calls.length,0);
 assert.throws(()=>f.sdk.database.collections.get('..'),ManagementValidationError);
 assert.throws(()=>f.sdk.configuration.validate({...config,project_id:A}),ManagementValidationError);
 await assert.rejects(f.sdk.database.collections.create({path:'notes'},{...mutation,ifMatch:undefined}),ManagementValidationError);
 const prior=Object.getOwnPropertyDescriptor(globalThis,'window');Object.defineProperty(globalThis,'window',{value:{},configurable:true});
 try{assert.throws(()=>new SupersoManagement(options),ManagementValidationError);}finally{if(prior)Object.defineProperty(globalThis,'window',prior);else delete (globalThis as {window?:unknown}).window;}
 await assert.rejects(f.sdk.database.collections.create({path:'notes'},undefined as unknown as MutationOptions),ManagementValidationError);
 assert.equal(reads,1);assert.equal('management' in new Superso({baseUrl:'https://api.test/v1',apiKey:'public-fixture'}),false);
});

test('management structured errors and ETag retain safe metadata without echoed secrets',async()=>{
 const f=fixture({code:'VERSION_CONFLICT',message:'fixture-management-grant',details:{token:'fixture-management-grant',paths:['rules.read']}},409);
 const err=await f.sdk.configuration.discover().catch((e:unknown)=>e);assert.ok(err instanceof ManagementConflictError);assert.equal(err.code,'VERSION_CONFLICT');assert.equal(err.requestId,'request-fixture');assert.equal(err.retryAfter,'5');assert.deepEqual(err.details,{paths:['rules.read']});assert.equal(JSON.stringify(err).includes('fixture-management-grant'),false);
 const denied=fixture({code:'INSUFFICIENT_SCOPE'},403);await assert.rejects(denied.sdk.configuration.discover(),ManagementPermissionError);
 const unchanged=fixture(undefined,304);await assert.rejects(unchanged.sdk.configuration.discover({}, {ifNoneMatch:'"9"'}),ManagementNotModifiedError);
 const ok=fixture({project_revision:'9007199254740993'});const result=await ok.sdk.configuration.discover();assert.equal(result.data.project_revision,'9007199254740993');assert.equal(result.etag,'"9007199254740993"');
});

test('management bootstrap never sends application credentials or creates owner confirmation',async()=>{
 const f=fixture({project_id:P,access_token:'bootstrap-fixture',token_type:'Bearer',scopes:[],expires_at:'2099-01-01T00:00:00Z'});
 await f.sdk.authorization.start({requested_scopes:['rules.read'],client_label:'test',code_challenge:'challenge'});
 await f.sdk.authorization.complete({grant_type:'device',device_code:'device-fixture',code_verifier:'verifier'});
 assert.equal(f.calls[0].url.pathname,'/v1/management/authorizations');assert.equal(f.calls[1].url.pathname,'/v1/management/token');assert.equal((f.calls[0].init.headers as Record<string,string>).Authorization,undefined);
 await f.sdk.authorization.complete({grant_type:'client_credentials',principal_id:I,client_secret:'fixture-ci-secret',scopes:['rules.read']});
 assert.equal(f.calls[2].url.pathname,'/v1/management/token');assert.equal((f.calls[2].init.headers as Record<string,string>).Authorization,undefined);
 const revoked=fixture(undefined,204);await revoked.sdk.authorization.revoke();assert.equal(revoked.calls[0].url.pathname,'/v1/management/revoke');
 await f.sdk.configuration.plan({commands:[{id:'create-notes',method:'POST',route:'/database/collections',spec:{path:'notes'},dependencies:[]}],base_revision:'1'});
 const bad=fixture({project_id:A});await assert.rejects(bad.sdk.authorization.complete({grant_type:'device',device_code:'device-fixture',code_verifier:'verifier'}),ManagementValidationError);
});

test('management exists is exact-path read and propagates denials',async()=>{
 const f=fixture({items:[{id:I,path:'notes'}],next_cursor:null,project_revision:'1'});assert.equal(await f.sdk.database.collections.exists('notes'),true);assert.equal(await f.sdk.database.collections.exists('other'),false);assert.equal(f.calls.length,2);
 const denied=fixture({code:'INSUFFICIENT_SCOPE'},403);await assert.rejects(denied.sdk.database.collections.exists('notes'),ManagementPermissionError);
});

test('management expired grants, unsafe origins, redirects and transport errors fail closed',async()=>{
 const f=fixture();
 for(const baseUrl of ['https://api.test','http://api.test/v1','https://owner:password@api.test/v1','https://api.test/v1?token=fixture','https://api.test/v1#fragment'])assert.throws(()=>new SupersoManagement({...f.options,baseUrl}),ManagementValidationError);
 await assert.rejects(new SupersoManagement({...f.options,credentialProvider:()=>({accessToken:'expired-fixture',projectId:P,expiresAt:'2000-01-01T00:00:00Z'})}).configuration.discover(),ManagementAuthenticationError);
 let calls=0;
 const redirected = new SupersoManagement({...f.options,fetch:(async()=>{calls++;return new Response('',{status:302,headers:{Location:'https://other.test/v1'}});}) as typeof fetch});
 const redirectError=await redirected.configuration.discover().catch(e=>e);assert.equal(redirectError.code,'REDIRECT_REFUSED');assert.equal(calls,1);
 const failed = new SupersoManagement({...f.options,fetch:(async()=>{calls++;throw new Error('fixture-management-grant');}) as typeof fetch});
 const transportError=await failed.configuration.discover().catch(e=>e);assert.equal(transportError.code,'TRANSPORT_FAILED');assert.equal(JSON.stringify(transportError).includes('fixture-management-grant'),false);assert.equal(calls,2);
});

test('enforcement reads preserve per-service timestamps and implicit defaults', async () => {
  const stamp = '2026-12-12T10:15:30.123456Z';
  const response = await fixture({revision:'7', service_updated_at:{storage:stamp, ai:null}}).sdk.security.enforcement.get();
  const updates = response.data.service_updated_at;
  assert.equal(updates?.storage, stamp);
  assert.equal(updates?.ai, null);
  assert.equal(updates?.notifications, undefined);
  assert.equal((await fixture({revision:'7'}).sdk.security.enforcement.get()).data.service_updated_at, undefined);
});

test('invalid validation preserves missing normalized/digest and canonical evidence day', async () => {
 const result = await fixture({ valid: false, project_revision: '7', errors: [{path:'rules',code:'VALIDATION_FAILED'}], warnings:[], dependencies:[] }).sdk.database.rules.validate({scope:'default',rules});
 assert.equal(result.data.valid,false);
 assert.equal(result.data.digest,undefined);
 assert.equal(result.data.normalized,undefined);
 // Compile-time guard: omitted invalid-result fields cannot be dereferenced.
 if (false) {
  // @ts-expect-error invalid validation may omit digest
  result.data.digest.length;
 }
 const evidence = await fixture({items:[{day:'2026-12-11',service:'storage',policy:'storage.write',count:2}],next_cursor:null}).sdk.security.wouldDeny.list();
 assert.equal(evidence.data.items[0].day,'2026-12-11');
});


test('cleanup-only recovery is typed, explicit, and rejects mixed replay before dispatch',async()=>{
 const request: PlanRequest={base_revision:'9007199254740993',recovery_operation_id:I};
 const f=fixture();await f.sdk.configuration.plan(request,{idempotencyKey:K,ifMatch:'"9007199254740993"'});
 assert.equal(f.calls.length,1);assert.deepEqual(JSON.parse(f.calls[0].init.body as string),request);
 assert.equal((f.calls[0].init.headers as Record<string,string>)['Idempotency-Key'],K);
 for(const mixed of [{...request,commands:[]},{...request,configuration:config}]){
  assert.throws(()=>f.sdk.configuration.plan(mixed as unknown as PlanRequest),ManagementValidationError);
 }
 assert.throws(()=>f.sdk.configuration.plan({base_revision:'1'} as PlanRequest),ManagementValidationError);
 assert.throws(()=>f.sdk.configuration.plan({...request,recovery_operation_id:'invalid'}),ManagementValidationError);
 assert.equal(f.calls.length,1);
 // @ts-expect-error cleanup recovery cannot replay commands
 const badCommands: PlanRequest={...request,commands:[]};void badCommands;
 // @ts-expect-error cleanup recovery cannot include desired configuration
 const badConfiguration: PlanRequest={...request,configuration:config};void badConfiguration;
});
test('physical phase is optional and independent from running operation state',async()=>{
 for(const phase of ['staged','activated','retired','recovered'] as const){
  const operation:Operation={id:I,plan_id:A,project_revision:'9007199254740993',state:'running',phase};
  const f=fixture(operation);const result=await f.sdk.operations.get(I);
  assert.equal(result.data.phase,phase);assert.equal(result.data.state,'running');assert.equal(f.calls.length,1);
 }
 const old=await fixture({id:I,plan_id:A,project_revision:'1',state:'queued'}).sdk.operations.get(I);assert.equal(old.data.phase,undefined);
});


test('optional rule-head adoption stays an exact positive string and omits absent input',async()=>{
 for(const revision of ['1','9007199254740993','9223372036854775807']){
  const f=fixture();const spec={path:'legacy_notes',adopt_rule_head_revision:revision};
  await f.sdk.database.collections.create(spec,mutation);
  assert.deepEqual(JSON.parse(f.calls[0].init.body as string),spec);
  await f.sdk.database.collections.validate(spec);
  assert.deepEqual(JSON.parse(f.calls[1].init.body as string),spec);
  await f.sdk.configuration.plan({configuration:{...config,collections:[spec]},base_revision:'1'});
  assert.equal(JSON.parse(f.calls[2].init.body as string).configuration.collections[0].adopt_rule_head_revision,revision);
 }
 const f=fixture();await f.sdk.database.collections.create({path:'ordinary'},mutation);
 assert.deepEqual(JSON.parse(f.calls[0].init.body as string),{path:'ordinary'});
 for(const revision of ['', '0','00','01','-1','+1','1.0','1e3',' 1','1 ','1\n','1\r','9223372036854775808','99999999999999999999']){
  const spec={path:'legacy_notes',adopt_rule_head_revision:revision};
  assert.throws(()=>f.sdk.database.collections.create(spec,mutation),ManagementValidationError);
  assert.throws(()=>f.sdk.database.collections.validate(spec),ManagementValidationError);
  assert.throws(()=>f.sdk.configuration.plan({configuration:{...config,collections:[spec]},base_revision:'1'}),ManagementValidationError);
  assert.throws(()=>f.sdk.configuration.validate({...config,collections:[spec]}),ManagementValidationError);
 }
 assert.equal(f.calls.length,1);
});

test('management plan recovery identity and physical index outcome fields match Core reads',async()=>{
 const planBody={id:I,project_id:P,digest:'a'.repeat(64),base_revision:'7',expires_at:'2099-01-01T00:00:00Z',commands:[],impact:{},status:'prepared',recovery_operation_id:A};
 const plan=await fixture(planBody).sdk.configuration.getPlan(I);
 const prior:string|undefined=plan.data.recovery_operation_id;
 assert.equal(prior,A);
 const ordinary={...planBody};delete (ordinary as Partial<typeof planBody>).recovery_operation_id;
 assert.equal((await fixture(ordinary).sdk.configuration.getPlan(I)).data.recovery_operation_id,undefined);
 const physical={...index,id:I,revision:'9007199254740993',generation:'9007199254740993',definition_fingerprint:'b'.repeat(64),implementation_state:'managed_pending',state:'failed',status:'error',physical_verified:false,constraint_enforced:false,safe_error:'INDEX_BUILD_FAILED',supported_query_signatures:[]};
 const value=await fixture(physical).sdk.database.indexes.get(I);
 const constrained:boolean=value.data.constraint_enforced;const status:string=value.data.status;const safe:string|undefined=value.data.safe_error;
 assert.equal(constrained,false);assert.equal(status,'error');assert.equal(safe,'INDEX_BUILD_FAILED');
 const progress=await fixture({...physical,status:'future-status',state:'future-state'}).sdk.database.indexes.status(I);
 assert.equal(progress.data.status,'future-status');assert.equal(progress.data.state,'future-state');assert.equal(progress.data.physical_verified,false);assert.equal(progress.data.constraint_enforced,false);assert.equal(progress.data.safe_error,'INDEX_BUILD_FAILED');
 const success={...physical,status:'ready',state:'ready',physical_verified:true,constraint_enforced:true};delete (success as Partial<typeof physical>).safe_error;
 assert.equal((await fixture(success).sdk.database.indexes.status(I)).data.safe_error,undefined);
 assert.equal((await fixture(success).sdk.database.indexes.get(I)).data.constraint_enforced,true);
});

test('would-deny summary reports counts, bounds and coverage', async () => {
 const f = fixture({from:'2026-12-01',to:'2026-12-02',project_revision:'9007199254740993',
  totals:[{policy:'storage.write',count:2}],coverage:{best_effort:true,request_logs:false,tested_flows:[],limitations:['aggregate only']}});
 const view = (await f.sdk.security.wouldDeny.summary({from:'2026-12-01',to:'2026-12-02'})).data;
 assert.deepEqual([view.from,view.to,view.project_revision],['2026-12-01','2026-12-02','9007199254740993']);
 const count: number = view.totals[0].count;
 assert.deepEqual([view.totals[0].policy,count],['storage.write',2]);
 assert.deepEqual([view.coverage.best_effort,view.coverage.request_logs,view.coverage.tested_flows,view.coverage.limitations],[true,false,[],['aggregate only']]);
});
