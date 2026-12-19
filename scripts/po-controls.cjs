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
  const links=[],globalPrefs=new Map();
  const storage=values=>({get:(k,d)=>values.get(k)??d,update:(k,v)=>values.set(k,v)});
  let detected='',picked,canOpen=true,pickers=0;
  const listen = name => fn => { events[name] = fn; };
  const workspace = {
    isTrusted:false, workspaceFolders:[], getConfiguration:()=>({get:()=>''}),
    onDidGrantWorkspaceTrust:listen('trust'),onDidChangeWorkspaceFolders:listen('folders'),
    onDidChangeConfiguration:listen('config')
  };
  const vscode = {
    workspace, ViewColumn:{Active:-1}, TerminalLocation:{Editor:2}, Uri:{file:fsPath=>({fsPath}),parse:value=>new URL(value)},
    env:{openExternal:async uri=>{links.push(uri.href);return canOpen}},
    commands:{
      registerCommand:()=>({dispose(){}}),
      executeCommand:(...args)=>{ commands.push(args); }
    },
    window:{
      onDidChangeWindowState:listen('focus'),
      showOpenDialog:async()=>{pickers++;return picked?[{fsPath:picked}]:undefined},
      createTerminal:opts=>({show:()=>terminals.push(opts)}),
      createWebviewPanel:(_type,title)=>{
        const panel={title,visible:true,reveal(){},onDidDispose:()=>{},onDidChangeViewState:()=>{},webview:{
          cspSource:host,asWebviewUri:uri=>host+'/'+path.basename(uri.fsPath),
          onDidReceiveMessage:fn=>{panel.receive=fn;},
          postMessage:data=>page.evaluate(data=>window.dispatchEvent(new MessageEvent('message',{data})),data)
        }};
        panels.push(panel);
        return panel;
      }
    }
  };
  let staged=false,showNotes;
  const installed={claude:{title:'Claude Code'}};
  const mocks={
    './appearance.cjs':{registerAppearance(){}},
    vscode, './updates.cjs':{registerUpdates(_,context,services){showNotes=services.showNotes;return {onReady(){}}}}, './voice.cjs':{available:()=>true},
    './pow.cjs':{
      purchaseUrl:require('../extensions/po-code/pow.cjs').purchaseUrl,
      validPow:root=>root==='/fake/pow'||(!!root&&root===detected),
      findPow:({saved})=>saved==='/fake/pow'?saved:detected
    },
    './git.cjs':{
      git:async()=>staged?'failas.txt':'',
      summary:async()=>({repo:'pavyzdys/kopa',branch:'main',dest:'main',commits:'Įrašas',files:['failas.txt'],id:'review'}),
      push:async(_,id)=>pushes.push(id)
    },
    './agents.cjs':{
      discover:()=>({...installed}),
      terminalArgs:(_,text)=>[text],
      ask:async(_,cwd,history,pow,signal)=>{
        if(!pow)return new Promise((resolve,reject)=>signal.addEventListener('abort',()=>reject(Error('stop'))));
        return history.length===1?'Kokia spalva?':'PLANAS\nKeisti spalvą';
      }
    }
  };
  const file=path.join(dir,'main.cjs'), local=require('node:module').createRequire(file), mod={};
  require('node:vm').compileFunction(fs.readFileSync(file,'utf8'),['require','module','__dirname'],{filename:file})(
    name=>mocks[name]??local(name),mod,dir);
  const context={subscriptions,workspaceState:storage(state),globalState:storage(globalPrefs)};
  mod.exports.activate(context);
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
  await page.locator('#agent option[value="codex"]:disabled').waitFor({state:'attached'});
  await page.locator('#prompt').fill('Juodraštis');
  installed.codex={title:'Codex'};
  installed.gemini={title:'Gemini'};
  events.focus({focused:true});
  await page.locator('#agent option[value="codex"]:enabled').waitFor({state:'attached'});
  assert.equal(await page.locator('#agent option:disabled').count(),0);
  assert.equal(await page.locator('#agent').inputValue(),'claude');
  assert.equal(await page.locator('#prompt').inputValue(),'Juodraštis');
  await page.locator('#prompt').fill('');
  const dialog=page.locator('#powDialog');
  const pressed=async active=>page.locator('#pow[aria-pressed='+active+']').waitFor();
  const shot=async name=>{
    if(!process.env.PO_TEST_PICTURES)return;
    await page.screenshot({path:path.join(process.env.PO_TEST_PICTURES,name+'.png'),animations:'disabled'});
  };
  const entries=require('../extensions/po-code/changelog.cjs').history();
  const current=entries[0].version;
  const notes=page.locator('#notesDialog');
  let decision=showNotes({view:'current',current,entries});
  await notes.waitFor();
  await shot('kas-naujo');
  await click('#notesHistory');
  assert.equal(await page.locator('#notesVersion option').count(),entries.length);
  await page.selectOption('#notesVersion','0.2.0');
  await notes.getByText('Saugumo pataisymai').waitFor();
  await page.setViewportSize({width:320,height:480});
  assert(await notes.evaluate(el=>el.clientWidth===el.scrollWidth));
  await page.evaluate(()=>document.body.classList.add('vscode-dark'));
  await shot('istorija');
  await click('#notesClose');
  assert.equal(await decision,false);
  await page.setViewportSize({width:1280,height:720});
  const preview={view:'preview',current:'0.4.0',entries:[structuredClone(entries[0])],size:'187 MB'};
  decision=showNotes(preview);
  await notes.waitFor();
  await shot('perziura');
  await click('#notesLater');
  assert.equal(await decision,false);
  preview.entries[0].groups[0].items[0]='<img src=x onerror=alert(1)>';
  decision=showNotes(preview);
  await notes.getByText('<img src=x onerror=alert(1)>').waitFor();
  assert.equal(await page.locator('#notesBody img').count(),0);
  await page.keyboard.press('Escape');
  assert.equal(await decision,false);
  decision=showNotes(preview);
  await click('#notesDone');
  assert.equal(await decision,true);
  await page.evaluate(()=>document.body.classList.remove('vscode-dark'));
  await click('#pow');await dialog.waitFor();
  assert.equal(links.length,0);
  assert.equal(pickers,0);
  await shot('pow-dialog');
  await page.setViewportSize({width:360,height:580});
  await page.evaluate(()=>document.body.classList.add('vscode-dark'));
  await shot('pow-dark');
  assert(await dialog.evaluate(el=>el.scrollWidth===el.clientWidth));
  await page.evaluate(()=>document.body.classList.remove('vscode-dark'));
  await page.setViewportSize({width:1280,height:720});
  await click('#powClose');await dialog.waitFor({state:'hidden'});
  await click('#pow');await dialog.waitFor();
  await click('#powBuy');await wait(()=>links.length===1);
  assert.deepEqual(links,['https://ponasobuolys.lt/irankiai/ponas-obuolys-workflow']);
  canOpen=false;
  await click('#pow');await click('#powBuy');
  await page.locator('#powError').filter({hasText:'Nepavyko'}).waitFor();
  await page.keyboard.press('Escape');
  await dialog.waitFor({state:'hidden'});
  assert(await page.locator('#pow').evaluate(el=>el===document.activeElement));
  assert.equal(state.size,0);
  for(const id of ['project','open'])await command('#'+id,'workbench.action.files.openFolder');
  for(const id of ['files','changes','terminal'])await command('[data-go="'+id+'"]','poCode.toggleView',id,false);
  detected='/fake/installed';
  workspace.workspaceFolders=[{uri:{scheme:'file',fsPath:'/fake/kopa'}}];
  events.folders();
  await pressed(false);
  await command('#trust','workbench.trust.manage');
  workspace.isTrusted=true;events.trust();
  await page.locator('#trust').waitFor({state:'hidden'});
  await pressed(true);
  await shot('pow-active');
  await page.selectOption('#agent','gemini');
  await page.locator('#pow').waitFor({state:'hidden'});
  await page.selectOption('#agent','codex');
  await pressed(true);
  await click('#pow');await pressed(false);
  assert.equal(state.get('powDisabled'),true);
  events.folders();await pressed(false);
  await click('#pow');await pressed(true);
  assert.equal(pickers,0);
  detected='';
  await click('#pow');await dialog.waitFor();
  await click('#powConnect');await wait(()=>pickers===1);
  await pressed(false);
  await click('#pow');await dialog.waitFor();
  detected='/fake/installed';
  await click('#powConnect');await pressed(true);
  assert.equal(pickers,1);
  await click('#pow');await pressed(false);
  detected='';
  await page.locator('#prompt').fill('Pavyzdys');
  await click('#ask');await go('abort');
  await page.getByText('Aptarimas sustabdytas.').waitFor();
  await go('login');await wait(()=>terminals.length===1);
  await page.locator('#prompt').fill('Sukurti failą');
  await click('#build');await wait(()=>terminals.length===2);
  assert.equal(terminals[1].shellArgs[0],'Sukurti failą');
  await click('#pow');await dialog.waitFor();
  picked='/wrong';await click('#powConnect');
  await page.locator('#powError').filter({hasText:'Neradau POW failų'}).waitFor();
  picked='/fake/pow';await click('#powConnect');await pressed(true);
  assert.equal(state.get('powRoot'),picked);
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
  panels[1].receive({type:'ready'});await pressed(false);
  assert.equal(links.length,2);
  assert.deepEqual(failures,[]);
  const controls=await page.locator('button').evaluateAll(nodes=>nodes.map(el=>el.id||el.dataset.go));
  assert.deepEqual([...clicked].sort(),controls.sort());
  console.log('Patikrinta mygtukų:',clicked.size,[...clicked].join(', '));
}

(async()=>{
  const browser=await chromium.launch();
  try{await check(await browser.newPage());}finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
