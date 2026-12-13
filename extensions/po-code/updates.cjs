'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const {spawn} = require('node:child_process');

const feedName = 'PO-Code-update.json';
const daily = 24 * 60 * 60 * 1000;
const maxBytes = 2 ** 31;
const extensions = {darwin:['pkg','dmg'], win32:['msi','exe'], linux:['deb','rpm']};
const current = require('./package.json').version;
const channel = require('./update-channel.json');

const {parseVersion,newer,parseEntry,history} = require('./changelog.cjs');

function validateChannel(config) {
	if (!/^[\w-]+\/[\w.-]+$/.test(config.repository) || /\/\.{1,2}$/.test(config.repository) ||
		typeof config.publicKey !== 'string' || !config.publicKey.startsWith('-----BEGIN PUBLIC KEY-----') ||
		crypto.createPublicKey(config.publicKey).asymmetricKeyType !== 'ed25519') {
		throw Error('Trūksta patikimo „PO-Code“ naujinimų šaltinio.');
	}
}

function packageName(version,platform,ext) {
	parseVersion(version);
	const [system,arch,extra] = platform.split('-');
	if (!Object.hasOwn(extensions,system) || !extensions[system].includes(ext) ||
		!['x64','arm64'].includes(arch) || extra !== undefined) throw Error('Neatpažinta diegimo paketo platforma.');
	return 'PO-Code-v'+version+'-'+platform+'.'+ext;
}

// Keep the original three keys for earlier updaters. Extra formats never change the file's platform.
function packageKey(platform,ext){
	return ['dmg','exe','rpm'].includes(ext)?platform+'-'+ext:platform;
}

function updateTarget(system,arch,rpm){
	const platform=system+'-'+arch;
	if(system==='linux'&&rpm)return packageKey(platform,'rpm');
	if(system==='win32')return packageKey(platform,'exe');
	return platform;
}

// Notes are display-only. The signed document cannot supply a host, path or executable argument.
function selectUpdate(envelope, config, installed, platform) {
	validateChannel(config);
	if (typeof envelope?.data !== 'string' || typeof envelope.signature !== 'string' ||
		!crypto.verify(null, Buffer.from(envelope.data), config.publicKey, Buffer.from(envelope.signature,'base64'))) {
		throw Error('Nepavyko patvirtinti naujinimo parašo.');
	}
	const data = JSON.parse(envelope.data);
	if (data.product !== 'PO-Code' || data.repository !== config.repository || data.format !== 1) {
		throw Error('Naujinimas skirtas kitai programai arba saugyklai.');
	}
	if (!newer(data.version,installed)) return;
	const asset = data.packages?.[platform];
	if (!asset) throw Error('Šiai sistemai naujinimo paketas dar neparuoštas.');
	const target=platform.replace(/-(dmg|exe|rpm)$/,'');
	const name = packageName(data.version,target,asset.ext);
	if(target!==platform && platform!==packageKey(target,asset.ext))throw Error('Nesutampa paketo formatas.');
	if (!Number.isSafeInteger(asset.bytes) || asset.bytes<=0 || asset.bytes>maxBytes ||
		typeof asset.sha256!=='string' || !/^[0-9a-f]{64}$/.test(asset.sha256)) throw Error('Netinkami naujinimo duomenys.');
	const url = 'https://github.com/'+config.repository+'/releases/download/v'+data.version+'/'+name;
	// Older format-1 releases have no notes. Never render anything before verifying the envelope.
	const notes=data.notes===undefined?undefined:parseEntry(data.notes,data.version);
	return {name,version:data.version,url,bytes:asset.bytes,sha256:asset.sha256,notes};
}

