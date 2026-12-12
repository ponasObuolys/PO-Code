'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const bundled = fs.existsSync(path.join(__dirname,'liepa','tokens.txt'));
const modelDir = bundled ? path.join(__dirname,'liepa') : path.resolve(__dirname, '../../.build/liepa');
const files = {
  'model.int8.onnx': '7bdc56720e941679d91e0d9ce17eff46f6ef91e09be0f3f31840fe8902e20436',
  'tokens.txt': 'ce34612fa62d0e8fc8bbc3438c2bfea3aa6c10e19248a9157a5fd1dd739e6f91'
};
function available() {
  return Object.keys(files).every(name => fs.existsSync(path.join(modelDir, name)));
}
function recognize(wave) {
  if (!available()) throw Error('Trūksta vietinio LIEPA-3 modelio.');
  if (!wave || !wave.samples?.length || wave.samples.length > wave.sampleRate * 65) throw Error('Reikia iki minutės trukmės garso įrašo.');
  const sr = require('sherpa-onnx-node');
  const recognizer = new sr.OfflineRecognizer({
    featConfig: {sampleRate: 16000, featureDim: 80},
    modelConfig: {
      zipformerCtc: { model: path.join(modelDir,'model.int8.onnx') },
      tokens: path.join(modelDir,'tokens.txt'), provider: 'cpu', numThreads: 3
    }
  });
  const stream = recognizer.createStream();
  stream.acceptWaveform(wave);
  recognizer.decode(stream);
  return recognizer.getResult(stream).text.trim();
}
function recognizeFile(file) {
  if (fs.statSync(file).size > 16 * 1024 * 1024) throw Error('WAV failas per didelis.');
  return recognize(require('sherpa-onnx-node').readWave(file));
}
function command(text, awaitingPush = false, awaitingPlan = false) {
  const clean = text.trim().toLocaleLowerCase('lt').replace(/[.,!?]+$/u,'').replace(/\s+/gu,' ');
  if (awaitingPush) {
    if (clean === 'patvirtinu siuntimą') return 'confirm';
    if (['nesiųsk','dar nesiųsk','atšaukti','atšauk siuntimą'].includes(clean)) return 'cancel';
    return 'repeat';
  }
  if (awaitingPlan && clean === 'patvirtinu planą') return 'approve';
  return new Map([
    ['aptark užduotį','discuss'],['pateik užduotį aptarti','discuss'],
    ['sustabdyk aptarimą','abort'],
    ['parodyk failus','files'],['atidaryk failus','files'],
    ['parodyk pakeitimus','changes'],['atidaryk pakeitimus','changes'],['parodyk kas pasikeitė','changes'],
    ['atidaryk terminalą','terminal'],['atidaryk projektą','folder'],
    ['parodyk siuntimo santrauką','prepare'],['nusiųsk pakeitimus','prepare'],
    ['nusiųsk pakeitimus į github','prepare'],['nusiųsk pakeitimus į git habą','prepare']
  ]).get(clean) || 'draft';
}
// This subprocess can only decode the audio passed to it. It never opens a microphone.
function createWorker(file,samples){
  if (!file && (!(samples instanceof Float32Array) || samples.length < 3200 || samples.length > 960000)) {
    throw Error('Netinkama garso įrašo trukmė.');
  }
  const node=bundled ? path.join(__dirname,'runtime',process.platform==='win32'?'node.exe':'node')
    : process.env.PO_CODE_NODE || (!process.versions.electron && process.execPath);
  if(!node || !path.isAbsolute(node)) throw Error('Balso moduliui paleisk programą per PO-Code paleidiklį.');
  const env={};
  for (const key of ['PATH','SystemRoot','WINDIR','TEMP','TMPDIR','TMP','HOME','USERPROFILE','LANG']) {
    if(process.env[key])env[key]=process.env[key];
  }
  const child=require('node:child_process').fork(__filename,file?[file]:[],{
    cwd:__dirname,execPath:node,execArgv:[],silent:true,env
  });
  if(!file){
    // Electron and the local Node executable can run different V8 versions.
    // Transfer only native-endian float samples over a private pipe.
    child.stdin.on('error',()=>{});
    child.stdin.end(Buffer.from(samples.buffer,samples.byteOffset,samples.byteLength));
  }
  return child;
}
async function receiveAudio(){
  const audio=new Float32Array(960000);
  const bytes=new Uint8Array(audio.buffer);
  let length=0;
  for await (const chunk of process.stdin){
    if(length+chunk.length>bytes.length)throw Error('Per ilgas įrašas.');
    bytes.set(chunk,length);
    length+=chunk.length;
  }
  if(length<12800||length%4)throw Error('Netinkamas įrašas.');
  return recognize({samples:audio.subarray(0,length/4),sampleRate:16000});
}
async function install() {
  fs.mkdirSync(modelDir,{recursive:true});
  for (const [file,digest] of Object.entries(files)) {
    const target = path.join(modelDir,file);
    const hash = data => crypto.createHash('sha256').update(data).digest('hex');
    if (fs.existsSync(target) && hash(fs.readFileSync(target))===digest) continue;
    const r = await fetch('https://huggingface.co/vdu-liepa3/liepa3.zipformer-ctc.v01/resolve/main/model/'+file);
    if (!r.ok) throw Error('Nepavyko gauti modelio: '+r.status);
    const bytes = Buffer.from(await r.arrayBuffer());
    if (hash(bytes)!==digest) throw Error('Modelio kontrolinė suma nesutampa.');
    fs.writeFileSync(target,bytes);
  }
}
if (require.main === module) {
  if (process.argv[2]==='--install') install().catch(e=>{ console.error(e.message); process.exitCode=1; });
  else if (process.send) {
    const reply = data => process.send(data,()=>process.exit(0));
    Promise.resolve().then(()=>process.argv[2]?recognizeFile(process.argv[2]):receiveAudio())
      .then(text=>reply({text}),err=>reply({error:err.message}));
  } else console.log(recognizeFile(process.argv[2]));
}
module.exports = {command,available,recognizeFile,createWorker,files};
