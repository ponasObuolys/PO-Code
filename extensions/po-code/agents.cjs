'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {spawn} = require('node:child_process');

const agents = {
  claude:{title:'Claude Code',commands:['claude']},
  codex:{title:'Codex',commands:['codex']},
  gemini:{title:'Gemini',commands:['agy','gemini']}
};
function discover() {
  const paths = [...(process.env.PATH || '').split(path.delimiter),path.join(os.homedir(),'.local','bin'),'/opt/homebrew/bin','/usr/local/bin'];
  const found={};
  for (const [id,agent] of Object.entries(agents)) {
    for (const command of agent.commands) {
      for (const folder of paths.filter(d=>path.isAbsolute(d))) {
        const file=path.join(folder,command+(process.platform==='win32'?'.exe':''));
        try {
          fs.accessSync(file,fs.constants.X_OK);
          if(fs.statSync(file).isFile()) { found[id]={file,command,title:agent.title}; break; }
        } catch { /* Continue with the next installation directory. */ }
      }
      if(found[id])break;
    }
  }
  return found;
}
function validPow(root) {
  return !!root && path.isAbsolute(root) &&
    ['commands/po-create-prd.md','commands/po-process-tasks.md','skills/po-create-prd/SKILL.md','.claude-plugin/plugin.json']
      .every(f=>fs.existsSync(path.join(root,f)));
}
function instructions(history, pow, agent) {
  const query=history.slice(-12).map(m=>(m.role==='user'?'Naudotojas':'Asistentas')+'\n'+m.text).join('\n\n');
  const role=pow
    ? 'Naudok „Ponas Obuolys Workflow“ darbo eigą. '+(agent==='codex'?'$po-create-prd':'/po-create-prd')+
      ' instrukcijas skaityk iš '+path.join(pow,'commands/po-create-prd.md')+
      '. Dabar vyksta tik reikalavimų aptarimas. Jei naudotojas dar neatsakė į patikslinančius klausimus, pirma užduok vieną konkretų klausimą ir lauk atsakymo. Surinkęs atsakymus pateik žmogui peržiūrėti įgyvendinimo planą su patikromis. Tik galutinį planą pradėk atskira eilute PLANAS. Jei negali pasiekti POW instrukcijų, aiškiai apie tai pasakyk ir neskelbk plano.'
    : 'Padėk suprasti projektą ir atsakyk į paskutinį klausimą.';
  return role+' Atsakyk lietuviškai. Šiuo etapu neredaguok failų, nerašyk į saugyklą ir nevykdyk git push.\n\n'+query;
}
function ask(agent, cwd, history, pow, signal, status) {
  const codex=agent.command==='codex';
  const args=codex?['exec','--sandbox','read-only','--json','--ephemeral','--skip-git-repo-check','-']:
    ['--print','--output-format','json','--permission-mode','plan','--tools','Read,Glob,Grep',...(pow?['--plugin-dir',pow]:[])];
  return new Promise((resolve,reject)=>{
    const child=spawn(agent.file,args,{cwd,shell:false,windowsHide:true,signal,timeout:300000});
    let stdout='',stderr='',result='',failure='';
    child.on('error',()=>reject(Error('Nepavyko paleisti agento. Patikrink, ar jis įdiegtas.')));
    child.stdin.on('error',()=>{});
    child.stderr.setEncoding('utf8').on('data',data=>{stderr=(stderr+data).slice(-1800)});
    child.stdout.setEncoding('utf8').on('data',data=>{
      stdout+=data;
      if(stdout.length>4000000){child.kill();return}
      if(codex){
        const lines=stdout.split('\n');stdout=lines.pop();
        for(const line of lines)parse(line)
      }
    });
    function parse(line){
      if(!line.trim())return;
      try{
        const ev=JSON.parse(line);
        if(codex){
          if(ev.type==='item.completed'&&ev.item?.type==='agent_message')result=ev.item.text;
          if(ev.type==='item.started')status('Skaitau projektą…');
          if(ev.type==='turn.failed')failure=ev.error?.message;
        }else if(ev.is_error)failure=ev.result;
        else result=ev.result;
      }catch{ /* Ignore CLI diagnostic lines. */ }
    }
    child.on('close',code=>{
      parse(stdout);
      if(code!==0||failure||!result){
        const detail=String(failure||stderr);
        const message=/usage limit|quota|rate limit/i.test(detail)?'Pasiekta agento naudojimo riba. Bandyk vėliau arba pasirink kitą agentą.':
          /not logged|authenticate|login|sign in/i.test(detail)?'Pirma prisijunk agento terminale.':
          'Agentas neatsakė. Patikrink jo būseną agento terminale.';
        reject(Error(message));
      }
      else resolve(result.trim())
    });
    child.stdin.end(instructions(history,pow,agent.command));
  })
}
function terminalArgs(agent, text, pow) {
  const prompt=text?'Užduotis. '+text+'\nPrieš git push visada sustok ir lauk atskiro naudotojo patvirtinimo.':'';
  const args=[];
  if(pow&&agent.command==='claude')args.push('--plugin-dir',pow);
  if (prompt) args.push(prompt);
  return args;
}
module.exports={agents,discover,validPow,instructions,ask,terminalArgs};
