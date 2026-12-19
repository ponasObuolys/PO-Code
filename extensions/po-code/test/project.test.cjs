'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const voice = require('../voice.cjs');
const git = require('../git.cjs');
const agents = require('../agents.cjs');
const {findPow,validPow,purchaseUrl} = require('../pow.cjs');

function windowsAgents(t) {
	const home = fs.mkdtempSync(path.join(os.tmpdir(), 'po-agents '));
	t.after(() => fs.rmSync(home, { recursive: true, force: true }));
	const appData = path.join(home, 'AppData', 'Roaming');
	const npm = path.join(appData, 'npm');
	function write(file, content = '') {
		fs.mkdirSync(path.dirname(file), { recursive: true });
		fs.writeFileSync(file, content, { mode: 0o755 });
		return file;
	}
	function install(command, name, entry, shim = '.cmd') {
		const root = path.join(npm, 'node_modules', name);
		write(path.join(npm, command + shim));
		write(path.join(root, 'package.json'), JSON.stringify({ name, bin: { [command]: entry } }));
		return write(path.join(root, entry));
	}
	const discover = env => agents.discover({ windows: true, home, env });
	return { home, appData, npm, write, install, discover };
}

test('Windows finds npm commands on a quoted Path and alongside a native installation', t => {
	const { home, npm, write, install, discover } = windowsAgents(t);
	const node = write(path.join(home, 'Node JS', 'node.exe'));
	const claude = write(path.join(home, '.local', 'bin', 'claude.exe'));
	const codex = install('codex', '@openai/codex', 'bin/codex.js');
	const gemini = install('gemini', '@google/gemini-cli', 'bundle/gemini.js');
	const env = { Path: '"' + npm + '";' + path.dirname(node) };
	assert.deepEqual(discover(env), {
		claude: { command: 'claude', title: 'Claude Code', file: claude },
		codex: { command: 'codex', title: 'Codex', file: node, script: codex },
		gemini: { command: 'gemini', title: 'Gemini', file: node, script: gemini }
	});
	const native = write(path.join(npm, 'codex.exe'));
	const agy = write(path.join(npm, 'agy.exe'));
	assert.deepEqual(discover(env).codex, { command: 'codex', title: 'Codex', file: native });
	assert.deepEqual(discover(env).gemini, { command: 'agy', title: 'Gemini', file: agy });
});

test('Windows checks standard install locations even if the application inherited an older PATH', t => {
	const { home, appData, npm, write, install, discover } = windowsAgents(t);
	const local = path.join(home, 'AppData', 'Local');
	const codex = write(path.join(local, 'Programs', 'OpenAI', 'Codex', 'bin', 'codex.exe'));
	const node = write(path.join(npm, 'node.exe'));
	const gemini = install('gemini', '@google/gemini-cli', 'dist/index.js', '.ps1');
	const claude = install('claude', '@anthropic-ai/claude-code', 'bin/claude.exe');
	const found = discover({ APPDATA: appData, LOCALAPPDATA: local });
	assert.deepEqual([found.claude.file, found.codex.file, found.gemini.file, found.gemini.script], [claude, codex, node, gemini]);
	assert.deepEqual(agents.terminalArgs(found.gemini, '', ''), [gemini]);
});

test('Windows ignores broken npm installs, unknown wrappers, relative paths and directories', t => {
	const { npm, write, discover } = windowsAgents(t);
	const pkg = path.join(npm, 'node_modules', '@openai', 'codex');
	const manifest = path.join(pkg, 'package.json');
	write(path.join(npm, 'node.exe'));
	write(path.join(npm, 'codex.cmd'));
	write(path.join(npm, 'gemini.bat'));
	write(path.join(pkg, '..', 'outside.js'));
	fs.mkdirSync(path.join(npm, 'claude.exe'));
	for (const content of ['{', '{"name":"@openai/codex","bin":"missing.js"}', '{"name":"@openai/codex","bin":"../outside.js"}', '{"name":"other","bin":"cli.js"}']) {
		write(manifest, content);
		write(path.join(pkg, 'cli.js'));
		assert.deepEqual(discover({ PATH: ';;.;' + npm }), {});
	}
	assert.deepEqual(discover({ PATH: path.relative(process.cwd(), npm), APPDATA: '.' }), {});
});

