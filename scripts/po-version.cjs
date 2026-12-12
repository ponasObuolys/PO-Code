'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {execFileSync} = require('node:child_process');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const write = (file, data) => fs.writeFileSync(path.join(root, file), data);
const product = JSON.parse(read('product.json'));
const extension = 'extensions/po-code/package.json';
const current = product.poCodeVersion;
const versionPattern = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const tag = 'v' + current;
const changelog = read('CHANGELOG.md');
const git = (...args) => execFileSync('git', args, {cwd:root,encoding:'utf8'}).trim();

function nextVersion(from, part) {
	assert.match(from, versionPattern);
	const index = ['major','minor','patch'].indexOf(part);
	assert(index >= 0, 'Rinkis major, minor arba patch.');
	return from.split('.').map((n,i) => i>index ? 0 : Number(n)+Number(i===index)).join('.');
}

function verify(ref) {
	assert.match(current,versionPattern);
	assert.equal(product.nameShort,'PO-Code');
	assert.equal(JSON.parse(read(extension)).version,current,'Nesutampa plėtinio versija.');
	if(ref!==undefined) assert.equal(ref,tag,'Nesutampa leidimo žyma.');
	const versions=[...changelog.matchAll(/^## (\d+\.\d+\.\d+) – (\d{4}-\d{2}-\d{2})$/gm)].map(m=>m[1]);
	assert.equal(versions[0],current,'Paskutinis pakeitimų įrašas turi atitikti versiją.');
	for (let i=1;i<versions.length;i++){
		assert.match(versions[i],versionPattern);
		const older=versions[i].split('.').map(Number);
		const newer=versions[i-1].split('.').map(Number);
		const first=newer.findIndex((n,j)=>n!==older[j]);
		assert(first>=0 && newer[first]>older[first], 'Versijos turi didėti.');
	}
	const notes=changelog.split(/^## /m).find(section=>section.startsWith(current+' – ')).split('\n').slice(1).join('\n').trim();
	assert(notes.length>10,'Trūksta leidimo aprašo.');
	return notes;
}

function bump(part) {
	verify();
	const next=nextVersion(current,part);
	const header='## Dar neišleista';
	const draft=changelog.split(header)[1]?.split(/^## /m)[0].trim();
	assert(draft && draft.length>10,'Pirmiausia skiltyje „Dar neišleista“ aprašyk pakeitimus.');
	assert(!git('tag','--list','v'+next),'Ši žyma jau yra.');
	const date=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Vilnius'}).format(new Date());
	write('CHANGELOG.md',changelog.replace(header,header+'\n\n## '+next+' – '+date));
	write('product.json',read('product.json').replace('"poCodeVersion": "'+current+'"','"poCodeVersion": "'+next+'"'));
	write(extension,read(extension).replace('"version": "'+current+'"','"version": "'+next+'"'));
	console.log('Parengta versija '+next+'.');
}

function mac() {
	verify();
	assert.equal(process.platform,'darwin');
	const bundle=path.join(root,'.build/electron/PO-Code.app/Contents');
	const plist=path.join(bundle,'Info.plist');
	const plutil=(...args)=>execFileSync('/usr/bin/plutil',args,{encoding:'utf8'}).trim();
	assert.equal(plutil('-extract','CFBundleIdentifier','raw',plist),product.darwinBundleIdentifier);
	const usage='„PO-Code“ naudoja mikrofoną diktavimui ir balso komandoms. Kalba atpažįstama šiame kompiuteryje.';
	for (const [k,v] of Object.entries({CFBundleShortVersionString:current,CFBundleVersion:current,CFBundleDisplayName:product.nameShort,CFBundleName:product.nameShort,NSMicrophoneUsageDescription:usage})){
		plutil('-replace',k,'-string',v,plist);
	}
	const entry=path.join(bundle,'Resources/app');
	fs.mkdirSync(entry,{recursive:true});
	fs.copyFileSync(path.join(root,'resources/po-code/launcher/development.mjs'),path.join(entry,'development.mjs'));
	fs.writeFileSync(path.join(entry,'package.json'),JSON.stringify({
		name:'po-code',productName:'PO-Code',version:current,main:'development.mjs',checkout:root,node:process.execPath
	},null,2)+'\n');
	const launcher='.build/PO-Code.app/Contents';
	for(const folder of ['MacOS','Resources']) fs.mkdirSync(path.join(root,launcher,folder),{recursive:true});
	write(launcher+'/Info.plist',read('resources/po-code/launcher/Info.plist.in').replaceAll('@VERSION@',current));
	write(launcher+'/MacOS/PO-Code',read('resources/po-code/launcher/PO-Code'));
	fs.chmodSync(path.join(root,launcher,'MacOS/PO-Code'),0o755);
	for(const destination of [bundle,path.join(root,launcher)]){
		fs.copyFileSync(path.join(root,'resources/darwin/code.icns'),path.join(destination,'Resources/PO-Code.icns'));
	}
	plutil('-lint',path.join(root,launcher,'Info.plist'));
	// Keep an existing local development shortcut in sync only for the original checkout layout.
	const shortcut=path.join(root,'..','PO-Code.app/Contents/Info.plist');
	if(path.basename(root)==='code-oss' && fs.existsSync(shortcut) &&
			plutil('-extract','CFBundleIdentifier','raw',shortcut)==='lt.ponasobuolys.pocode.launcher'){
		for(const k of ['CFBundleShortVersionString','CFBundleVersion'])plutil('-replace',k,'-string',current,shortcut);
	}
}

function verifyRelease(ref) {
	assert(ref,'Nurodyk esamą leidimo žymą.');
	const notes=verify(ref);
	const commit=git('rev-parse','HEAD');
	assert.equal(git('rev-parse','refs/tags/'+ref+'^{commit}'),commit);
	assert(!git('status','--porcelain','--untracked-files=normal'),'Yra neįrašytų pakeitimų.');
	return {notes,commit};
}

function release(ref) {
	const {notes,commit}=verifyRelease(ref);
	const dir=path.join(root,'.build','release',ref);
	fs.mkdirSync(dir,{recursive:true});
	const file='PO-Code-'+ref+'-source.zip';
	// Archive the same tracked LFS pointers on every machine. The optional upstream
	// Copilot simulation databases are not part of a PO-Code source release.
	git('-c','filter.lfs.smudge=','-c','filter.lfs.process=','-c','filter.lfs.required=false',
		'archive','--format=zip','--prefix=PO-Code-'+ref+'/','--output='+path.join(dir,file),commit);
	const hash=require('node:crypto').createHash('sha256').update(fs.readFileSync(path.join(dir,file))).digest('hex');
	fs.writeFileSync(path.join(dir,'SHA256SUMS.txt'),hash+'  '+file+'\n');
	fs.writeFileSync(path.join(dir,'leidimas.md'),notes+'\n\nKodo redakcija `'+commit+'`.\n');
	console.log(dir);
}

if(require.main===module){
	const [command,argument]=process.argv.slice(2);
	switch(command){
		case 'bump':bump(argument);break;
		case 'mac':mac();break;
		case 'release':release(argument);break;
		case 'check':verify(argument);console.log('PO-Code '+tag);break;
		default:throw Error('Naudok check, bump, mac arba release.');
	}
}
module.exports={nextVersion,verify,verifyRelease};