async function *bytes(url,limit,signal,request) {
	const response = await request(url, {signal,credentials:'omit',cache:'no-store',redirect:'follow'});
	if (response.status===404 && url.endsWith('/'+feedName)) {
		throw Object.assign(Error('Paskelbto naujinimo dar nėra.'),{code:'NO_RELEASE'});
	}
	const location = new URL(response.url || url);
	if (!response.ok || location.protocol !== 'https:' ||
		!['github.com','release-assets.githubusercontent.com','objects.githubusercontent.com'].includes(location.hostname)) {
		throw Error('Nepavyko pasiekti oficialaus leidimo.');
	}
	let total = 0;
	for await (const chunk of response.body) {
		total += chunk.byteLength;
		if (total>limit) throw Error('Atsisiųstas failas per didelis.');
		yield chunk;
	}
}

async function check(config,installed,platform,signal,request=fetch) {
	validateChannel(config);
	const url='https://github.com/'+config.repository+'/releases/latest/download/'+feedName;
	const parts=[];
	for await (const chunk of bytes(url,65536,signal,request)) parts.push(chunk);
	return selectUpdate(JSON.parse(Buffer.concat(parts).toString('utf8')),config,installed,platform);
}

async function download(update,signal,request=fetch,directory=os.tmpdir()) {
	const folder = await fs.mkdtemp(path.join(directory,'PO-Code-'));
	const file = path.join(folder,update.name);
	try {
		const hash=crypto.createHash('sha256');
		let length=0;
		const handle=await fs.open(file,'wx',0o600);
		try {
			for await(const chunk of bytes(update.url,update.bytes,signal,request)) {
				hash.update(chunk);
				length+=chunk.byteLength;
				await handle.writeFile(chunk);
			}
		} finally { await handle.close(); }
		if (length!==update.bytes || hash.digest('hex')!==update.sha256) throw Error('Nesutampa naujinimo kontrolinė suma.');
		return file;
	} catch(error) {
		await fs.rm(folder,{recursive:true,force:true});
		throw error;
	}
}

function install(file) {
	const [command,args]=process.platform==='darwin'?['/usr/bin/open',[file]]:
		process.platform==='win32'&&file.endsWith('.exe')?[file,[]]:
		process.platform==='win32'?[path.join(process.env.SystemRoot,'System32','msiexec.exe'),['/i',file]]:
		['/usr/bin/xdg-open',[file]];
	return new Promise((resolve,reject)=>{
		const child=spawn(command,args,{shell:false,stdio:'ignore',detached:true});
		child.once('error',reject);
		child.once('spawn',()=>{child.unref();resolve();});
	});
}

