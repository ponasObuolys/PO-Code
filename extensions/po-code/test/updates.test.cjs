'use strict';
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const crypto=require('node:crypto');
const assert=require('node:assert/strict');
const test=require('node:test');
const {selectUpdate,check,download,newer,packageName,registerUpdates,updateTarget}=require('../updates.cjs');
const {createFeed}=require('../../../scripts/po-updates.cjs');

const {publicKey,privateKey}=crypto.generateKeyPairSync('ed25519');
const config={repository:'pavyzdys/PO-Code',publicKey:publicKey.export({type:'spki',format:'pem'})};
const platforms=[['darwin-arm64','pkg'],['win32-x64','msi'],['linux-x64','deb']];
function fixture(t) {
	const dir=fs.mkdtempSync(path.join(os.tmpdir(),'po-update-test-'));
	t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
	const files=platforms.map(([target,ext])=>{
		const file=path.join(dir,packageName('0.10.0',target,ext));
		fs.writeFileSync(file,'Neįdiegiamas bandomasis failas '+target);
		return file;
	});
	return {dir,files,feed:createFeed(config,'0.10.0',files,privateKey)};
}

test('signed release selects the correct installer on each platform without contacting GitHub',async t=>{
	const {dir,files,feed}=fixture(t);
	for(const [i,[platform]] of platforms.entries()){
		const update=await check(config,'0.2.0',platform,undefined,async url=>{
			assert.equal(url,'https://github.com/pavyzdys/PO-Code/releases/latest/download/PO-Code-update.json');
			return new Response(JSON.stringify(feed));
		});
		assert.equal(update.url,'https://github.com/pavyzdys/PO-Code/releases/download/v0.10.0/'+path.basename(files[i]));
		const file=await download(update,undefined,async()=>new Response(fs.readFileSync(files[i])),dir);
		assert.deepEqual(fs.readFileSync(file),fs.readFileSync(files[i]));
	}
});

test('direct installers coexist with legacy update packages and never switch the Linux format',t=>{
	const {dir,files}=fixture(t);
	const formats=[['darwin-arm64','dmg'],['win32-x64','exe'],['linux-x64','rpm']];
	for(const [platform,ext] of formats){
		const file=path.join(dir,packageName('0.10.0',platform,ext));
		fs.writeFileSync(file,ext);
		files.push(file);
	}
	const feed=createFeed(config,'0.10.0',files,privateKey);
	const select=target=>selectUpdate(feed,config,'0.5.0',target).name;
	for(const [platform,ext] of platforms)assert.equal(select(platform),packageName('0.10.0',platform,ext));
	for(const [platform,ext] of formats)assert.equal(select(platform+'-'+ext),packageName('0.10.0',platform,ext));
	assert.ok(select(updateTarget('linux','x64',true)).endsWith('.rpm'));
	assert.ok(select(updateTarget('linux','x64',false)).endsWith('.deb'));
	assert.ok(select(updateTarget('win32','x64')).endsWith('.exe'));
	assert.ok(select(updateTarget('darwin','arm64')).endsWith('.pkg'));
	assert.throws(()=>createFeed(config,'0.10.0',[...files,files.at(-1)],privateKey),/Pasikartojantis/);
	assert.throws(()=>packageName('0.10.0','darwin-arm64','exe'));
	assert.throws(()=>packageName('0.10.0','win32-x64','dmg'));
});

test('rejects forged metadata, the wrong channel, invalid platform and rollbacks',t=>{
	const {feed}=fixture(t);
	assert.throws(()=>selectUpdate({...feed,data:feed.data.replace('0.10.0','9.0.0')},config,'0.2.0','linux-x64'),/parašo/);
	assert.throws(()=>selectUpdate(feed,{...config,repository:'kita/PO-Code'},'0.2.0','darwin-arm64'),/saugyklai/);
	assert.throws(()=>selectUpdate(feed,config,'0.2.0','darwin-x64'),/neparuoštas/);
	assert.throws(()=>packageName('1.0.0','darwin-x64','exe'));
	assert.throws(()=>newer('0.3.0-beta.1','0.2.0'));
	assert.equal(selectUpdate(feed,config,'0.10.0','linux-x64'),undefined);
	assert.equal(selectUpdate(feed,config,'1.0.0','linux-x64'),undefined);
});

test('does not keep truncated or changed installers',async t=>{
	const {dir,feed}=fixture(t);
	const update=selectUpdate(feed,config,'0.1.0','darwin-arm64');
	for(const length of [1,update.bytes,update.bytes+1]){
		await assert.rejects(download(update,undefined,async()=>new Response(Buffer.alloc(length)),dir));
	}
	assert.equal(fs.readdirSync(dir).length,platforms.length);
});

test('only signed notes for the offered version can be previewed, older feeds remain readable',t=>{
	const {files,feed}=fixture(t);
	const notes='## 0.10.0 – 2026-12-13\n### Naujos funkcijos\n- Skaityti.';
	const target='linux-x64';
	const select=value=>selectUpdate(value,config,'0.1.0',target);
	assert.equal(select(feed).notes,undefined);
	const signed=createFeed(config,'0.10.0',files,privateKey,notes);
	assert.equal(select(signed).notes.groups[0].items[0],'Skaityti.');
	assert.throws(()=>select({...signed,data:signed.data.replace('Skaityti','Rašyti')}),/parašo/);
	assert.throws(()=>createFeed(config,'0.10.0',files,privateKey,notes.replace('0.10.0','0.9.9')),/versija/);
	assert.throws(()=>createFeed(config,'0.10.0',files,privateKey,notes+'x'.repeat(65536)),/per ilgas/);
});

