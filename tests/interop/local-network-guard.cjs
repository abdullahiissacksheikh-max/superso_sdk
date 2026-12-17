'use strict';
const {isIP}=require('node:net');
const PHASES=Object.freeze(['subscriber_remote_offer','subscriber_created_answer','subscriber_set_local_answer','publisher_remote_answer','publisher_created_offer','publisher_set_local_offer','unknown']);
const FIELDS=Object.freeze(['whole','line','candidate','origin','connection','rtcp','remote_candidates','media','forbidden','unknown']);
const REASONS=Object.freeze(['shape','line','candidate','candidate_extension','port','address_literal','address_nonloopback','forbidden','unknown']);
function reject(reason='unknown',field='unknown'){
  const error=Error('LOCAL_NETWORK_GUARD');
  Object.defineProperties(error,{guardReason:{value:REASONS.includes(reason)?reason:'unknown'},guardField:{value:FIELDS.includes(field)?field:'unknown'}});
  throw error;
}
function diagnostic(error){
  try{
    const reason=Object.getOwnPropertyDescriptor(error,'guardReason'),field=Object.getOwnPropertyDescriptor(error,'guardField');
    return {field:field&&FIELDS.includes(field.value)?field.value:'unknown',reason:reason&&REASONS.includes(reason.value)?reason.value:'unknown'};
  }catch{return {field:'unknown',reason:'unknown'};}
}
function inField(field,fn){try{return fn();}catch(error){reject(diagnostic(error).reason,field);}}
function diagnostics(){
  const rows=new Map();let truncated=false;
  return {
    note(phase,error){
      phase=PHASES.includes(phase)?phase:'unknown';const {field,reason}=diagnostic(error),key=phase+'|'+field+'|'+reason;
      if(!rows.has(key)&&rows.size>=16){truncated=true;return;}
      const count=rows.get(key)||0;if(count>=65535){truncated=true;return;}rows.set(key,count+1);
    },
    summary(){return {version:'fixed_sdp_guard_v1',rejections:[...rows.entries()].sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0).map(([key,count])=>{const [phase,field,reason]=key.split('|');return {phase,field,reason,count};}),truncated};}
  };
}
function diagnosticSchema(){return {version:'fixed_sdp_guard_v1',phases:[...PHASES],fields:[...FIELDS],reasons:[...REASONS],maxRows:16,maxCount:65535};}
function literal(address, placeholder=false){
  if(typeof address!=='string'||address.includes('%')||!isIP(address))reject('address_literal');
  if(address==='127.0.0.1'||address==='::1')return;
  if(placeholder&&(address==='0.0.0.0'||address==='::'))return;
  reject('address_nonloopback');
}
function port(value){if(!/^\d+$/.test(value)||Number(value)>65535)reject('port');}
function candidate(value, local=false){
  if(typeof value!=='string'||value.length>4096||/[\r\n\0]/.test(value))reject('shape');
  const p=value.trim().split(/\s+/);
  if(p.length<8||!/^candidate:[A-Za-z0-9+/]+$/.test(p[0])||!/^[12]$/.test(p[1])||!/^(udp|tcp)$/i.test(p[2])||!/^\d+$/.test(p[3])||Number(p[3])>4294967295||p[6]!=='typ'||p[7]!=='host'||(p.length-8)%2)reject('candidate');
  port(p[5]);if(Number(p[5])===0)reject('port');
  // Only local native candidates may be deliberately excluded. Hostname,
  // malformed and related-address input always fails before signaling/native.
  if(p[4].includes('%')||!isIP(p[4]))reject('address_literal');
  const allowed=p[4]==='127.0.0.1'||p[4]==='::1';
  const seen=new Set();
  for(let i=8;i<p.length;i+=2){
    const key=p[i],v=p[i+1];if(seen.has(key))reject('candidate_extension');seen.add(key);
    if(key==='raddr')literal(v,true);
    else if(key==='rport')port(v);
    else if(key==='tcptype'){if(!['active','passive','so'].includes(v))reject('candidate_extension');}
    else if(['generation','network-id','network-cost'].includes(key)){if(!/^\d+$/.test(v))reject('candidate_extension');}
    else if(key==='ufrag'){if(!/^[A-Za-z0-9+/]{1,256}$/.test(v))reject('candidate_extension');}
    else reject('candidate_extension');
  }
  if(!allowed&&!local)reject('address_nonloopback');
  return allowed;
}
function sdp(value){
  if(typeof value!=='string'||!value.length||value.length>131072||value.includes('\0'))reject('shape','whole');
  const lines=value.split(/\r?\n/);
  for(const line of lines){
    if(line.length>4096||line.includes('\r'))reject('line','line');
    if(!line)continue;
    if(!/^[a-z]=/.test(line))reject('line','line');
    if(line.startsWith('a=candidate:'))inField('candidate',()=>candidate(line.slice(2)));
    else if(line.startsWith('o=')){
      inField('origin',()=>{const p=line.slice(2).split(/\s+/);if(p.length!==6||p[3]!=='IN'||!['IP4','IP6'].includes(p[4]))reject('shape');literal(p[5],true);});
    }else if(line.startsWith('c=')){
      inField('connection',()=>{const p=line.slice(2).split(/\s+/);if(p.length!==3||p[0]!=='IN'||!['IP4','IP6'].includes(p[1]))reject('shape');literal(p[2],true);});
    }else if(line.startsWith('a=rtcp:')){
      inField('rtcp',()=>{const p=line.slice(7).split(/\s+/);port(p[0]);if(p.length!==1){if(p.length!==4||p[1]!=='IN'||!['IP4','IP6'].includes(p[2]))reject('shape');literal(p[3],true);}});
    }else if(line.startsWith('a=remote-candidates:')){
      inField('remote_candidates',()=>{const p=line.slice(20).split(/\s+/);if(!p.length||p.length%3)reject('shape');for(let i=0;i<p.length;i+=3){if(!/^[12]$/.test(p[i]))reject('shape');literal(p[i+1]);port(p[i+2]);}});
    }else if(line.startsWith('m=')){
      inField('media',()=>{const p=line.slice(2).split(/\s+/);if(p.length<4)reject('shape');port(p[1]);});
    }else if(/^(u=|a=source-filter:|a=ice-server:)/.test(line))reject('forbidden','forbidden');
  }
  // Identity: no SDP reconstruction, candidate removal or IP rewriting.
  return value;
}
function configuration(cfg){
  if(!cfg||cfg.localFixture!==true)reject();
  let u;try{u=new URL(cfg.base);}catch{reject();}
  if(u.protocol!=='http:'||u.username||u.password||u.search||u.hash||u.pathname!=='/v1'||!u.port)reject();
  literal(u.hostname.replace(/^\[|\]$/g,''));
  return {iceServers:[]};
}
module.exports={candidate,sdp,configuration,diagnostic,diagnostics,diagnosticSchema};
