// Build a standalone distribution from the native Electron runtime and the minified desktop client.
// Never copy the development profile, the checkout, or an entire pnpm store.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { nodeRuntime } from './po-node.mjs';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { getProductionDependencies } from '../build/lib/dependencies.ts';
import { workspaceMembers } from '../build/npm/dirs.ts';

const require = createRequire(import.meta.url);
const root = path.resolve(import.meta.dirname, '..');
process.chdir(root);
const product = require('../product.json');
const pkg = require('../package.json');
const version = product.poCodeVersion;
const { packageName, validateChannel } = require('../extensions/po-code/updates.cjs');
const { files: modelFiles } = require('../extensions/po-code/voice.cjs');
const { defaults } = require('./po-code.cjs');
const { platform, arch } = process;
const target = platform + '-' + arch;
const ext = {darwin:'pkg',win32:'msi',linux:'deb'}[platform];
const name = packageName(version, target, ext);
const release = path.resolve('.build/release/v' + version);
const installer = path.join(release,name);
const alternate = path.join(release,packageName(version,target,{darwin:'dmg',win32:'exe',linux:'rpm'}[platform]));
const mac = platform === 'darwin';
const linux = platform === 'linux';
const runtime = path.resolve('.build/electron');
const stage = fs.mkdtempSync(path.resolve('.build/po-stage-'));
const image = mac ? path.join(stage,'payload/PO-Code.app') : linux ? path.join(stage,'deb/opt/po-code') : path.join(stage,'image');
const app = path.join(image, mac?'Contents/Resources/app':'resources/app');
const run = (binary,...args) => execFileSync(binary,args,{stdio:'inherit'});
const write = (file,data) => {
	fs.mkdirSync(path.dirname(file),{recursive:true});
	fs.writeFileSync(file,typeof data === 'string'?data:JSON.stringify(data,null,2)+'\n');
};
const copy = (src,dest,filter) => {
	fs.mkdirSync(path.dirname(dest),{recursive:true});
	fs.cpSync(src,dest,{recursive:true,verbatimSymlinks:true,filter});
};
const revision = execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const output = path.resolve('out-po-code');
const id = product.darwinBundleIdentifier;
require('./po-version.cjs').verify('v'+version);
validateChannel(require('../extensions/po-code/update-channel.json'));
assert(fs.existsSync(path.join(output,'vs/workbench/workbench.desktop.main.js')));
assert(!fs.existsSync(installer)&&!fs.existsSync(alternate),'Šios versijos diegiklis jau yra. Jis neperrašomas.');
fs.mkdirSync(release,{recursive:true});
console.log('Ruošiamas paketas',name,stage);

const devEntry = path.join(runtime,'PO-Code.app/Contents/Resources/app');
copy(mac ? path.join(runtime,'PO-Code.app') : runtime,image,file =>
	file!==devEntry && !/^(default_app\.asar|electron_proxy\.exe)$/.test(path.basename(file)));
assert(!fs.existsSync(path.join(app,'development.mjs')),'Kūrimo paleidiklis negali patekti į diegiklį.');
const executable = path.join(image,mac?'Contents/MacOS/PO-Code':linux?'po-code':'PO-Code.exe');
assert(fs.existsSync(executable),executable);
copy(output,path.join(app,'out'),file=>!file.endsWith('.map') && !/nls\.(metadata|keys)\.json$/.test(file));
write(path.join(app,'product.json'),{...product,version:pkg.version,commit:revision,date:fs.readFileSync(path.join(output,'date'),'utf8').trim()});
write(path.join(app,'package.json'),{
	name:product.nameShort,productName:product.nameShort,version,main:pkg.main,type:pkg.type,
	dependencies:pkg.dependencies,copilotRuntimeVersion:pkg.copilotRuntimeVersion,
	...(linux?{desktopName:'po-code.desktop'}:{})
});
write(path.join(app,'po-defaults.json'),{...defaults,'extensions.autoUpdate':'off'});
for (const file of ['CHANGELOG.md','LICENSE.txt','ThirdPartyNotices.txt','resources/po-code/LICENSE-lt.txt','resources/po-code/NOTICE.md','resources/linux/code.png']) {
	copy(file,path.join(app,file));
}
copy('src/vscode-dts/vscode.d.ts',path.join(app,'out/vscode-dts/vscode.d.ts'));
if (fs.existsSync('licenses')) copy('licenses',path.join(app,'licenses'));
if (fs.existsSync(path.join(runtime,'LICENSE'))) copy(path.join(runtime,'LICENSE'),path.join(app,'LICENSE-electron.txt'));

