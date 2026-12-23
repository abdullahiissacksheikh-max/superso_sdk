/** Run from the repository root after npm test in supersosdk and flutter pub get in superso_flutter_sdk. Requires Node 24, Dart and FFmpeg. */
const { MediaFrameCipher }=require('../../.test-build/src/media/e2ee-crypto.js');
const {execFileSync}=require('node:child_process');
const assert=require('node:assert/strict');
const key=n=>crypto.subtle.importKey('raw',new Uint8Array(32).fill(n),'AES-GCM',false,['encrypt','decrypt']);
(async()=>{
 const raw=execFileSync('ffmpeg',['-loglevel','error','-f','lavfi','-i','testsrc2=size=128x96:rate=8','-frames:v','8','-c:v','libvpx','-f','ivf','pipe:1']);
 const writer=new MediaFrameCipher(await key(7),4), reader=new MediaFrameCipher(await key(8),4);
 let cursor=32; const frames=[];
 while(cursor<raw.length) {
   const size=raw.readUInt32LE(cursor);cursor+=12;
   frames.push({data:new Uint8Array(raw.subarray(cursor,cursor+size)).buffer}); cursor+=size
 }
 const packets=[];
 await writer.attach({createEncodedStreams(){return {readable:ReadableStream.from(frames), writable:new WritableStream({async write(frame){
   packets.push(Buffer.from(frame.data).toString('base64'));
   if(packets.length===4)await writer.rotate(await key(9),5);
 }})}}},'send');
 const back=execFileSync('dart',['superso_flutter_sdk/tool/media_frame_interop.dart'],{input:packets.join('\n')+'\n'}).toString().trim().split('\n');
 let counter=0;cursor=32;
 for (const packet of back){
   if(counter===4)reader.rotate(await key(10),5);
   const size=raw.readUInt32LE(cursor);cursor+=12;
   assert.deepEqual(Buffer.from(await reader.open(new Uint8Array(Buffer.from(packet,'base64')))),raw.subarray(cursor,cursor+size)); cursor+=size;counter++;
 }
 assert.equal(counter,8);console.log('8 VP8 frames sent through JS encoded transform -> Dart authenticated decrypt/re-encrypt -> JS plaintext equality across two epochs');
})()
