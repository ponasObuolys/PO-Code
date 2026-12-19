'use strict';
const vscode = require('vscode');
const fs = require('node:fs');
const path = require('node:path');
const {randomBytes} = require('node:crypto');
const voice = require('./voice.cjs');
const git = require('./git.cjs');
const ai = require('./agents.cjs');
const powPlugin = require('./pow.cjs');
const {window,workspace,commands,Uri}=vscode;
const run=(id,...args)=>commands.executeCommand(id,...args);
const firstFolder=()=>workspace.workspaceFolders?.[0]?.uri;
function project() {
  const location=firstFolder();
  if(!location||location.scheme!=='file')throw Error('Pirma atverk vietinį projekto aplanką.');
  if(!workspace.isTrusted)throw Error('Patikrink aplanko turinį ir patvirtink projekto patikimumą.');
  return location.fsPath;
}
function html(view) {
  const nonce=randomBytes(18).toString('hex');
  const resource=file=>view.asWebviewUri(Uri.file(path.join(__dirname,'media',file))).toString();
  return fs.readFileSync(path.join(__dirname,'media','index.html'),'utf8')
    .replaceAll('{{nonce}}',nonce).replaceAll('{{source}}',view.cspSource)
    .replaceAll('{{version}}',require('./package.json').version)
    .replaceAll('{{logo}}',resource('obuolys.png')).replace('{{css}}',resource('style.css')).replace('{{js}}',resource('app.js'));
}
function activate(context) {
  const updates=require('./updates.cjs').registerUpdates(vscode,context,{
    appearance:require('./appearance.cjs').registerAppearance(vscode,context),
    showNotes:payload=>show().showNotes(payload)
  });
  const providers={};
  const chats=new Set();
  let number=1;
  // Keep the executable of an existing conversation stable during a rescan.
  function refreshAgents(){
    const added=ai.discover({known:providers});
    if(!Object.keys(added).length){ return; }
    Object.assign(providers,added);
    for(const chat of chats){ chat.updateAgents(); }
  }
  context.subscriptions.push(window.onDidChangeWindowState(state=>{
    if(state.focused){
      refreshAgents();
    }else{
      for(const chat of chats){ chat.stop(); }
    }
  }));
  function activateChat(chat){
    chats.delete(chat);
    chats.add(chat);
  }
  function openChat(agent){
    refreshAgents();
    const title=chats.size?'Pokalbis '+(++number):'PO-Code';
    const chat=createChat(context,providers,agent,title,{
      openChat,activateChat,close:chat=>chats.delete(chat),onReady:updates.onReady,
      updatePow:()=>{for(const tab of chats)tab.updatePow()}
    });
    activateChat(chat);
    return chat;
  }
  function show(){
    const current=Array.from(chats).at(-1);
    if(!current)return openChat();
    current.reveal();
    return current;
  }
  context.subscriptions.push(commands.registerCommand('poCode.open',()=>{show()}),
    commands.registerCommand('poCode.voiceFile',async()=>{
      const files=await window.showOpenDialog({filters:{WAV:['wav']},canSelectMany:false});
      if(files?.length)show().listen(files[0].fsPath);
    }),
    {dispose:()=>{for(const chat of chats)chat.dispose();chats.clear()}}
  );
  show();
}