test('local history works offline, upgrades are shown once and downgrades keep the newest seen version',async t=>{
	const current=require('../package.json').version;
	const subscriptions=[],views=[],commands={},prefs=new Map();
	t.after(()=>subscriptions.forEach(d=>d.dispose()));
	const disposable={dispose(){}};
	const start=()=>registerUpdates({
		window:{showWarningMessage:assert.fail},
		commands:{registerCommand:(k,fn)=>{commands[k]=fn;return disposable}},
		workspace:{onDidChangeConfiguration:()=>disposable}
	},{subscriptions,globalState:{get:k=>prefs.get(k),update:(k,v)=>prefs.set(k,v)}},
	{channel:{},showNotes:data=>views.push(data),request:assert.fail});
	await start().onReady();
	assert.equal(prefs.get('po.lastVersion'),current);
	assert.equal(views.length,0);
	prefs.set('po.lastVersion','0.1.0');
	const app=start();
	await Promise.all([app.onReady(),app.onReady()]);
	await start().onReady();
	assert.deepEqual(views.map(v=>v.view),['current']);
	prefs.set('po.lastVersion','9999.0.0');
	await start().onReady();
	assert.equal(prefs.get('po.lastVersion'),'9999.0.0');
	await commands['poCode.versionHistory']();
	await commands['poCode.whatsNew']();
	assert.deepEqual(views.map(v=>v.view),['current','history','current']);
	assert.equal(views[1].entries.at(-1).version,'0.1.0');
	assert.equal(views[1].entries[0].version,current);
	prefs.delete('po.lastVersion');
	prefs.set('po.lastChecked',Date.now());
	await start().onReady();
	assert.equal(views.length,4);
});

test('an unconfigured development build explains its status without requesting a download',async t=>{
	const commands={};
	const displayed=[];
	const disposable={dispose(){}};
	const subscriptions=[];
	registerUpdates({
		window:{showInformationMessage:m=>displayed.push(m)},
		workspace:{onDidChangeConfiguration:()=>disposable},
		commands:{registerCommand:(k,action)=>{commands[k]=action;return disposable;}}
	},{globalState:{},subscriptions},{channel:{}});
	await commands['poCode.checkUpdates']();
	assert.match(displayed.join(''),/nesusieta/);
	for(const d of subscriptions)d.dispose();
});

test('a configured channel with only drafts does not offer a download',async()=>{
	await assert.rejects(check(config,'0.2.0','darwin-arm64',undefined,
		async()=>new Response('Not Found',{status:404})),{code:'NO_RELEASE'});
});

test('daily checks respect opt-out, defer installation and only open verified packages after approval',async t=>{
	const {dir,files}=fixture(t);
	const current=require('../package.json').version;
	const next=require('../../../scripts/po-version.cjs').nextVersion(current,'patch');
	const target='darwin-arm64';
	const name=packageName(next,target,'pkg');
	const file=path.join(dir,name);
	fs.copyFileSync(files[0],file);
	const feed=createFeed(config,next,[file],privateKey,'## '+next+' – 2026-12-13\n### Saugumas\n- Tikrinamas parašas.');
	let acceptPreview=false;
	const menu={};
	const opened=[];
	const requests=[];
	const state=new Map();
	const subscriptions=[];
	t.after(()=>subscriptions.forEach(d=>d.dispose()));
	let enabled=true;
	let answer='Vėliau';
	let time=Date.now();
	t.mock.method(Date,'now',()=>time);
	const disposable={dispose(){}};
	const app=registerUpdates({
		window:{
			showInformationMessage:async (message,...choices)=>{
				assert.match(message,/naujinimas/);
				assert.ok(choices.includes(answer));
				return answer;
			},
			showWarningMessage:assert.fail,
			withProgress:async (_,task)=>task(null,{onCancellationRequested:()=>disposable})
		},
		workspace:{
			getConfiguration:()=>({get:()=>enabled,update:(_,value)=>{enabled=value;}}),
			onDidChangeConfiguration:()=>disposable
		},
		commands:{registerCommand:(k,action)=>{menu[k]=action;return disposable;}},
		ProgressLocation:{Notification:15}
	},{subscriptions,globalState:{get:key=>state.get(key)??0,update:(key,value)=>state.set(key,value)}},{
		channel:config,platform:target,directory:dir,
		showNotes:async data=>{
			assert.deepEqual(Object.keys(data).sort(),['current','entries','size','view']);
			assert.equal(data.view,'preview');
			assert.equal(data.entries[0].version,next);
			assert.equal(data.entries[0].groups[0].items[0],'Tikrinamas parašas.');
			return acceptPreview;
		},
		request:async url=>{
			requests.push(url);
			return new Response(url.endsWith(name)?fs.readFileSync(file):JSON.stringify(feed));
		},
		install:async installer=>opened.push(installer)
	});
	await app.checkIfDue();
	assert.equal(requests.length,1);
	assert.deepEqual(opened,[]);
	time+=24*3600000-1;
	await app.checkIfDue();
	assert.equal(requests.length,1);
	time+=1;
	await app.checkIfDue();
	assert.equal(requests.length,2);
	enabled=false;
	time+=24*3600000;
	await app.checkIfDue();
	assert.equal(requests.length,2);
	answer='Peržiūrėti pakeitimus';
	await menu['poCode.checkUpdates']();
	assert.equal(requests.length,3);
	assert.deepEqual(opened,[]);
	acceptPreview=true;
	await menu['poCode.checkUpdates']();
	assert.equal(requests.length,5);
	assert.equal(opened.length,1);
	assert.equal(path.basename(opened[0]),name);
	assert.deepEqual(fs.readFileSync(opened[0]),fs.readFileSync(file));
	answer='Atsisiųsti ir diegti';
	await menu['poCode.checkUpdates']();
	assert.equal(opened.length,2);
});
