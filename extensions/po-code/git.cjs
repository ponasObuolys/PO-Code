'use strict';
const {execFile} = require('node:child_process');
const execute = require('node:util').promisify(execFile);
const path = require('node:path');
const crypto = require('node:crypto');
async function git(cwd,...args) {
  try {
    const {stdout}=await execute('git',args,{cwd,timeout:60000,maxBuffer:2**21,windowsHide:true,
      env:{...process.env,GIT_TERMINAL_PROMPT:'0'}});
    return stdout.trimEnd();
  } catch(e) {
    const err=String(e.stderr || e.message);
    if(e.code==='ENOENT')throw Error('Nepavyko rasti „Git“. Patikrink, ar programa įdiegta.');
    if(/not a git repository/i.test(err))throw Error('Šis aplankas dar neturi „Git“ saugyklos. Atverk pakeitimų skydelį ir sukurk saugyklą.');
    if(/no such remote/i.test(err))throw Error('Pirma prijunk šį projektą prie „GitHub“ saugyklos.');
    if(/permission denied|authentication failed|could not read username/i.test(err))throw Error('Patikrink prisijungimą prie „GitHub“ ir prieigą prie saugyklos.');
    if(/non-fast-forward|fetch first/i.test(err))throw Error('Nuotolinėje šakoje yra naujų pakeitimų. Pirma juos atsisiųsk ir peržiūrėk.');
    if(args[0]==='symbolic-ref')throw Error('Pirma pasirink vietinę šaką.');
    if(args[0]==='rev-parse'&&args.includes('HEAD'))throw Error('Pirma įrašyk bent vieną pakeitimą.');
    if(args.includes('push'))throw Error('Siuntimo patvirtinti nepavyko. Prieš bandydamas dar kartą patikrink šaką ir ryšį su „GitHub“.');
    throw Error('„Git“ veiksmas nepavyko. Patikrink saugyklos būseną terminale.');
  }
}
function repoName(url) {
  const m=/^(?:git@github\.com:|ssh:\/\/git@github\.com\/|https:\/\/github\.com\/)([\w.-]+\/[\w.-]+)$/i.exec(url);
  if (!m) throw Error('Šiam siuntimui reikia tiesioginio „GitHub“ SSH arba HTTPS adreso be įterptų prisijungimo duomenų.');
  return m[1].replace(/\.git$/i,'');
}
async function summary(cwd) {
  const branch=await git(cwd,'symbolic-ref','--short','HEAD');
  const head=await git(cwd,'rev-parse','--verify','HEAD');
  const remote=await git(cwd,'config','--get','branch.'+branch+'.remote').catch(()=>'origin');
  if (!/^[\w][\w.-]*$/.test(remote)) throw Error('Nepalaikomas nuotolinės saugyklos pavadinimas.');
  const target=await git(cwd,'config','--get','branch.'+branch+'.merge').catch(()=>'refs/heads/'+branch);
  if (!target.startsWith('refs/heads/')) throw Error('Pasirink šaką.');
  await git(cwd,'check-ref-format',target);
  const url=await git(cwd,'remote','get-url','--push','--all',remote);
  const repo=repoName(url);
  const dest=target.slice(11);
  const base=await git(cwd,'rev-parse','--verify','refs/remotes/'+remote+'/'+dest).catch(()=>'');
  if (base===head) throw Error('Nėra naujų įrašų siųsti. Pirmiausia įrašyk pakeitimus.');
  if (base) await git(cwd,'merge-base','--is-ancestor',base,head).catch(()=>{throw Error('Pirma suderink vietinę ir nuotolinę šakas.');});
  const range=base?base+'..'+head:head;
  const commits=await git(cwd,'log','--format=%h %s',range);
  const files=await git(cwd,'-c','core.quotePath=false','log','--format=','--name-only','-z',range);
  const names=[...new Set(files.split('\0').map(x=>x.replace(/^\n/,'')).filter(Boolean))].sort();
  const id=crypto.createHash('sha256').update(JSON.stringify([path.resolve(cwd),head,branch,target,url,remote,base])).digest('hex');
  return {id,head,branch,dest,remote,repo,commits,files:names,newBranch:!base};
}
async function push(cwd,approved,run=git) {
  const current=await summary(cwd);
  if (!approved || current.id!==approved) throw Error('Keitėsi įrašai, šaka arba saugykla. Iš naujo peržiūrėk siuntimą.');
  return run(cwd,'-c','push.followTags=false','-c','remote.'+current.remote+'.mirror=false',
    'push','--no-follow-tags','--recurse-submodules=no',current.remote,current.head+':refs/heads/'+current.dest);
}
module.exports={summary,push,git,repoName};
