// Private pipe from TestMediaHTTPClients. No credentials in argv or output.
const {HttpClient} = require('../../.test-build/src/client');
const {SupersoConfig} = require('../../.test-build/src/config');
const {MediaModule} = require('../../.test-build/src/media');
let step = 0;
async function run() {
  const f=JSON.parse(require('node:fs').readFileSync(0,'utf8'));
  if(!/^http:\/\/127\.0\.0\.1:\d+\/v1$/.test(f.base)) throw Error();
  const media = new MediaModule(new HttpClient(new SupersoConfig({baseUrl:f.base,apiKey:f.key,accessToken:f.user})));
  const s=f.session;
  media.participantTokens.set({sessionId:s,participantId:f.pid,token:f.proof,expiresAt:new Date(Date.now()+60000).toISOString()});
  step=1;
  if((await media.sessions.get(s)).id!==s) throw Error();
  step=2;
  await media.sessions.setConsent(s,{consent_state:'granted',scope:['audio']});
  const consent=await media.sessions.getConsent(s,f.pid);
  if(consent.participant_id!==f.pid||consent.scope.join()!=='audio') throw Error();
  step=3;
  if((await media.sessions.recordingStatus(s)).recording!==false) throw Error();
  step=4;
  const src=await media.rtmp.create(s,{name:'js-qa'});
  const next=await media.rtmp.regenerateKey(s,src.id);
  if(next.name!==src.name||!next.stream_key||next.stream_key===src.stream_key) throw Error();
  await media.rtmp.delete(s,src.id);
  step=5;
  const job=await media.ai.request(s,{purpose:'summary'});
  if(job.state!=='pending'||job.project_id!==f.project) throw Error();
  await media.ai.cancel(s,job.id);
  if((await media.ai.get(s,job.id)).state!=='cancelled') throw Error();
  step=6;
  const leg=await media.sip.dial(s,{phone_number:'+12025550123',provider:'internal'});
  if(leg.carrier_provider!=='internal') throw Error();
  await media.sip.hangup(s,leg.id);
  if(!(await media.sip.listLegs(s)).some(x=>x.id===leg.id&&x.state==='ended')) throw Error();
  step=7;
  let refused=false;
  try { await media.sessions.getConsent(s,f.foreign); } catch(e) { refused=e.status===404; }
  if(!refused) throw Error();
}
run().then(()=>process.stdout.write('ok')).catch(()=>{process.stdout.write(String(step));process.exitCode=1;});