test('Codex npm passes the script and prompt as separate arguments and sends discussion text over stdin', async t => {
	const { home, appData, npm, write, install, discover } = windowsAgents(t);
	write(path.join(npm, 'node.exe'));
	const script = install('codex', '@openai/codex', 'bin/codex.js');
	write(script, [
		'let input = "";',
		'process.stdin.setEncoding("utf8").on("data", chunk => input += chunk).on("end", () => {',
		'  const text = JSON.stringify({ args: process.argv.slice(2), input });',
		'  console.log(JSON.stringify({ type: "item.completed", item: { type: "agent_message", text } }));',
		'});'
	].join('\n'));
	const agent = discover({ APPDATA: appData }).codex;
	const text = 'Pakeisk "Ąžuolas" & %PATH% | <tekstas>\nAntroji eilutė';
	const history = [{ role: 'user', text }];
	const args = agents.terminalArgs(agent, text, '');
	assert.deepEqual(args, [script, ...agents.terminalArgs({ command: 'codex' }, text, '')]);
	const result = await agents.ask({ ...agent, file: process.execPath }, home, history, '', undefined, () => {});
	assert.deepEqual(JSON.parse(result), {
		args: ['exec', '--sandbox', 'read-only', '--json', '--ephemeral', '--skip-git-repo-check', '-'],
		input: agents.instructions(history, '', 'codex')
	});
});

function powHome(t){
  const home=fs.mkdtempSync(path.join(os.tmpdir(),'po-discovery-'));
  t.after(()=>fs.rmSync(home,{recursive:true,force:true}));
  function install(base,version){
    const root=path.join(home,base,'plugins/cache/ponas-obuolys-workflow/ponas-obuolys',version);
    for(const file of ['commands/po-create-prd.md','commands/po-process-tasks.md','skills/po-create-prd/SKILL.md','.claude-plugin/plugin.json']){
      const target=path.join(root,file);
      fs.mkdirSync(path.dirname(target),{recursive:true});
      fs.writeFileSync(target,file.endsWith('.json')?'{"name":"ponas-obuolys"}':'test');
    }
    return root;
  }
  return {home,install,find:(options={})=>findPow({home,env:{},...options})};
}

test('POW prefers the selected agent and the newest complete version, then the other installation',t=>{
  const {find,install}=powHome(t);
  assert.equal(find(),'');
  const codex=install('.codex','4.1.0');
  assert.equal(find({agent:'claude'}),codex);
  install('.claude','4.9.9');
  const latest=install('.claude','4.10.0');
  const partial=install('.claude','5.1.0');
  fs.unlinkSync(path.join(partial,'commands/po-create-prd.md'));
  assert.equal(find({agent:'claude'}),latest);
  assert.equal(find({agent:'codex'}),codex);
  assert.equal(find({agent:'codex',saved:latest}),latest);
  assert.equal(find({configured:codex,saved:partial}),codex);
  assert.equal(purchaseUrl,'https://ponasobuolys.lt/irankiai/ponas-obuolys-workflow');
});

test('POW respects custom plugin homes and rejects an unrelated or malformed manifest',t=>{
  const {find,home,install}=powHome(t);
  const claude=install('custom claude','4.0.0');
  const codex=install('custom codex','4.0.0');
  const env={CLAUDE_CONFIG_DIR:path.join(home,'custom claude'),CODEX_HOME:path.join(home,'custom codex')};
  assert.equal(find({env,agent:'claude'}),claude);
  assert.equal(find({env,agent:'codex'}),codex);
  assert.equal(find({env:{CODEX_HOME:'custom codex'},saved:'.'}),'');
  assert(!validPow(null));
  for(const manifest of ['{','{"name":"other"}']){
    fs.writeFileSync(path.join(claude,'.claude-plugin/plugin.json'),manifest);
    assert(!validPow(claude));
    assert.equal(find({env,agent:'claude'}),codex);
  }
  assert.equal(find({configured:claude}),'');
});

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