function registerUpdates(vscode,context,services={}) {
	const {window,commands,workspace,ConfigurationTarget}=vscode;
	const source=services.channel ?? channel;
	const platform=services.platform ?? updateTarget(process.platform,process.arch,
		process.platform==='linux' && require('node:fs').existsSync(path.join(__dirname,'../../po-rpm')));
	const config=()=>workspace.getConfiguration('poCode');
	const enabled=()=>config().get('automaticUpdates',true);
	let configured=false;
	try{validateChannel(source);configured=true;}catch{ /* Local builds have no release channel. */ }
	const state=context.globalState;
	const lifetime=new AbortController();
	let busy=false;
	let started=false;

	function showLocal(view){
		try{
			return services.showNotes({view,current,entries:history()});
		}catch{
			return window.showWarningMessage('Nepavyko perskaityti „PO-Code“ versijų istorijos.');
		}
	}

	async function onReady(){
		if(started)return;
		started=true;
		const previous=state.get('po.lastVersion');
		// Earlier builds did not record their version. A completed check identifies an existing profile.
		const upgraded=previous?newer(current,previous):!!state.get('po.lastChecked');
		if(!previous||upgraded)await state.update('po.lastVersion',current);
		if(upgraded&&!lifetime.signal.aborted)void showLocal('current');
	}

	async function run(manual=false) {
		if (!configured) {
			if(manual) await window.showInformationMessage('Ši kūrimo versija dar nesusieta su pasirašytais „PO-Code“ leidimais. Tikrinti naujinimų kol kas negalima.');
			return;
		}
		if(busy || (!manual && (!enabled() || Date.now()-state.get('po.lastChecked',0)<daily)))return;
		busy=true;
		try {
			const update=await check(source,current,platform,
				AbortSignal.any([lifetime.signal,AbortSignal.timeout(25000)]),services.request);
			await state.update('po.lastChecked',Date.now());
			if(!manual&&!enabled())return;
			if(!update){
				if(manual)await window.showInformationMessage('Naudoji naujausią „PO-Code“ versiją ('+current+').');
				return;
			}
			const approve='Atsisiųsti ir diegti';
			const preview='Peržiūrėti pakeitimus';
			const size=Math.ceil(update.bytes/1048576)+' MB';
			const result=await window.showInformationMessage('Yra „PO-Code“ naujinimas '+current+' → '+update.version+' ('+size+').',
				...(update.notes?[preview]:[]),approve,'Vėliau');
			if(lifetime.signal.aborted)return;
			if(result===preview&&update.notes){
				const accepted=await services.showNotes({view:'preview',current,entries:[update.notes],size});
				if(accepted!==true||lifetime.signal.aborted)return;
			}else if(result!==approve)return;
			await window.withProgress({location:vscode.ProgressLocation.Notification,title:'Atsisiunčiu ir tikrinu „PO-Code“ naujinimą…',cancellable:true},async(_,token)=>{
				const controller=new AbortController();
				const listener=token.onCancellationRequested(()=>controller.abort());
				try{
					const signal=AbortSignal.any([controller.signal,lifetime.signal,AbortSignal.timeout(900000)]);
					const file=await download(update,signal,services.request,services.directory);
					signal.throwIfAborted();
					await (services.install ?? install)(file);
				}finally{listener.dispose();}
			});
		}catch(e){
			if(!lifetime.signal.aborted && e.code==='NO_RELEASE'){
				await state.update('po.lastChecked',Date.now());
				if(manual) await window.showInformationMessage('Paskelbto „PO-Code“ naujinimo dar nėra. Naudoji versiją '+current+'.');
			}else if(!lifetime.signal.aborted && e.name!=='AbortError'){
				if(manual||e.name!=='TimeoutError'&&e.name!=='TypeError'){
					void window.showWarningMessage('Nepavyko patikrinti arba įdiegti „PO-Code“ naujinimo. Dabartinė versija nepakeista.');
				}
			}
		}finally{busy=false;}
	}

	async function menu(){
		const choice=await window.showQuickPick([
			{label:'Išvaizda',description:services.appearance.label(),id:'appearance'},
			{label:'Kas naujo?',description:'Versija '+current,id:'current'},
			{label:'Versijų istorija',description:'Visi pakeitimai',id:'history'},
			{label:'Ieškoti naujinimų',description:configured?'„GitHub“ leidimai':'Leidimų šaltinis dar neprijungtas',id:'check'},
			{label:enabled()?'Išjungti automatinę patikrą':'Įjungti automatinę patikrą',description:'Tikrinama kartą per parą',id:'toggle'}
		],{title:'PO-Code '+current+' · Nustatymai'});
		if(choice?.id==='appearance')return services.appearance.choose();
		if(choice?.id==='current'||choice?.id==='history')return showLocal(choice.id);
		if(choice?.id==='check')await run(true);
		if(choice?.id==='toggle')await config().update('automaticUpdates',!enabled(),ConfigurationTarget.Global);
	}

	const timer=configured?setInterval(()=>void run(),3600000):undefined;
	const initial=configured?setTimeout(()=>void run(),10000):undefined;
	context.subscriptions.push(
		commands.registerCommand('poCode.whatsNew',()=>showLocal('current')),
		commands.registerCommand('poCode.versionHistory',()=>showLocal('history')),
		commands.registerCommand('poCode.checkUpdates',()=>run(true)),
		commands.registerCommand('poCode.updateMenu',menu),
		workspace.onDidChangeConfiguration(e=>{if(e.affectsConfiguration('poCode.automaticUpdates')&&enabled())void run();}),
		{dispose(){clearInterval(timer);clearTimeout(initial);lifetime.abort();}}
	);
	return {checkIfDue:()=>run(),onReady};
}
module.exports={registerUpdates,check,download,newer,selectUpdate,packageName,packageKey,updateTarget,validateChannel,feedName};
