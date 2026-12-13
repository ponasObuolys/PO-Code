'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {spawn} = require('node:child_process');
const root=path.resolve(__dirname,'..');
const base=path.join(root,'.build','electron');
const binary=path.join(base,process.platform==='darwin'?'PO-Code.app/Contents/MacOS/PO-Code':process.platform==='win32'?'PO-Code.exe':'po-code');
const defaults={
 ...require('../extensions/po-code/appearance.cjs').defaults,
 'workbench.startupEditor':'none',
 'workbench.secondarySideBar.defaultVisibility':'hidden',
 'workbench.activityBar.location':'hidden',
 'workbench.statusBar.visible':false,
 'workbench.editor.enablePreview':false,
 'workbench.tips.enabled':false,
 'workbench.editor.empty.hint':'hidden',
 'editor.minimap.enabled':false,
 'explorer.confirmDelete':true,
 'window.commandCenter':false,
 'workbench.layoutControl.enabled':false,
 'workbench.editor.editorActionsLocation':'hidden',
 'workbench.editor.showIcons':true,
 'window.title':'${rootName}${separator}PO-Code',
 'window.restoreWindows':'one',
 'window.menuBarVisibility':'compact',
 'chat.disableAIFeatures':true,
 'editor.fontSize':14,
 'editor.lineHeight':23,
 'breadcrumbs.enabled':false,
 'git.showActionButton':false,
 'git.postCommitCommand':'none',
 'git.enableSmartCommit':false,
 'telemetry.telemetryLevel':'off',
 'extensions.ignoreRecommendations':true,
 'extensions.autoUpdate':false,
 // The bundled po-code extension owns application updates, not the upstream service.
 'update.mode':'none',
 'security.workspace.trust.enabled':true
};
function config(profile=path.join(root,'.build','po-profile'),folders=[]) {
 const settings=path.join(profile,'User','settings.json');
 fs.mkdirSync(path.dirname(settings),{recursive:true});
 if(!fs.existsSync(settings))fs.writeFileSync(settings,JSON.stringify(defaults,null,2)+'\n',{flag:'wx'});
 const args=[root,'--locale=lt','--user-data-dir',profile,'--extensions-dir',path.join(profile,'external'),
   '--skip-welcome','--skip-release-notes','--disable-extension=github.copilot-chat',
   '--disable-extension=vscode.vscode-api-tests','--disable-extension=vscode.vscode-test-resolver',
   ...folders.map(f=>path.resolve(f))];
 const env={...process.env,VSCODE_DEV:'1',NODE_ENV:'development',PO_CODE_NODE:process.execPath};
 delete env.ELECTRON_RUN_AS_NODE;
 return {executablePath:binary,cwd:root,args,env};
}
if(require.main===module){
 const opts=config(undefined,process.argv.slice(2));
 if(!fs.existsSync(binary)||!fs.existsSync(path.join(root,'out/main.js')))throw Error('Pirma sukompiliuok PO-Code.');
 // LaunchServices starts PO-Code as the responsible macOS application for media permissions.
 const darwin=process.platform==='darwin';
 const appBundle=path.join(base,'PO-Code.app');
 const launchArgs=darwin?['-n',appBundle,...['PATH','VSCODE_DEV','NODE_ENV','PO_CODE_NODE'].flatMap(key=>['--env',key+'='+opts.env[key]]),'--args',...opts.args]:opts.args;
 const child=spawn(darwin?'/usr/bin/open':binary,launchArgs,{cwd:opts.cwd,env:opts.env,stdio:'inherit'});
 child.on('exit',code=>{process.exitCode=code||0});
}
module.exports={config,defaults};
