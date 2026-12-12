'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const voice = require('../voice.cjs');
const git = require('../git.cjs');
const agents = require('../agents.cjs');

test('only an exact confirmation during review can send',()=>{
  assert.equal(voice.command('Patvirtinu siuntimą.'),'draft');
  assert.equal(voice.command('Patvirtinu siuntimą.',true),'confirm');
  for(const phrase of ['nepatvirtinu siuntimo','ne, patvirtinu siuntimą','patvirtinu siuntimą bet palauk','taip','nusiųsk pakeitimus','']) {
    assert.equal(voice.command(phrase,true),'repeat');
  }
  assert.equal(voice.command('Dar nesiųsk!',true),'cancel');
  assert.equal(voice.command('Parodyk pakeitimus.'),'changes');
  assert.equal(voice.command('atidaryk terminalą'),'terminal');
  assert.equal(voice.command('atidaryk failus'),'files');
  assert.equal(voice.command('nusiųsk pakeitimus į GitHub'),'prepare');
});
test('discussing a draft and approving a visible plan are separate voice actions',()=>{
  assert.equal(voice.command('Aptark užduotį.'),'discuss');
  assert.equal(voice.command('Patvirtinu planą.'),'draft');
  assert.equal(voice.command('Patvirtinu planą.',false,true),'approve');
  assert.equal(voice.command('Nepatvirtinu plano',false,true),'draft');
  assert.equal(voice.command('Patvirtinu planą, bet palauk',false,true),'draft');
  assert.equal(voice.command('Patvirtinu siuntimą',false,true),'draft');
  assert.equal(voice.command('Patvirtinu planą',true,true),'repeat');
  assert.equal(voice.command('Aptark užduotį',true,true),'repeat');
});
test('local LIEPA-3 without POW', {skip:!process.env.PO_TEST_WAV},()=>{
  assert.equal(voice.recognizeFile(process.env.PO_TEST_WAV),'parodyk pakeitimus atidaryk failus');
});
test('ordinary text is one prompt argument with no shell',()=>{
  const text='--help $(echo xyz) "mano užduotis"';
  const args=agents.terminalArgs({command:'claude'},text,'');
  assert.equal(args.length,1);assert.ok(args[0].includes(text));assert.ok(!args[0].startsWith('-'));
  assert.doesNotMatch(agents.instructions([{role:'user',text}],'','claude'),/po-create-prd/);
  assert.match(agents.instructions([{role:'user',text}],'/a','codex'),/\$po-create-prd/);
});
test('github addresses are restricted to one destination without credentials',()=>{
  assert.equal(git.repoName('git@github.com:po/kopa.git'),'po/kopa');
  assert.equal(git.repoName('https://github.com/po/kopa.git'),'po/kopa');
  for(const address of ['https://secret@github.com/x/y','https://github.com.fake/foo/bar','https://github.com/po/x\nhttps://github.com/po/y']){
    assert.throws(()=>git.repoName(address))
  }
});
test('review pins outgoing commits, target branch and remote. No network used',async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'po-repo-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const run=(...args)=>git.git(dir,...args);
  await run('init','-b','main');
  await run('config','user.name','Local test');
  await run('config','user.email','test@example.invalid');
  await run('config','commit.gpgsign','false');
  await run('config','core.hooksPath',path.join(dir,'.git','no-hooks'));
  await run('remote','add','origin','git@github.com:po/kopa.git');
  const commit=async name=>{
    fs.writeFileSync(path.join(dir,name),name);
    await run('add','--',name);await run('commit','-m',name);
  };
  await commit('pirmas.txt');
  await run('update-ref','refs/remotes/origin/main','HEAD');
  await assert.rejects(git.summary(dir),/Nėra naujų/);
  await commit('įrašas.txt');
  const review=await git.summary(dir);
  assert.deepEqual(review.files,['įrašas.txt']);
  assert.equal(review.dest,'main');
  const dry=(_, ...args)=>args;
  const args=await git.push(dir,review.id,dry);
  assert.equal(args.at(-1),review.head+':refs/heads/main');
  await run('remote','set-url','origin','git@github.com:po/kitas.git');
  await assert.rejects(git.push(dir,review.id,dry),/Keitėsi/);
  await run('remote','set-url','origin','git@github.com:po/kopa.git');
  await commit('kitas.txt');
  await assert.rejects(git.push(dir,review.id,dry),/Keitėsi/);
  const updated=await git.summary(dir);
  await run('switch','-c','kita');
  await assert.rejects(git.push(dir,updated.id,dry),/Keitėsi/);
});
test('the isolated worker returns local text over IPC', {skip:!process.env.PO_TEST_WAV,timeout:10000},async t=>{
  const child=voice.createWorker(process.env.PO_TEST_WAV);
  t.after(()=>child.kill());
  const [msg]=await require('node:events').once(child,'message');
  assert.deepEqual(msg,{text:'parodyk pakeitimus atidaryk failus'});
});
test('the decoder rejects missing, short and oversized audio without opening a device',()=>{
  for(const sample of [undefined, new Float32Array(2),new Float32Array(960001)]) {
    assert.throws(()=>voice.createWorker(undefined,sample),/trukmė/);
  }
});
test('raw PCM from the desktop app is recognised without microphone access', {skip:!process.env.PO_TEST_WAV,timeout:10000},async t=>{
  const wave=require('sherpa-onnx-node').readWave(process.env.PO_TEST_WAV);
  const child=voice.createWorker(undefined,wave.samples);
  t.after(()=>child.kill());
  const [msg]=await require('node:events').once(child,'message');
  assert.deepEqual(msg,{text:'parodyk pakeitimus atidaryk failus'});
});
