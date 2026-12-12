'use strict';
// Click the actual panel and run its extension message handler. Isolate OS dialogs,
// external agents, Git and the microphone so this can never publish or cost tokens.
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { chromium } = require('playwright');
const dir = path.resolve(__dirname, '../extensions/po-code');
const host = 'https://po-code.test';

async function check(page) {
  const commands = [], panels = [], terminals = [], pushes = [], clicked = new Set();
  const events = {}, state = new Map(), subscriptions = [];
  const listen = name => fn => { events[name] = fn; };
  const workspace = {
    isTrusted:false, workspaceFolders:[], getConfiguration:()=>({get:()=>''}),
    onDidGrantWorkspaceTrust:listen('trust'),onDidChangeWorkspaceFolders:listen('folders')
  };
  const vscode = {
    workspace, ViewColumn:{Active:-1}, TerminalLocation:{Editor:2}, Uri:{file:fsPath=>({fsPath})},
    commands:{
      registerCommand:()=>({dispose(){}}),
      executeCommand:(...args)=>{ commands.push(args); }
    },
    window:{
      onDidChangeWindowState:listen('focus'),
      showOpenDialog:async()=>[{fsPath:'/fake/pow'}],
      createTerminal:opts=>({show:()=>terminals.push(opts)}),
      createWebviewPanel:(_type,title)=>{
        const panel={title,visible:true,onDidDispose:()=>{},onDidChangeViewState:()=>{},webview:{
          cspSource:host,asWebviewUri:uri=>host+'/'+path.basename(uri.fsPath),
          onDidReceiveMessage:fn=>{panel.receive=fn;},
          postMessage:data=>page.evaluate(data=>window.dispatchEvent(new MessageEvent('message',{data})),data)
        }};
        panels.push(panel);
        return panel;
      }
    }
  };
  let staged=false;
  const mocks={
    vscode, './updates.cjs':{registerUpdates(){}}, './voice.cjs':{available:()=>true},
    './git.cjs':{
      git:async()=>staged?'failas.txt':'',
      summary:async()=>({repo:'pavyzdys/kopa',branch:'main',dest:'main',commits:'Įrašas',files:['failas.txt'],id:'review'}),
      push:async(_,id)=>pushes.push(id)
    },
    './agents.cjs':{
      discover:()=>({claude:{title:'Claude Code'},codex:{title:'Codex'},gemini:{title:'Gemini'}}),
      validPow:()=>true, terminalArgs:(_,text)=>[text],
      ask:async(_,cwd,history,pow,signal)=>{
        if(!pow)return new Promise((resolve,reject)=>signal.addEventListener('abort',()=>reject(Error('stop'))));
        return history.length===1?'Kokia spalva?':'PLANAS\nKeisti spalvą';
      }
    }
  };
  const file=path.join(dir,'main.cjs'), local=require('node:module').createRequire(file), mod={};
  require('node:vm').compileFunction(fs.readFileSync(file,'utf8'),['require','module','__dirname'],{filename:file})(
    name=>mocks[name]??local(name),mod,dir);
  mod.exports.activate({subscriptions,workspaceState:{get:(k,d)=>state.get(k)??d,update:(k,v)=>state.set(k,v)}});
  const panel=panels[0];
  page.setDefaultTimeout(4000);
  const failures=[];
  page.on('pageerror',err=>failures.push(err.message));
  await page.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.origin!==host)return route.abort();
    if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:panel.webview.html});
    if(!['/style.css','/app.js','/obuolys.png'].includes(url.pathname))return route.abort();
    return route.fulfill({path:path.join(dir,'media',path.basename(url.pathname))});
  });
  await page.exposeFunction('post',m=>panel.receive(m));
  await page.addInitScript(()=>{window.acquireVsCodeApi=()=>({postMessage:window.post});});
  await page.goto(host);
  const click=async selector=>{
    const element=page.locator(selector);
    await element.click();
    clicked.add(await element.evaluate(el=>el.id||el.dataset.go));
  };
  const go=name=>click('[data-go="'+name+'"]');
  const wait=async predicate=>{
    for(let i=0;i<80;i++){if(predicate())return;await page.waitForTimeout(25);}
    assert.fail(String(predicate));
  };
  const command=async(selector,...expected)=>{
    commands.length=0;await click(selector);await wait(()=>commands.length>0);
    assert.deepEqual(commands.at(-1),expected);
  };
  await command('.brand','poCode.updateMenu');
  for(const id of ['project','open'])await command('#'+id,'workbench.action.files.openFolder');
  for(const id of ['files','changes','terminal'])await command('[data-go="'+id+'"]','poCode.toggleView',id,false);
  workspace.workspaceFolders=[{uri:{scheme:'file',fsPath:'/fake/kopa'}}];
  events.folders();
  await command('#trust','workbench.trust.manage');
  workspace.isTrusted=true;events.trust();
  await page.locator('#trust').waitFor({state:'hidden'});
  await page.locator('#prompt').fill('Pavyzdys');
  await click('#ask');await go('abort');
  await page.getByText('Aptarimas sustabdytas.').waitFor();
  await go('login');await wait(()=>terminals.length===1);
  await page.locator('#prompt').fill('Sukurti failą');
  await click('#build');await wait(()=>terminals.length===2);
  assert.equal(terminals[1].shellArgs[0],'Sukurti failą');
  await click('#pow');await page.locator('#pow[aria-pressed=true]').waitFor();
  for(const [text,answer] of [['Sukurti svetainę','Kokia spalva?'],['Žalia','PLANAS']]){
    await page.locator('#prompt').fill(text);await click('#ask');
    await page.locator('.agent').filter({hasText:answer}).waitFor();
  }
  await go('approve');await wait(()=>terminals.length===3);
  assert.match(terminals[2].shellArgs[0],/PLANAS/);
  await click('#pow');await page.locator('#pow[aria-pressed=false]').waitFor();
  await go('commit');await page.getByText(/Nėra paruoštų/).waitFor();
  assert(!commands.some(([id])=>id==='git.commitStaged'));
  staged=true;await go('commit');await wait(()=>commands.some(([id])=>id==='git.commitStaged'));
  await go('prepare');await go('cancel');await page.locator('#preview').waitFor({state:'hidden'});
  assert.equal(pushes.length,0);
  await go('prepare');await click('#yes');await wait(()=>pushes.length===1);
  assert.deepEqual(pushes,['review']);
  await page.locator('#mic').hover();await page.mouse.down();
  await page.getByText('Ruošiu mikrofoną…').waitFor();await page.mouse.up();
  await page.getByText('LIEPA-3 · vietoje').waitFor();clicked.add('mic');
  await go('new');await wait(()=>panels.length===2);
  assert.equal(panels[1].title,'Pokalbis 2');
  assert.deepEqual(failures,[]);
  const controls=await page.locator('button').evaluateAll(nodes=>nodes.map(el=>el.id||el.dataset.go));
  assert.deepEqual([...clicked].sort(),controls.sort());
  console.log('Patikrinta mygtukų:',clicked.size,[...clicked].join(', '));
}

(async()=>{
  const browser=await chromium.launch();
  try{await check(await browser.newPage());}finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
