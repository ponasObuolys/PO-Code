'use strict';
// Package the supplied square PNG as native application icons. Use on a Mac.
const fs=require('node:fs');
const path=require('node:path');
const {execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'..');
const source=path.join(root,'resources/linux/code.png');
const set=path.join(root,'.build/Obuolys.iconset');
const target=path.join(root,'resources/darwin/code.icns');
fs.mkdirSync(set,{recursive:true});
function png(size,filename){
 const dest=path.join(set,filename);
 execFileSync('sips',['-z',String(size),String(size),source,'--out',dest]);
 return fs.readFileSync(dest)
}
const icons=new Map();
for(const size of [16,32,128,256,512])for(const scale of [1,2]){
 const n=size*scale;
 icons.set(n,png(n,'icon_'+size+'x'+size+(scale===2?'@2x':'')+'.png'));
}
execFileSync('iconutil',['-c','icns',set,'-o',target]);
const sizes=[16,24,32,48,64,128,256];
const dir=Buffer.alloc(6+sizes.length*16);
dir.writeUInt16LE(1,2);dir.writeUInt16LE(sizes.length,4);
const entries=[dir];
let offset=dir.length;
for(const [i,n] of sizes.entries()){
 const file=icons.get(n)||png(n,'../win-'+n+'.png');
 const at=6+16*i;
 dir[at]=dir[at+1]=n%256;
 dir.writeUInt16LE(1,at+4);dir.writeUInt16LE(32,at+6);
 dir.writeUInt32LE(file.length,at+8);dir.writeUInt32LE(offset,at+12);
 entries.push(file);offset+=file.length;
}
fs.writeFileSync(path.join(root,'resources/win32/code.ico'),Buffer.concat(entries));
fs.writeFileSync(path.join(root,'extensions/po-code/media/obuolys.png'),icons.get(128));
for(const bundle of ['.build/electron/PO-Code.app','../PO-Code.app']){
 const resources=path.resolve(root,bundle,'Contents/Resources');
 if(fs.existsSync(resources))fs.copyFileSync(target,path.join(resources,'PO-Code.icns'));
}
