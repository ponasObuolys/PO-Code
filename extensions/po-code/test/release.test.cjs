'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const test = require('node:test');
const {nextVersion,verify}=require('../../../scripts/po-version.cjs');
const root=path.resolve(__dirname,'../../..');
const read=name=>fs.readFileSync(path.join(root,name),'utf8');
const version=JSON.parse(read('product.json')).poCodeVersion;
const translations=read('src/vs/poLithuanian.ts');
const messages=JSON.parse(translations.slice(translations.indexOf('= {')+2,translations.lastIndexOf('};')+1));

test('product, panel, changelog and release tag agree',()=>{
	assert(verify('v'+version));
	assert.throws(()=>verify('v'+nextVersion(version,'patch')));
	assert.throws(()=>verify('v0.1.1;exit'));
	assert.equal(nextVersion('0.2.9','patch'),'0.2.10');
	assert.equal(nextVersion('0.2.9','minor'),'0.3.0');
	assert.equal(nextVersion('0.2.9','major'),'1.0.0');
	assert.throws(()=>nextVersion('01.0.0','major'));
	assert.throws(()=>nextVersion('1.0.0','edit'));
});
test('history parses CRLF and excludes drafts, duplicate versions and invalid sections',()=>{
	const {parseChangelog}=require('../changelog.cjs');
	const entry='## 2.0.0 – 2026-12-13\n\n### Patobulinimai\n\n- Greičiau.';
	const draft='## Dar neišleista\n\n### Pastabos\n\n- Dar ruošiama.\n\n';
	const result=parseChangelog((draft+entry).replaceAll('\n','\r\n'),'2.0.0');
	assert.equal(result.latest,entry);
	assert.equal(result.entries.length,1);
	assert.equal(result.entries[0].groups[0].kind,'improvement');
	for(const invalid of [entry+'\n'+entry,entry.replace('12-13','02-31'),entry.replace('Patobulinimai','Kita'),
		entry.replace('- Greičiau.',''),entry.replace('2.0.0','2.1.0')]){
		assert.throws(()=>parseChangelog(invalid,'2.0.0'));
	}
});
test('appearance follows the system, persists a manual choice, and honors settings changes',async()=>{
	const {registerAppearance,defaults}=require('../appearance.cjs');
	const values={...defaults};
	const global=1;
	const commands={};
	let changed,selection;
	const workspace={
		getConfiguration:section=>({
			get:(k,d)=>values[section+'.'+k]??d,
			inspect:k=>({globalValue:values[section+'.'+k]}),
			update:async(k,v,target)=>{
				assert.equal(target,global);
				values[section+'.'+k]=v;
				changed({affectsConfiguration:id=>id===section+'.'+k});
			}
		}),
		onDidChangeConfiguration:listener=>{changed=listener}
	};
	const start=()=>registerAppearance({
		workspace,ConfigurationTarget:{Global:global},
		commands:{registerCommand:(id,fn)=>{commands[id]=fn}},
		window:{
			showWarningMessage:assert.fail,
			showQuickPick:async options=>{
				assert.deepEqual(options.map(x=>x.label),['Pagal sistemą','Tamsi','Šviesi']);
				return options.find(x=>x.id===selection);
			}
		}
	},{subscriptions:[]});
	const appearance=start();
	assert.equal(appearance.label(),'Pagal sistemą');
	selection='dark';
	await commands['poCode.appearance']();
	assert.equal(values['window.autoDetectColorScheme'],false);
	assert.equal(values['workbench.colorTheme'],defaults['workbench.preferredDarkColorTheme']);
	const restarted=start();
	assert.equal(restarted.label(),'Tamsi');
	await workspace.getConfiguration('poCode').update('appearance','light',global);
	await new Promise(resolve=>setImmediate(resolve));
	assert.equal(restarted.label(),'Šviesi');
	assert.equal(values['workbench.colorTheme'],defaults['workbench.preferredLightColorTheme']);
	selection='system';
	await restarted.choose();
	assert.equal(values['window.autoDetectColorScheme'],true);
	for(const theme of require('../package.json').contributes.themes){
		const file=path.resolve(__dirname,'..',theme.path);
		assert.equal(require(file).name,theme.id);
		assert(fs.existsSync(path.resolve(path.dirname(file),require(file).include)));
	}
});
// The optional tooltip on a Markdown command link is translatable prose.
// Match only plain-text tooltips. Never strip command IDs, arguments or placeholders.
function tokens(value){
	const syntax=value.match(/\{[\w.:-]+\}|\$\([\w-]+\)|`[^`\n]*`|\]\([^)\n]*\)|#[\w.-]+#/g)||[];
	return syntax.map(item=>item.replace(/^(\]\(command:[\w.-]+) '[\p{L} „“]+'\)$/u,"$1 '…')")).sort();
}
test('translated command hints must preserve the action and its arguments',()=>{
	const source=tokens("[Clone](command:git.clone 'Clone repository')");
	assert.deepEqual(tokens("[Klonuoti](command:git.clone 'Klonuoti saugyklą')"),source);
	assert.notDeepEqual(tokens("[Klonuoti](command:git.push 'Klonuoti saugyklą')"),source);
	assert.notDeepEqual(tokens("[Klonuoti](command:git.clone 'Klonuoti {0}')"),source);
	assert.notDeepEqual(tokens("[Klonuoti](command:git.clone?1 'Klonuoti saugyklą')"),source);
});
test('static translations preserve all format arguments, icons and markdown targets',()=>{
	assert(Object.keys(messages).length>30000);
	for(const [source,lt] of Object.entries(messages)){
		assert(lt.trim() && !lt.includes('⁇'),source);
		assert.deepEqual(tokens(lt),tokens(source),source);
	}
});
test('visible repository operations use Lithuanian labels',()=>{
	const panel=read('extensions/po-code/media/index.html');
	assert.match(panel,/>Įrašyti pakeitimus</);
	assert.match(panel,/>Siųsti į „GitHub“</);
	assert.doesNotMatch(panel,/>\s*(Commit|Push|Changes|Source Control|Terminal)\b/i);
	assert.equal(messages['Source Control'],'Versijų valdymas');
	assert.equal(messages['Staged Changes'],'Paruošti pakeitimai');
	assert.equal(messages.Commit,'Įrašyti pakeitimus');
	assert.equal(messages.Push,'Siųsti pakeitimus');
	for(const text of Object.values(messages)){
		const prose=text.replace(/`[^`]*`/g,'').replace(/\]\([^)]+\)/g,'');
		assert.doesNotMatch(prose,/\b(commit|push|staged|stash|checkout|source control|changes|repository|pull request|branch|fetch|rebase|unstaged|cherry.pick|merge)\b/i);
	}
	for(const [key,text] of Object.entries(JSON.parse(read('extensions/git/package.nls.json')))){
		if(key.startsWith('command.') && typeof text==='string' && /[a-z]/i.test(text)){
			assert(messages[text],text);
		}
	}
});
test('macOS launches the named bundle and the decoder has no recording dependency',()=>{
	const product=JSON.parse(read('product.json'));
	assert.equal(product.darwinBundleIdentifier,'lt.ponasobuolys.pocode');
	assert.equal(product.nameShort,'PO-Code');
	assert.match(read('scripts/po-code.cjs'),/\/usr\/bin\/open/);
	assert.match(read('src/vs/workbench/api/browser/poMicrophone.ts'),/getUserMedia/);
	assert.doesNotMatch(read('extensions/po-code/voice.cjs'),/pvrecorder|[gG]etUserMedia/i);
});

