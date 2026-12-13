'use strict';
const vscode=acquireVsCodeApi();
const $=s=>document.querySelector(s);
const send=(type,props={})=>vscode.postMessage({type,...props});
const icons={
 history:'M3 11a9 9 0 1 1 2.2 7M3 5v6h6m3-4v5l3 2',
 folder:'M2 6q0-2 2-2h6l2 3h8q2 0 2 2v9q0 2-2 2H4q-2 0-2-2Z',
 files:'M9 3h7l4 4v12H9zM5 6H4v16h11',
 git:'M6 8v9m0 0q12 0 12-9M9 5a3 3 0 1 1-6 0 3 3 0 1 1 6 0Zm12 0a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM9 19a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
 plus:'M12 5v14M5 12h14',right:'M4 12h16m-7-7 7 7-7 7',up:'M12 20V4m-7 7 7-7 7 7',
 lock:'M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0v3m-4 4v3',
 terminal:'M4 6l6 6-6 6m9 0h7',
 pow:'M5 5h14v5H5zM5 14h6v5H5zm10 0h4v5h-4z',
 close:'M6 6l12 12M6 18 18 6',check:'M4 12l5 5L20 6',external:'M5 19 18 6M7 6h11v11',
 mic:'M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0ZM5 10v1a7 7 0 0 0 14 0v-1m-7 7v5m-4 0h8'
};
for(const i of document.querySelectorAll('i[data-icon]')){
 i.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+icons[i.dataset.icon]+'"/></svg>';
}
function wave(){
 const canvas=$('canvas'),ctx=canvas.getContext('2d');
 const dark=document.body.classList.contains('vscode-dark');
 ctx.clearRect(0,0,1000,340);
 for(let row=0;row<36;row++){
  const t=row/35;
  for(let col=0;col<139;col++){
   const x=col/138,edge=Math.sin(Math.PI*x);
   const y=163+edge*(84*Math.sin(2.42*Math.PI*x+1.6*t-.72)+
     45*Math.cos(4.5*Math.PI*x-1.6*t)+100*(t-.5));
   ctx.fillStyle='hsla('+(246-64*x+10*t)+',83%,'+(dark?70:48)+'%,'+(.18+.76*edge)+')';
   ctx.beginPath();ctx.arc(x*985+7,y,1+1.24*edge,0,Math.PI*2);ctx.fill();
  }
 }
}
wave();
new MutationObserver(wave).observe(document.body,{attributes:true,attributeFilter:['class']});
const prompt=$('#prompt'),agent=$('#agent'),mic=$('#mic');
const powDialog=$('#powDialog');
$('#powClose').onclick=()=>powDialog.close();
for(const id of ['powBuy','powConnect']){
 $('#'+id).onclick=()=>{powDialog.close();send(id)};
}
powDialog.addEventListener('close',()=>$('#pow').focus());
const notesDialog=$('#notesDialog'),versions=$('#notesVersion'),notesBody=$('#notesBody');
const ltDate=new Intl.DateTimeFormat('lt-LT',{dateStyle:'long',timeZone:'UTC'});
function showNotes({view,entries,current,size,id}){
 end(true);
 const install=view==='preview';
 function render(entry){
  $('#notesTitle').textContent=install?'Kas pasikeis?':view==='history'?'Versijų istorija':'Kas naujo?';
  $('#notesDate').textContent=ltDate.format(new Date(entry.date));
  versions.hidden=view!=='history';
  $('#notesBadge').textContent=install?current+' → '+entry.version+' · '+size:
   view==='current'?'PO-Code '+entry.version:entry.version===current?'Įdiegta':'Ankstesnė versija';
  $('#notesHistory').hidden=view!=='current';
  $('#notesLater').hidden=!install;
  $('#notesDone').textContent=install?'Atsisiųsti ir diegti':'Supratau';
  notesBody.replaceChildren();
  for(const group of entry.groups){
   const title=document.createElement('h3'),list=document.createElement('ul');
   title.textContent=group.label;
   title.className=group.kind;
   for(const text of group.items){
    const item=document.createElement('li');
    item.textContent=text;
    list.append(item);
   }
   notesBody.append(title,list);
  }
  notesBody.scrollTop=0;
 }
 versions.replaceChildren(...entries.map(entry=>new Option('PO-Code '+entry.version,entry.version)));
 versions.onchange=()=>render(entries[versions.selectedIndex]);
 $('#notesHistory').onclick=()=>{view='history';render(entries[0]);versions.focus()};
 function close(approve){
  send('notesClosed',{id,approve});
  notesDialog.close();
 }
 $('#notesClose').onclick=$('#notesLater').onclick=()=>close(false);
 $('#notesDone').onclick=()=>close(install);
 notesDialog.oncancel=()=>send('notesClosed',{id,approve:false});
 render(entries[0]);
 if(!notesDialog.open)notesDialog.showModal();
 $('#notesClose').focus();
}
const agentNames=new Map(Array.from(agent.options,opt=>[opt.value,opt.textContent]));
let info={},preview=null,holding=null,spokenDraft;
function tell(text,error=false){
 $('#alert').className=error?'error':'';
 $('#alert').textContent=text;$('#alert').hidden=!text;
}
function scroll(){requestAnimationFrame(()=>{$('main').scrollTop=$('main').scrollHeight})}
function resize(){prompt.style.height='auto';prompt.style.height=prompt.scrollHeight+'px'}
function display(m){
 info=m;$('#project span').textContent=m.name||'Atverti aplanką';
 $('#open').hidden=!!m.name;$('#trust').hidden=!m.name||m.trusted;
 $('#pow').setAttribute('aria-pressed',String(m.pow));
 $('#pow').title=m.pow?'POW įjungtas. Išjungti šiame projekte':'Prijungti „Ponas Obuolys Workflow“';
 if(m.pow&&powDialog.open)powDialog.close();
 $('#subtitle').textContent=m.pow?'Pirmiausia aptarsime idėją ir kartu patvirtinsime planą.':
   (m.name?'Aprašyk idėją arba diktuok lietuviškai.':'Pasirink aplanką, kuriame dirbsime.');
 $('#audioStatus').textContent=m.voice?'LIEPA-3 · vietoje':'Trūksta LIEPA-3';
 mic.disabled=!m.voice;
 for(const opt of agent.options){
   const missing=!m.agents.includes(opt.value);
   opt.disabled=missing;
   opt.textContent=agentNames.get(opt.value)+(missing?' · nerastas':'');
 }
 agent.value=m.selected;
 $('#ask').hidden=m.selected==='gemini';
 $('#build').hidden=m.pow;
 $('#pow').hidden=m.selected==='gemini'&&!m.pow;
 if(m.selected==='gemini')tell('„Gemini“ naudoja terminalą. Paspaudus „Kurti“, tekstas bus nukopijuotas į iškarpinę.');
 if(m.focus){
   $('h1').textContent='Naujas pokalbis';
   prompt.focus();
 }
}
function drawPreview(data){
 preview=data;$('#preview').hidden=!data;
 $('#welcome').hidden=!!data||!!$('#messages').children.length;
 if(!data)return;
 $('#destination').textContent=data.repo+' → '+data.dest;
 $('#scope').textContent='Vietinė šaka „'+data.branch+'“. Siunčiami tik įrašyti pakeitimai.'+(data.newBranch?' Nėra vietinės tikslinės šakos kopijos, todėl rodoma visa istorija.':'');
 $('#commits').textContent=data.commits;$('#paths').textContent=data.files.join('\n');
 $('#preview').scrollIntoView({block:'start'});
}
window.addEventListener('message',({data:m})=>{
 switch(m.kind){
  case 'state':display(m);break;
  case 'notes':showNotes(m);break;
  case 'powOffer':
   end(true);
   $('#powError').textContent=m.text;
   $('#powError').hidden=!m.text;
   if(!powDialog.open)powDialog.showModal();
   break;
  case 'preview':drawPreview(m.data);break;
  case 'reset':
   $('#messages').replaceChildren();drawPreview(null);tell('');
   $('#work').hidden=$('#approve').hidden=true;$('#ask').disabled=false;break;
  case 'work':
   $('#work').hidden=!m.text;$('#work span').textContent=m.text;$('#ask').disabled=!!m.text;break;
  case 'message':{
   $('#welcome').hidden=true;
   if(m.role==='agent'){
    const title=document.createElement('div');title.className='cap';
    title.textContent=agent.selectedOptions[0].textContent;$('#messages').append(title)
   }else{prompt.value='';resize()}
   const line=document.createElement('div');line.className='message '+m.role;line.textContent=m.text;
   $('#messages').append(line);scroll();break
  }
  case 'draft':prompt.value=[prompt.value,m.text].filter(Boolean).join(' ');prompt.focus();resize();tell('Tekstą gali pataisyti.'+(info.selected==='gemini'?'':' Norėdamas pateikti jį agentui, pasakyk „Aptark užduotį“.'));break;
  case 'voiceAction':
   if(powDialog.open||notesDialog.open||preview||!document.hasFocus()||prompt.value!==spokenDraft){
    tell('Langas arba užduotis pasikeitė. Pakartok komandą.',true);break;
   }
   if(m.type==='discuss'&&!$('#ask').hidden&&!$('#ask').disabled)submit('ask');
   if(m.type==='approve'&&!$('#approve').hidden){
    if(prompt.value.trim())tell('Dar turi juodraštį. Prieš tvirtindamas planą aptark jį arba išvalyk lauką.');
    else send('approve');
   }
   break;
  case 'mic':
   $('#audioStatus').textContent=m.text||'LIEPA-3 · vietoje';
   mic.classList.toggle('active',!!m.text&&m.text.startsWith('Klausau'));break;
  case 'plan':$('#approve').hidden=!m.ready;break;
  case 'status':case 'error':tell(m.text,m.kind==='error');break;
 }
});
function submit(type){
 if(!prompt.value.trim()){tell('Įrašyk arba padiktuok užduotį.');prompt.focus();return}
 if(!info.name){send('folder');return}
 if(!info.trusted){send('trust');return}
 tell('');send(type,{text:prompt.value});
}
for(const button of document.querySelectorAll('[data-go]')){
 button.onclick=()=>{tell('');send(button.dataset.go)}
}
$('#yes').onclick=()=>{if(preview)send('confirm',{id:preview.id})};
agent.onchange=()=>{tell('');send('select',{id:agent.value})};
$('#ask').onclick=()=>submit('ask');
$('#build').onclick=()=>submit('build');
prompt.oninput=resize;
prompt.onkeydown=e=>{
 if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();submit(info.selected==='gemini'?'build':'ask')}
};
function begin(id){
 if(holding!==null||mic.disabled||$('#audioStatus').textContent.startsWith('Atpažįstu'))return;
 holding=id;spokenDraft=prompt.value;tell('');send('micStart')
}
function end(cancel=false){
 if(holding===null)return;
 holding=null;send(cancel?'micCancel':'micStop')
}
mic.onpointerdown=e=>{
 if(e.button===0&&holding===null){mic.setPointerCapture(e.pointerId);begin(e.pointerId)}
};
mic.onpointerup=e=>{if(holding===e.pointerId)end()};
mic.onpointercancel=mic.onlostpointercapture=e=>{if(holding===e.pointerId)end(true)};
window.addEventListener('keydown',e=>{
 if(powDialog.open||notesDialog.open)return;
 if(e.key==='Escape'){end(true);if(preview)send('cancel')}
 if((e.altKey&&e.code==='Space')||(e.target===mic&&['Space','Enter'].includes(e.code))){
  e.preventDefault();if(!e.repeat)begin(e.code);
 }
});
window.addEventListener('keyup',e=>{if(e.code===holding)end()});
window.addEventListener('blur',()=>end(true));
document.addEventListener('visibilitychange',()=>{if(document.hidden)end(true)});
send('ready');
