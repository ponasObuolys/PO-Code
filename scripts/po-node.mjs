// The native LIEPA decoder needs ordinary Node buffers, which Electron's V8 sandbox cannot provide.
// These are the official release archive digests from https://nodejs.org/dist/v24.22.3/SHASUMS256.txt
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';

const digests={
	'darwin-arm64':'ff6e17d4874b76d272212b908cc020d6e815fba5a6c7eaaa06add725840307fd',
	'darwin-x64':'977614af0504c81045e7fd85596dbca0e5f951b96681516dadafedcca8c447f7',
	'linux-x64':'4f2b175a6d53a5c617a80dba2676238a0688cef28c6da4eba35c7d844e66fcfb',
	'linux-arm64':'6e51a2ada00f0011cc266f65d98922b403d7ad88f809ca2aa615a5fe1ce6e86c',
	'win32-x64':'e612af99f626ab415ea225af6bce5c971feb448cb5cae250bb1c3fa50c5f7d9f'
};
export async function nodeRuntime(destination){
	const version='v24.22.3';
	const target=process.platform+'-'+process.arch;
	const win=process.platform==='win32';
	const base='node-'+version+'-'+target.replace('win32-','win-');
	const name=base+(win?'.zip':process.platform==='linux'?'.tar.xz':'.tar.gz');
	const filename=path.resolve('.build',name);
	assert(digests[target],target);
	if(!fs.existsSync(filename)){
		const res=await fetch('https://nodejs.org/dist/'+version+'/'+name,{signal:AbortSignal.timeout(180000)});
		assert(res.ok,'Nepavyko atsisiųsti balso vykdymo aplinkos.');
		const bytes=Buffer.from(await res.arrayBuffer());
		assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'),digests[target]);
		fs.writeFileSync(filename,bytes,{flag:'wx'});
	}
	assert.equal(crypto.createHash('sha256').update(fs.readFileSync(filename)).digest('hex'),digests[target]);
	const temp=fs.mkdtempSync(path.resolve('.build/po-voice-node-'));
	const bin=win?'node.exe':'bin/node';
	execFileSync(win?'tar.exe':'tar',['-xf',filename,'-C',temp,base+'/'+bin,base+'/LICENSE']);
	fs.mkdirSync(destination,{recursive:true});
	const executable=path.join(destination,path.basename(bin));
	fs.copyFileSync(path.join(temp,base,bin),executable);
	fs.copyFileSync(path.join(temp,base,'LICENSE'),path.join(destination,'LICENSE'));
	assert.equal(execFileSync(executable,['--version'],{encoding:'utf8'}).trim(),version);
}
