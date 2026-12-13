'use strict';
// Prefer the macOS Keychain helper. The portable fallback accepts PEM on stdin only.
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const {verifyRelease}=require('./po-version.cjs');
const {packageName,packageKey,validateChannel,selectUpdate,feedName}=require('../extensions/po-code/updates.cjs');
const {poCodeVersion:version}=require('../product.json');
const configFile=path.resolve(__dirname,'../extensions/po-code/update-channel.json');
const channel=require(configFile);

function createFeed(config,version,assets,signingKey,notes) {
	validateChannel(config);
	const packages={};
	for(const asset of assets) {
		const name=path.basename(asset);
		const type=/-((?:darwin|win32|linux)-(?:x64|arm64))\.(pkg|dmg|msi|exe|deb|rpm)$/.exec(name);
		if(!type||name!==packageName(version,type[1],type[2]))throw Error('Netinkamas diegimo paketas – '+name);
		const key=packageKey(type[1],type[2]);
		if(packages[key])throw Error('Pasikartojantis diegimo paketas – '+name);
		const hash=crypto.createHash('sha256');
		const fd=fs.openSync(asset,'r');
		const chunk=Buffer.alloc(1024*1024);
		let bytes=0;
		try{
			let n;
			while((n=fs.readSync(fd,chunk))!==0){
				hash.update(chunk.subarray(0,n));
				bytes+=n;
			}
		}finally{fs.closeSync(fd);}
		packages[key]={ext:type[2],bytes,sha256:hash.digest('hex')};
	}
	if(!assets.length)throw Error('Reikia diegimo paketo.');
	const data=JSON.stringify({format:1,product:'PO-Code',repository:config.repository,version,packages,notes});
	const signature=typeof signingKey==='function' ? signingKey(data) : crypto.sign(null,Buffer.from(data),signingKey).toString('base64');
	const result={data,signature};
	if(Buffer.byteLength(JSON.stringify(result)+'\n')>65536)throw Error('Naujinimo aprašas per ilgas. Sutrumpink naujausios versijos įrašą.');
	for(const target of Object.keys(packages))selectUpdate(result,config,'0.0.0',target);
	return result;
}

if(require.main===module){
	const [action, ...args]=process.argv.slice(2);
	if(action==='configure'){
		const [repository,keyFile]=args;
		const config={repository,publicKey:fs.readFileSync(keyFile,'utf8').trim()};
		if(!/^-----BEGIN PUBLIC KEY-----\r?\n[A-Za-z0-9+/=\r\n]+\r?\n-----END PUBLIC KEY-----$/.test(config.publicKey))throw Error('Pateik tik viešąjį PEM raktą.');
		validateChannel(config);
		if(channel.publicKey&&channel.publicKey!==config.publicKey)throw Error('Raktas jau nustatytas. Pirmiausia suplanuok raktų keitimą.');
		fs.writeFileSync(configFile,JSON.stringify(config,null,2)+'\n');
	}else if(action==='sign'||action==='sign-keychain'){
		const {notes}=verifyRelease('v'+version);
		const key=action==='sign-keychain'
			? data=>require('node:child_process').execFileSync(path.resolve(__dirname,'../.build/po-key'),['sign'],{input:data,encoding:'utf8'}).trim()
			: crypto.createPrivateKey(fs.readFileSync(0));
		const output=createFeed(channel,version,args,key,notes);
		const dir=path.resolve(__dirname,'../.build/release/v'+version);
		fs.mkdirSync(dir,{recursive:true});
		fs.writeFileSync(path.join(dir,feedName),JSON.stringify(output)+'\n',{flag:'wx'});
		console.log(path.join(dir,feedName));
	}else throw Error('Naudok configure, sign-keychain arba sign.');
}
module.exports={createFeed};