test('offline release rehearsal bumps, tags, archives and signs the same revision',t=>{
	const {spawnSync,execFileSync}=require('node:child_process');
	const crypto=require('node:crypto');
	const work=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'po-rehearsal-'));
	t.after(()=>fs.rmSync(work,{force:true,recursive:true}));
	const cwd=path.join(work,'po-code');
	const copy=['product.json','CHANGELOG.md','.gitignore','scripts/po-version.cjs','scripts/po-updates.cjs',
		'extensions/po-code/updates.cjs','extensions/po-code/changelog.cjs','extensions/po-code/package.json'];
	for(const file of copy){
		const dest=path.join(cwd,file);
		fs.mkdirSync(path.dirname(dest),{recursive:true});
		fs.copyFileSync(path.join(root,file),dest);
	}
	const git=(...args)=>execFileSync('git',args,{cwd,stdio:'pipe'});
	const cli=(cmd,...args)=>execFileSync(process.execPath,['scripts/po-'+cmd+'.cjs',...args],{cwd,stdio:'pipe'});
	git('init','-b','main');
	git('config','user.name','Local test');
	git('config','user.email','test@example.invalid');
	git('config','core.hooksPath',path.join(cwd,'.git/no-hooks'));
	git('config','commit.gpgsign','false');
	git('config','tag.gpgsign','false');
	const repository='pavyzdys/PO-Code';
	const {publicKey,privateKey}=crypto.generateKeyPairSync('ed25519');
	const publicFile=path.join(work,'test.pem');
	fs.writeFileSync(publicFile,publicKey.export({type:'spki',format:'pem'}));
	fs.writeFileSync(path.join(cwd,'extensions/po-code/update-channel.json'),'{}');
	cli('updates','configure',repository,publicFile);
	const changes=read('CHANGELOG.md').replace('## Dar neišleista','## Dar neišleista\n\n### Patobulinimai\n\n- Bandomasis pakeitimas.');
	fs.writeFileSync(path.join(cwd,'CHANGELOG.md'),changes);
	cli('version','bump','patch');
	const v=nextVersion(version,'patch');
	const tag='v'+v;
	cli('version','check',tag);
	git('add','--all');
	git('commit','-m','Bandomasis leidimas');
	assert.throws(()=>cli('version','release',tag));
	git('tag','-a',tag,'-m','Bandomasis leidimas');
	cli('version','release',tag);
	const folder=path.join(cwd,'.build/release',tag);
	const zip='PO-Code-'+tag+'-source.zip';
	const checksum=crypto.createHash('sha256').update(fs.readFileSync(path.join(folder,zip))).digest('hex');
	assert.equal(fs.readFileSync(path.join(folder,'SHA256SUMS.txt'),'utf8').trim(),checksum+'  '+zip);
	const file=path.join(work,'PO-Code-'+tag+'-darwin-arm64.pkg');
	fs.writeFileSync(file,'Bandomasis failas');
	const sign=()=>spawnSync(process.execPath,['scripts/po-updates.cjs','sign',file],
		{cwd,input:privateKey.export({type:'pkcs8',format:'pem'})});
	const signed=sign();
	assert.equal(signed.status,0,signed.stderr.toString());
	const {data,signature}=JSON.parse(fs.readFileSync(path.join(folder,'PO-Code-update.json'),'utf8'));
	assert(crypto.verify(null,Buffer.from(data),publicKey,Buffer.from(signature,'base64')));
	assert.equal(JSON.parse(data).version,v);
	const notes=JSON.parse(data).notes;
	assert.match(notes,/Bandomasis pakeitimas/);
	assert.equal(notes,fs.readFileSync(path.join(folder,'leidimas.md'),'utf8').split('\n\nKodo redakcija')[0]);
	assert.equal(notes,require('../changelog.cjs').parseChangelog(fs.readFileSync(path.join(cwd,'CHANGELOG.md'),'utf8'),v).latest);
	assert(!notes.includes('Dar neišleista'));
	assert.notEqual(sign().status,0);
	fs.appendFileSync(path.join(cwd,'CHANGELOG.md'),'\nNaujas įrašas\n');
	assert.throws(()=>cli('version','release',tag));
});
