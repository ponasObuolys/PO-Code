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
const npmPackages = {
	claude: '@anthropic-ai/claude-code',
	codex: '@openai/codex',
	gemini: '@google/gemini-cli'
};

function isFile(file, mode = fs.constants.F_OK) {
	try {
		if (!fs.statSync(file, { throwIfNoEntry: false })?.isFile()) {
			return false;
		}
		if (mode !== fs.constants.F_OK) {
			fs.accessSync(file, mode);
		}
		return true;
	} catch {
		return false;
	}
}

/** Resolve the official npm package without interpreting a batch file or passing prompts to a shell. */
function npmLauncher(folder, command, node) {
	const name = npmPackages[command];
	if (!name || !['.cmd', '.ps1', '.bat'].some(ext => isFile(path.join(folder, command + ext)))) {
		return;
	}
	const root = path.join(folder, 'node_modules', name);
	const manifest = path.join(root, 'package.json');
	try {
		const stat = fs.statSync(manifest);
		if (!stat.isFile() || stat.size > 256 * 1024) {
			return;
		}
		const pkg = JSON.parse(fs.readFileSync(manifest, 'utf8'));
		const entry = typeof pkg.bin === 'string' ? pkg.bin : pkg.bin?.[command];
		if (pkg.name !== name || typeof entry !== 'string' || path.isAbsolute(entry) || entry.includes(':') || entry.split(/[\\/]/).includes('..')) {
			return;
		}
		const file = path.join(root, entry);
		if (/\.exe$/i.test(file) && isFile(file, fs.constants.X_OK)) {
			return { file };
		}
		if (/\.[cm]?js$/i.test(file) && isFile(file, fs.constants.R_OK)) {
			const adjacent = path.join(folder, 'node.exe');
			const runtime = isFile(adjacent, fs.constants.X_OK) ? adjacent : node();
			if (runtime) {
				return { file: runtime, script: file };
			}
		}
	} catch {
		// Incomplete installation. Keep looking in the other directories.
	}
}

function discover({ env = process.env, home = os.homedir(), windows = process.platform === 'win32', known = {} } = {}) {
	const searchPath = windows ? env.PATH || env.Path || env.path : env.PATH;
	const folders = (searchPath || '').split(windows ? ';' : ':')
		.map(dir => windows ? dir.trim().replace(/^"(.*)"$/, '$1') : dir)
		.filter(dir => path.isAbsolute(dir));
	let runtime;
	const node = () => runtime ??= [...folders.map(dir => path.join(dir, 'node.exe')), path.join(__dirname, 'runtime', 'node.exe')]
		.find(file => isFile(file, fs.constants.X_OK));
	const paths = new Set([...folders, path.join(home, '.local', 'bin')]);
	if (windows) {
		if (env.APPDATA) { paths.add(path.join(env.APPDATA, 'npm')); }
	} else {
		paths.add('/opt/homebrew/bin');
		paths.add('/usr/local/bin');
	}
	const found = {};
	for (const [id, agent] of Object.entries(agents)) {
		if (Object.hasOwn(known, id)) {
			continue;
		}
		for (const command of agent.commands) {
			const dirs = new Set(paths);
			if (command === 'codex') {
				if (env.CODEX_INSTALL_DIR) { dirs.add(env.CODEX_INSTALL_DIR); }
				if (windows && env.LOCALAPPDATA) {
					dirs.add(path.join(env.LOCALAPPDATA, 'Programs', 'OpenAI', 'Codex', 'bin'));
				}
			}
			for (const folder of dirs) {
				if (!path.isAbsolute(folder)) { continue; }
				const file = path.join(folder, command + (windows ? '.exe' : ''));
				const launch = isFile(file, fs.constants.X_OK) ? { file } : windows && npmLauncher(folder, command, node);
				if (launch) {
					found[id] = { ...launch, command, title: agent.title };
					break;
				}
			}
			if (found[id]) { break; }
		}
	}
	return found;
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
    const child=spawn(agent.file,agent.script ? [agent.script, ...args] : args,{cwd,shell:false,windowsHide:true,signal,timeout:300000});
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
  const args=agent.script ? [agent.script] : [];
  if(pow&&agent.command==='claude')args.push('--plugin-dir',pow);
  if (prompt) args.push(prompt);
  return args;
}
module.exports={agents,discover,instructions,ask,terminalArgs};