// Each tab owns its drafts, history, agent request and Git confirmation.
function createChat(context,providers,agent,title,tabs) {
  let capture,panel,worker,timer,pending,controller,plan;
  let selected=agent||context.workspaceState.get('agent','claude');
  if(!providers[selected])selected=Object.keys(providers)[0]||'claude';
  function detectPow(){
    return powPlugin.findPow({
      saved:context.workspaceState.get('powRoot')||context.globalState.get('powFolder'),
      configured:workspace.getConfiguration('poCode').get('powPath'),agent:selected
    });
  }
  function activePow(){
    // Older versions saved an empty path when the user explicitly switched POW off.
    const disabled=context.workspaceState.get('powDisabled',context.workspaceState.get('powRoot')==='');
    return selected!=='gemini'&&workspace.isTrusted&&firstFolder()?.scheme==='file'&&!disabled?detectPow():'';
  }
  let pow=activePow();
  let history=[];
  const post=data=>panel?.webview.postMessage(data);
  let ready=false,notes;
  function finishNotes(approved=false){
    notes?.resolve(approved && notes.message.view==='preview' && panel?.visible===true);
    notes=undefined;
  }
  async function sendNotes(){
    const request=notes;
    try{
      if(await post(request.message))return;
    }catch{ /* The tab closed during delivery. */ }
    if(notes===request)finishNotes();
  }
  const notify=text=>post({kind:'error',text});
  function reset(){
    stop();
    controller?.abort();controller=undefined;
    pending=plan=undefined;history=[];post({kind:'reset'});
  }
  function state(focus=false){
    post({kind:'state',name:firstFolder()?path.basename(firstFolder().fsPath):'',trusted:workspace.isTrusted,
      agents:Object.keys(providers),selected,pow:!!pow,voice:voice.available(),focus});
  }
  const tab={
    listen,stop,reveal:()=>panel?.reveal(),dispose:()=>panel?.dispose(),
    updateAgents(){
      if(!providers[selected]){
        selected=Object.keys(providers)[0]||'claude';
        tab.updatePow();
      }else{
        state();
      }
    },
    showNotes(payload){
      finishNotes();
      return new Promise(resolve=>{
        notes={resolve,message:{kind:'notes',id:randomBytes(16).toString('hex'),...payload}};
        if(ready)void sendNotes();
      });
    },
    updatePow(){
      const root=activePow();
      if(pow!==root){
        pow=root;plan=undefined;
        post({kind:'plan',ready:false});
      }
      state();
    }
  };
  panel=window.createWebviewPanel('poCode',title,vscode.ViewColumn.Active,{
    enableScripts:true,retainContextWhenHidden:true,localResourceRoots:[Uri.file(path.join(__dirname,'media'))]
  });
  panel.iconPath=Uri.file(path.join(__dirname,'media','obuolys.png'));
  const disposing=[];
  panel.onDidDispose(()=>{
    finishNotes();panel=undefined;tabs.close(tab);reset();
    while(disposing.length)disposing.pop().dispose();
  },null,disposing);
  panel.onDidChangeViewState(()=>{
    if(panel?.active)tabs.activateChat(tab);
    if(!panel?.visible){stop();cancelPush()}
  },null,disposing);
  panel.webview.onDidReceiveMessage(m=>void action(m).catch(e=>notify(e.message)),null,disposing);
  workspace.onDidGrantWorkspaceTrust(()=>tab.updatePow(),null,disposing);
  workspace.onDidChangeWorkspaceFolders(()=>{reset();tab.updatePow()},null,disposing);
  workspace.onDidChangeConfiguration(e=>{if(e.affectsConfiguration('poCode.powPath'))tab.updatePow()},null,disposing);
  panel.webview.html=html(panel.webview);
  function stop(){
    capture=undefined;
    clearTimeout(timer);
    worker?.kill();
    worker=undefined;
    post({kind:'mic',text:''});
  }
  function listen(file,recording,samples) {
    if(worker)return;
    if(!voice.available())throw Error('Trūksta LIEPA-3 modelio. Žr. diegimo aprašą.');
    const reviewId=recording?.reviewId,reviewPlan=recording?.reviewPlan;
    // Sherpa's native wave reader uses external buffers, unavailable in Electron.
    const child=voice.createWorker(file,samples);
    worker=child;
    post({kind:'mic',text:'Atpažįstu vietoje…'});
    timer=setTimeout(()=>{if(worker===child){stop();notify('Įrašas sustabdytas. Bandyk trumpesnę frazę.')}},70000);
    function done(){
      if(worker!==child)return false;
      clearTimeout(timer);worker=undefined;post({kind:'mic',text:''});return true
    }
    child.on('error',()=>{if(done())notify('Nepavyko paleisti vietinio kalbos atpažinimo modulio.')});
    child.on('exit',()=>{if(done())notify('Nepavyko paleisti vietinio kalbos atpažinimo modulio.')});
    child.on('message',m=>{
      if(worker!==child)return;
      if(!done())return;
      if(m.error||!m.text)return notify(m.error?'Nepavyko apdoroti garso. Patikrink įrašą ir „LIEPA-3“ modelį.':'Kalbos neatpažinau. Bandyk dar kartą.');
      if(!file&&reviewId!==pending?.id)return notify('Pasikeitė siuntimo peržiūra. Pakartok komandą.');
      const type=file?'draft':voice.command(m.text,!!reviewId,!!reviewPlan);
      if(type==='approve'||type==='discuss'){
        if(!panel?.visible||reviewPlan!==plan)return notify('Pokalbis pasikeitė. Pakartok komandą.');
        return post({kind:'voiceAction',type});
      }
      if(type==='draft')post({kind:'draft',text:m.text});
      else if(type==='repeat')notify('Neišsiųsta. Pasakyk „patvirtinu siuntimą“ arba „nesiųsk“.');
      else void action({type,id:pending?.id,voice:true}).catch(e=>notify(e.message));
    })
  }
  function cancelPush(){pending=undefined;post({kind:'preview',data:null})}
  const offerPow=(text='')=>post({kind:'powOffer',text});
  async function setPow(enabled){
    if(enabled&&!firstFolder())return post({kind:'status',text:'POW rastas. Atverk patikimą projektą, kad galėtum jį naudoti.'});
    project();
    await context.workspaceState.update('powDisabled',!enabled);
    tabs.updatePow();
    post({kind:'status',text:pow?'POW įjungtas šiame projekte.':'POW išjungtas šiame projekte.'});
  }
  async function togglePow(){
    if(pow&&powPlugin.validPow(pow))return setPow(false);
    if(pow)tabs.updatePow();
    if(!detectPow())return offerPow();
    return setPow(true);
  }
  async function connectPow(){
    // The user may have finished installing POW while the dialog was open.
    if(!detectPow()){
      const folder=firstFolder()?.fsPath;
      const picked=await window.showOpenDialog({canSelectFiles:false,canSelectFolders:true,canSelectMany:false,
        title:'Pasirink patikimą „Ponas Obuolys Workflow“ aplanką',openLabel:'Prijungti POW'});
      if(!picked?.length||!panel?.visible||folder!==firstFolder()?.fsPath)return;
      const root=picked[0].fsPath;
      if(!powPlugin.validPow(root))return offerPow('Neradau POW failų. Pasirink pagrindinį „Ponas Obuolys Workflow“ aplanką.');
      if(folder){
        project();
        await context.workspaceState.update('powRoot',root);
      }else{
        await context.globalState.update('powFolder',root);
      }
    }
    return setPow(true);
  }
  async function buyPow(){
    if(!panel?.visible)return;
    try{
      if(await vscode.env.openExternal(Uri.parse(powPlugin.purchaseUrl)))return;
    }catch{ /* Offer a retry if the default browser is unavailable. */ }
    return offerPow('Nepavyko atverti naršyklės. Bandyk dar kartą arba apsilankyk adresu '+powPlugin.purchaseUrl);
  }
  async function actAgent(type,text){
    const cwd=project(),agent=providers[selected];
    if(selected==='gemini'&&pow&&type!=='login')throw Error('POW veikia su „Claude Code“ ir „Codex“. Pasirink vieną jų arba išjunk POW.');
    if(!agent)throw Error('Agentas nerastas. Patikrink, ar jis įdiegtas ir pasiekiamas terminale.');
    if(controller)throw Error('Pirma sustabdyk vykdomą užduotį.');
    if(pow&&!powPlugin.validPow(pow)){
      tabs.updatePow();
      if(!pow)return offerPow('Anksčiau prijungtas POW aplankas nepasiekiamas.');
      throw Error('POW atnaujintas. Iš naujo aptark užduotį.');
    }
    if(type==='approve'){
      if(!plan||!pow)throw Error('Pirma sulauk POW plano.');
      text='Patvirtintas planas. Taikyk POW iš '+pow+' ir įgyvendink tik šį planą.\n'+plan;
      plan=undefined;post({kind:'plan',ready:false});
    }else if(type==='build'&&pow)throw Error('Kai POW aktyvus, pirma aptark ir patvirtink planą.');
    if(type==='login'||type==='build'||type==='approve'){
      if(selected==='gemini'&&text){await vscode.env.clipboard.writeText(text);window.showInformationMessage('Užduotis nukopijuota. Įklijuok ją į „Gemini“ terminalą.');}
      const args=ai.terminalArgs(agent,selected==='gemini'?'':text,pow);
      const terminal=window.createTerminal({name:agent.title,cwd,shellPath:agent.file,shellArgs:args,location:vscode.TerminalLocation.Editor});
      terminal.show();return;
    }
    if(!text)return;
    if(selected==='gemini')throw Error('Šioje versijoje „Gemini“ veikia per terminalą.');
    const job=controller=new AbortController();
    const workflow=pow;
    plan=undefined;
    post({kind:'plan',ready:false});
    post({kind:'message',role:'user',text});
    post({kind:'work',text:pow?'Ruošiu POW klausimus…':'Laukiu atsakymo…'});
    const next=[...history,{role:'user',text}];
    try{
      const answer=await ai.ask(agent,cwd,next,pow,job.signal,status=>{if(controller===job)post({kind:'work',text:status})});
      if(controller!==job)return;
      history=[...next,{role:'agent',text:answer}].slice(-12);
      post({kind:'message',role:'agent',text:answer});
      if(pow&&workflow===pow&&next.length>=3&&/^\s*#*\s*\**PLANAS\b/i.test(answer)){
        plan=answer;post({kind:'plan',ready:true})
      }
    }catch(e){if(!job.signal.aborted)throw e}
    finally{if(controller===job){controller=undefined;post({kind:'work',text:''})}}
  }
  async function action(m){
    if(!m||typeof m.type!=='string')return;
    const text=typeof m.text==='string'?m.text.trim().slice(0,16000):'';
    switch(m.type){
      case 'ready':
        ready=true;
        state(title!=='PO-Code');
        if(notes)return sendNotes();
        return tabs.onReady();
      case 'notesClosed':
        if(notes && m.id===notes.message.id)finishNotes(m.approve===true);
        return;
      case 'updates':return run('poCode.updateMenu');
      case 'new':tabs.openChat(selected);return;
      case 'folder':return run('workbench.action.files.openFolder');
      case 'files':case 'changes':case 'terminal':
        if(m.type==='terminal'&&firstFolder())project();
        return run('poCode.toggleView',m.type,!!m.voice);
      case 'trust':return run('workbench.trust.manage');
      case 'micStart':
        if(worker||!panel?.visible)return;
        capture={reviewId:pending?.id,reviewPlan:plan};
        return post({kind:'mic',text:'Ruošiu mikrofoną…'});
      case 'micReady':if(capture)post({kind:'mic',text:'Klausau…'});return;
      case 'micCancel':case 'micStop':if(capture)stop();return;
      case 'micError':stop();return notify(text);
      case 'micAudio':{
        if(!capture||worker||!panel?.visible)return;
        const recording=capture;
        capture=undefined;
        return listen(undefined,recording,m.samples);
      }
      case 'pow':return togglePow();
      case 'powBuy':return buyPow();
      case 'powConnect':return connectPow();
      case 'select':
        if(!Object.hasOwn(providers,m.id))return;
        selected=m.id;reset();tab.updatePow();await context.workspaceState.update('agent',selected);return;
      case 'ask':case 'build':case 'approve':case 'login':return actAgent(m.type,m.type==='login'?'':text);
      case 'abort':
        if(!controller)return notify('Šiuo metu nėra vykdomo aptarimo.');
        controller.abort();
        return post({kind:'status',text:'Aptarimas sustabdytas.'});
      case 'commit':{
        const cwd=project();
        await run('workbench.view.scm');
        if(!await git.git(cwd,'diff','--cached','--name-only','-z')){
          return notify('Nėra paruoštų pakeitimų. Pakeitimų skydelyje pažymėk failus, kuriuos nori įrašyti.');
        }
        return run('git.commitStaged');
      }
      case 'prepare':{
        cancelPush();
        const data=await git.summary(project());
        if(!panel?.visible)return;
        pending=data;post({kind:'preview',data});return
      }
      case 'cancel':cancelPush();return;
      case 'confirm':{
        if(!pending||!panel?.visible||pending.id!==m.id)return;
        const id=pending.id;cancelPush();
        post({kind:'status',text:'Siunčiu į „GitHub“…'});
        await git.push(project(),id);
        post({kind:'status',text:'Pakeitimai išsiųsti į „GitHub“.'});return
      }
    }
  }
  return tab;
}
module.exports={activate};