const components = new Set((
	'po-code git git-base github github-authentication merge-conflict configuration-editing references-view search-result '+
	'theme-defaults theme-modern-icons theme-seti terminal-suggest typescript-language-features html-language-features '+
	'css-language-features json-language-features markdown-language-features emmet npm'
).split(' '));
for (const dir of fs.readdirSync('extensions')) {
	if (!/^[\w-]+$/.test(dir) || dir==='node_modules') continue;
	const file = path.join(root,'extensions',dir,'package.json');
	if(!fs.existsSync(file))continue;
	const manifest = require(file);
	// Include lightweight syntax grammars without unneeded feature extensions.
	if(!manifest.main && !manifest.browser && manifest.contributes?.grammars)components.add(dir);
}
const dependencies = new Map();
for (const member of workspaceMembers) {
	const [parent,component] = member.split('/');
	if (member && !(parent==='extensions' && (!component || components.has(component)))) continue;
	if (member.includes('test-workspace') || component==='po-code') continue;
	for(const dep of getProductionDependencies(path.resolve(member))) {
		const rel = path.relative(root,dep.folder).split(path.sep).join('/');
		if (/^node_modules\/(?:@microsoft\/copilot-sdk-|foundry-local-sdk(?:\/|$))/.test(rel)) continue;
		assert(!rel.startsWith('../') && rel.includes('node_modules/'),rel);
		dependencies.set(rel,dep.source);
	}
}
for(const [rel,src] of dependencies) {
	copy(src,path.join(app,rel),file=>{
		const part=path.relative(src,file).split(path.sep).join('/');
		if (/(^|\/)(node_modules|\.deps|test|tests|obj\.target|obj|\.github|\.git)(\/|$)|\.(a|o|map|pdb|mk|gyp|tsbuildinfo)$/.test(part))return false;
		if (rel.endsWith('ripgrep-universal') && part.startsWith('bin/') && !part.startsWith('bin/'+target))return false;
		return true;
	});
}
for(const component of components){
	const dir=path.join('extensions',component);
	const dest=path.join(app,dir);
	const manifest=require(path.resolve(dir,'package.json'));
	copy(dir,dest,file=>{
		const rel=path.relative(dir,file).split(path.sep).join('/');
		return !/(^|\/)(node_modules|src|test|tests|test-workspace|build|fixtures|\.git|\.vscode|\.github)(\/|$)|\.(ts|mts|map|tsbuildinfo|log)$|^tsconfig/.test(rel);
	});
	if(manifest.main)assert(fs.existsSync(path.resolve(dest,manifest.main))||fs.existsSync(path.resolve(dest,manifest.main+'.js')),dir+' '+manifest.main);
}
const po=path.join(app,'extensions/po-code');
assert.equal(require(path.join(po,'changelog.cjs')).history()[0].version,version);
for(const theme of require(path.join(po,'package.json')).contributes.themes){
	const file=path.resolve(po,theme.path);
	assert(fs.existsSync(path.resolve(path.dirname(file),require(file).include)),theme.id);
}
await nodeRuntime(path.join(po,'runtime'));
const voicePackage='sherpa-onnx-'+(platform==='win32'?'win':platform)+'-'+arch;
const voiceRoot=fs.realpathSync('extensions/po-code/node_modules/sherpa-onnx-node');
// pnpm links the native dependency to a different directory in its store.
// Copy the actual binaries so the installer never depends on that store.
const nativeRoot=fs.realpathSync(path.resolve(voiceRoot,'..',voicePackage));
for(const [folder,src] of [['sherpa-onnx-node',voiceRoot],[voicePackage,nativeRoot]]){
	assert.equal(require(path.join(src,'package.json')).version,require('../extensions/po-code/package.json').dependencies['sherpa-onnx-node']);
	copy(src,path.join(po,'node_modules',folder),file=>path.basename(file)!=='node_modules');
}
for(const [file,sha] of Object.entries(modelFiles)){
	const src=path.join('.build/liepa',file);
	assert.equal(crypto.createHash('sha256').update(fs.readFileSync(src)).digest('hex'),sha);
	copy(src,path.join(po,'liepa',file));
}
for(const file of fs.readdirSync(app,{recursive:true})){
	const absolute=path.join(app,file);
	const stat=fs.lstatSync(absolute);
	if(stat.isSymbolicLink()){
		const resolved=fs.realpathSync(absolute);
		assert(resolved.startsWith(app+path.sep),'Išorinė nuoroda – '+file);
	}
	if(!stat.isFile())continue;
	assert(!/\.(pem|pfx|key|p12|log|wav)$|(^|[\\/])\.env$/.test(file),file);
	if(file.endsWith('.js') && file.startsWith('extensions'+path.sep) && !file.includes('node_modules')){
		const source=fs.readFileSync(absolute,'utf8');
		if(source.includes('sourceMappingURL='))fs.writeFileSync(absolute,source.replace(/^\/\/# sourceMappingURL=.*$/gm,''));
	}
}
write(path.join(stage,'stage.json'),{target,version,revision,image,app,installer,executable});
if(mac) {
	const plist=path.join(image,'Contents/Info.plist');
	for(const key of ['CFBundleVersion','CFBundleShortVersionString'])run('plutil','-replace',key,'-string',version,plist);
	run('plutil','-replace','NSMicrophoneUsageDescription','-string','„PO-Code“ atpažįsta lietuvišką kalbą šiame kompiuteryje.',plist);
	copy('resources/darwin/code.icns',path.join(image,'Contents/Resources/PO-Code.icns'));
	// Ad-hoc integrity for local testing only. No claim of Developer ID or notarization.
	run('codesign','--force','--deep','--sign','-',image);
	run('codesign','--verify','--deep','--strict',image);
	// Target /Applications even when another build of this bundle exists in a developer checkout.
	const componentsPlist=path.join(stage,'components.plist');
	write(componentsPlist,[{RootRelativeBundlePath:'PO-Code.app',BundleIsRelocatable:false,
		BundleIsVersionChecked:true,BundleHasStrictIdentifier:true,BundleOverwriteAction:'upgrade'}]);
	run('plutil','-convert','xml1',componentsPlist);
	run('pkgbuild','--root',path.dirname(image),'--component-plist',componentsPlist,'--install-location','/Applications',
		'--identifier',id,'--version',version,'--ownership','recommended',installer);
	// Add the Finder shortcut only after creating the separate updater package.
	fs.symlinkSync('/Applications',path.join(stage,'payload/Applications'));
	run('hdiutil','create','-volname','PO-Code','-srcfolder',path.dirname(image),'-fs','HFS+','-format','UDZO',alternate);
	run('hdiutil','verify',alternate);
} else if(linux){
	const deb=path.join(stage,'deb');
	const cpu={x64:'amd64',arm64:'arm64'}[arch];
	write(path.join(deb,'DEBIAN/control'),[
		'Package: po-code','Version: '+version,'Architecture: '+cpu,'Section: devel','Priority: optional',
		'Maintainer: Ponas Obuolys <67857119+ponasObuolys@users.noreply.github.com>',
		'Depends: libgtk-3-0, libnss3, libxss1, libasound2 | libasound2t64, libgbm1, libxkbfile1, libkrb5-3, libsecret-1-0, xdg-utils, git',
		'Description: Lietuviška kodavimo aplinka su vietiniu balso atpažinimu',''
	].join('\n'));
	write(path.join(deb,'usr/share/applications/po-code.desktop'),[
		'[Desktop Entry]','Name=PO-Code','Comment=Lietuviška kodavimo aplinka','Type=Application','Exec=/opt/po-code/po-code %F',
		'Icon=po-code','Terminal=false','Categories=Development;IDE;','StartupWMClass=PO-Code',''
	].join('\n'));
	copy('resources/linux/code.png',path.join(deb,'usr/share/pixmaps/po-code.png'));
	fs.mkdirSync(path.join(deb,'usr/bin'),{recursive:true});
	fs.symlinkSync('/opt/po-code/po-code',path.join(deb,'usr/bin/po-code'));
	assert(fs.existsSync(path.join(image,'chrome-sandbox')));
	fs.chmodSync(path.join(image,'chrome-sandbox'),0o4755);
	run('dpkg-deb','--root-owner-group','-Zxz','-z3','--build',deb,installer);
	run('dpkg-deb','--info',installer);
	const rpm=path.join(stage,'rpm');
	const rpmArch={x64:'x86_64',arm64:'aarch64'}[arch];
	run('rpmbuild','-bb','--define','_topdir '+rpm,'--define','po_source '+deb,
		'--define','po_version '+version,'resources/po-code/po-code.spec');
	fs.renameSync(path.join(rpm,'RPMS',rpmArch,'po-code-'+version+'-1.'+rpmArch+'.rpm'),alternate);
	run('rpm','-K',alternate);
} else {
	run('wix','build','resources/po-code/Installer.wxs','-arch',arch,'-d','Version='+version,'-d','Files='+image,
		'-intermediateFolder',path.join(stage,'wix'),'-o',installer);
	run('wix','build','resources/po-code/Bundle.wxs','-arch',arch,'-ext','WixToolset.Bal.wixext',
		'-d','Version='+version,'-d','Installer='+installer,'-intermediateFolder',path.join(stage,'bundle'),'-o',alternate);
}
console.log('Diegikliai parengti',installer,alternate);
