'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const guard=require('./local-network-guard.cjs');
const candidate=ip=>`candidate:1 1 UDP 123 ${ip} 23456 typ host generation 0`;
const base='v=0\r\no=- 1 1 IN IP4 127.0.0.1\r\ns=-\r\nt=0 0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\nc=IN IP4 0.0.0.0\r\na=rtcp:9 IN IP4 0.0.0.0\r\n';
test('explicit local fixture config does not copy ready STUN defaults',()=>{
 assert.deepEqual(guard.configuration({localFixture:true,base:'http://127.0.0.1:12345/v1'}),{iceServers:[]});
 for(const cfg of [{base:'http://127.0.0.1:12345/v1'},{localFixture:true,base:'http://localhost:12345/v1'},{localFixture:true,base:'https://127.0.0.1:12345/v1'},{localFixture:true,base:'http://127.0.0.1:12345/v1?token=private'}])assert.throws(()=>guard.configuration(cfg),/^Error: LOCAL_NETWORK_GUARD$/);
});
test('SDP accepted byte-for-byte with numeric loopback and placeholders',()=>{
 for(const ip of ['127.0.0.1','::1']){const s=base+'a='+candidate(ip)+'\r\n';assert.equal(guard.sdp(s),s);assert.equal(guard.candidate(candidate(ip)),true);}
});
test('only local numeric nonloopback candidates may be counted and dropped',()=>{
 assert.equal(guard.candidate(candidate('192.0.2.1'),true),false);
 assert.throws(()=>guard.candidate(candidate('192.0.2.1')));
 for(const ip of ['fixture.local','example.invalid','fe80::1%en0'])assert.throws(()=>guard.candidate(candidate(ip),true));
});
test('forbidden candidate reaches zero native and signaling calls',()=>{
 for(const value of [candidate('fixture.local'),candidate('192.0.2.1'),candidate('::ffff:192.0.2.1'),candidate('127.0.0.1')+' raddr hidden.invalid',candidate('127.0.0.1')+' raddr 192.0.2.2',candidate('127.0.0.1')+'\n',candidate('127.0.0.1')+' unknown value','x'.repeat(4097)]){
  let calls=0;assert.throws(()=>{guard.candidate(value);calls++;});assert.equal(calls,0);
 }
});
test('forbidden SDP reaches zero native and signaling calls',()=>{
 const cases=[base+'a='+candidate('192.0.2.1')+'\r\n',base+'a='+candidate('fixture.local')+'\r\n',base.replace('c=IN IP4 0.0.0.0','c=IN IP4 hostname.invalid'),base.replace('o=- 1 1 IN IP4 127.0.0.1','o=- 1 1 IN IP4 192.0.2.1'),base+'a=rtcp:9 IN IP4 hidden.invalid\r\n',base+'a=remote-candidates:1 hidden.invalid 99\r\n',base+'u=stun:host.invalid\r\n',base+'a=ice-server:turn:host.invalid\r\n',base+'\0','x'.repeat(131073)];
 for(const value of cases){let calls=0;assert.throws(()=>{guard.sdp(value);calls++;});assert.equal(calls,0);}
});
test('pending candidate validation is required before queue/native admission',()=>{
 const pending=[];assert.throws(()=>{const c=candidate('hostname.invalid');guard.candidate(c);pending.push(c);});assert.equal(pending.length,0);
});
test('SDP rejection reports only fixed field and reason categories',()=>{
 const cases=[
  ['', 'whole','shape'],['bad line\n','line','line'],
  [base+'a='+candidate('192.0.2.1')+'\r\n','candidate','address_nonloopback'],
  [base+'a='+candidate('fixture.invalid')+'\r\n','candidate','address_literal'],
  [base+'a='+candidate('127.0.0.1')+' secret-extension PRIVATE_CANARY\r\n','candidate','candidate_extension'],
  [base.replace('o=- 1 1 IN IP4 127.0.0.1','o=- 1 1 IN IP4 192.0.2.1'),'origin','address_nonloopback'],
  [base.replace('c=IN IP4 0.0.0.0','c=IN IP4 fixture.invalid'),'connection','address_literal'],
  [base+'a=rtcp:99999 IN IP4 0.0.0.0\r\n','rtcp','port'],
  [base+'a=remote-candidates:1 fixture.invalid 12\r\n','remote_candidates','address_literal'],
  [base+'m=audio 99999 UDP/TLS/RTP/SAVPF 111\r\n','media','port'],
  [base+'u=PRIVATE_CANARY\r\n','forbidden','forbidden']
 ];
 for(const [value,field,reason] of cases){let calls=0;try{guard.sdp(value);calls++;assert.fail('admission');}catch(error){assert.equal(error.message,'LOCAL_NETWORK_GUARD');assert.deepEqual(guard.diagnostic(error),{field,reason});}assert.equal(calls,0);}
});
test('diagnostics exclude input values, getters, unknown labels and credentials',()=>{
 const audit=guard.diagnostics();let getters=0;
 const fake={get guardReason(){getters++;return 'PRIVATE_CANARY';},get guardField(){getters++;return 'PRIVATE_CANARY';}};
 audit.note('PRIVATE_CANARY',fake);audit.note('PRIVATE_CANARY',new Proxy({},{getOwnPropertyDescriptor(){throw Error('PRIVATE_CANARY');}}));
 const got=audit.summary();assert.equal(getters,0);assert.equal(JSON.stringify(got).includes('PRIVATE_CANARY'),false);
 assert.deepEqual(got,{version:'fixed_sdp_guard_v1',rejections:[{phase:'unknown',field:'unknown',reason:'unknown',count:2}],truncated:false});
});
test('diagnostic phase counts are deterministic and capped without changing SDP decisions',()=>{
 let error;try{guard.sdp(base+'a='+candidate('192.0.2.1')+'\r\n');}catch(value){error=value;}
 const a=guard.diagnostics(),b=guard.diagnostics();
 for(const phase of ['subscriber_set_local_answer','subscriber_created_answer'])a.note(phase,error);
 for(const phase of ['subscriber_created_answer','subscriber_set_local_answer'])b.note(phase,error);
 assert.deepEqual(a.summary(),b.summary());
 const capped=guard.diagnostics();for(let i=0;i<65536;i++)capped.note('subscriber_created_answer',error);
 assert.equal(capped.summary().rejections[0].count,65535);assert.equal(capped.summary().truncated,true);
 const many=guard.diagnostics(),schema=guard.diagnosticSchema();
 for(const phase of schema.phases)for(const field of schema.fields){const value=Error('PRIVATE_CANARY');Object.defineProperties(value,{guardReason:{value:'shape'},guardField:{value:field}});many.note(phase,value);}
 assert.equal(many.summary().rejections.length,16);assert.equal(many.summary().truncated,true);
 assert.equal(guard.sdp(base),base);
});
