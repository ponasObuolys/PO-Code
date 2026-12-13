'use strict';
// Run only against a disposable local workspace. No active microphone, agent or push is needed.
const { _electron } = require('playwright');
const { config } = require('./po-code.cjs');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');

async function smoke() {
	const wav = fs.readFileSync(process.env.PO_TEST_WAV);
	const root = path.join(__dirname, '../.build');
	const profile = fs.mkdtempSync(path.join(root, 'po-smoke-'));
	const cwd = path.join(profile, 'Kopa');
	fs.mkdirSync(cwd);
	const git = (...args) => execFileSync('git', args, { cwd, stdio: 'pipe' });
	git('init', '-b', 'main');
	git('config', 'core.hooksPath', path.join(cwd, '.git/no-hooks'));
	git('config', 'commit.gpgsign', 'false');
	git('config', 'user.name', 'Vietinis bandymas');
	git('config', 'user.email', 'test@example.invalid');
	const file = path.join(cwd, 'Pradzia.tsx');
	fs.writeFileSync(file, 'export const kopa = true;\n');
	git('add', 'Pradzia.tsx');
	git('commit', '-m', 'Pridėti pirmąjį puslapį');
	fs.writeFileSync(file, 'export const kopa = false;\n');

	const direct=process.env.PO_TEST_DIRECT==='1';
	assert(!direct||(!process.env.PO_TEST_APP&&process.platform==='darwin'),'Tiesioginio paleidimo bandymas skirtas „Mac“ kūrimo programai.');
	const options=process.env.PO_TEST_APP ? {
		executablePath:process.env.PO_TEST_APP,
		cwd:profile,
		args:['--user-data-dir',path.join(profile,'profile'),'--extensions-dir',path.join(profile,'external'),'--use-inmemory-secretstorage','--skip-welcome','--skip-release-notes',cwd]
	} : config(path.join(profile, 'profile'), direct?[]:[cwd]);
	if(direct&&!process.env.PO_TEST_APP){
		// Start the binary with no app path or launcher environment, as from the Dock.
		options.args=[];
		options.env.PO_CODE_DEV_PROFILE=path.join(profile,'profile');
		// Isolate discovery to exercise the missing-plugin path even on a developer machine.
		options.env.CODEX_HOME=path.join(profile,'codex');
		options.env.CLAUDE_CONFIG_DIR=path.join(profile,'claude');
		for(const key of ['VSCODE_DEV','NODE_ENV','PO_CODE_NODE'])delete options.env[key];
		options.cwd=profile;
	}
	console.log('Bandymo aplankas – '+profile);
	const app = await _electron.launch({ ...options, timeout: 30000 });
	const watchdog=setTimeout(()=>app.process().kill('SIGKILL'),65000);
	try {
		const window = await app.firstWindow({ timeout: 20000 });
		console.log('Atvertas bandomasis langas.');
		window.setDefaultTimeout(7500);
		assert.equal(await app.evaluate(({ app }) => app.getName()), 'PO-Code');
		if(direct)assert.equal(await app.evaluate(({app})=>app.getPath('userData')),path.join(profile,'profile'));
		if(process.env.PO_TEST_APP)assert(await app.evaluate(({app})=>app.isPackaged));
		const picture = async name => {
			await window.waitForTimeout(600);
			await window.screenshot({ path: path.join(profile, name + '.png') });
		};
		const deadline = Date.now() + 20000;
		let panel;
		while (!panel && Date.now() < deadline) {
			await window.waitForTimeout(300);
			const trust = window.getByRole('button', { name: /Taip, pasitikiu autoriais/i });
			if (await trust.count()) await trust.first().click();
			for (const frame of window.frames()) {
				if (await frame.locator('#composer').count()) panel = frame;
			}
		}
		assert(panel, 'Nėra „PO-Code“ lango.');
		console.log('Rastas skydelis.');
		await window.waitForTimeout(1000);
		await picture('start');
		if (await panel.locator('#trust').isVisible()) {
			await panel.locator('#trust').click();
			await window.getByRole('button', { name: 'Pasitikėti', exact: true }).first().click();
			await window.waitForTimeout(900);
			await window.keyboard.press('Escape');
		}
		const click = action => panel.locator('[data-go="' + action + '"]').first().click();
		assert.equal(await panel.locator('button').count(),26);
		assert.equal(await panel.locator('#open').isVisible(),direct);
		const draft='Mano neišsiųsta užduotis';
		await panel.locator('#prompt').fill(draft);
		await click('new');
		await window.locator('.tab.active').filter({hasText:'Pokalbis 2'}).first().waitFor();
		let next;
		const end=Date.now()+10000;
		while(!next&&Date.now()<end){
			for(const frame of window.frames()){
				if(frame!==panel&&await frame.locator('#composer').count())next=frame;
			}
			if(!next)await window.waitForTimeout(100);
		}
		assert(next,'Neatsivėrė atskira pokalbio kortelė.');
		await next.locator('h1').filter({hasText:'Naujas pokalbis'}).waitFor();
		assert.equal(await next.locator('#prompt').inputValue(),'');
		await next.locator('#prompt').fill('Kitas juodraštis');
		await picture('new-chat');
		await window.locator('.tab').filter({hasText:'PO-Code'}).first().click();
		await panel.locator('#prompt').waitFor();
		assert.equal(await panel.locator('#prompt').inputValue(),draft);
		await panel.locator('#prompt').fill('');
		console.log('Patikrintos dvi atskiros pokalbių kortelės ir juodraštis.');
		for(const id of ['ask','build']){
			if(await panel.locator('#'+id).isVisible()){
				await panel.locator('#'+id).click();
				await panel.getByText('Įrašyk arba padiktuok užduotį.').waitFor();
			}
		}
		await click('terminal');
		await window.locator('.part.panel .terminal-wrapper').first().waitFor({state:'visible'});
		await picture('terminal');
		await click('terminal');
		await window.locator('.part.panel .terminal-wrapper').first().waitFor({state:'hidden'});
		if(direct){
			await click('pow');
			await panel.locator('#powDialog[open]').waitFor();
			await panel.getByRole('button',{name:'Įsigyti POW'}).waitFor();
			await panel.getByRole('button',{name:'Jau turiu POW'}).waitFor();
			await picture('pow');
			await panel.locator('#powClose').click();
			await panel.locator('#powDialog').waitFor({state:'hidden'});
			for(const action of ['login','commit','prepare']){
				await click(action);
				await panel.getByText('Pirma atverk vietinį projekto aplanką.').waitFor();
			}
			console.log('Paleidimas be projekto ir be programos kelio veikia.');
		}else{
			await click('commit');
			await panel.getByText(/Nėra paruoštų pakeitimų/).waitFor();
			await click('prepare');
			await panel.getByText(/Pirma prijunk šį projektą/).waitFor();
		}
		const content = await panel.locator('body').innerText();
		assert.match(content, /Įrašyti pakeitimus/);
		assert.match(content, /Siųsti į „GitHub“/);
		assert(content.includes(require('../product.json').poCodeVersion));
		await click('updates');
		await picture('updates');
		const picker=window.locator('.quick-input-widget').first();
		const pick=label=>picker.getByText(label,{exact:true}).first().click();
		assert.match(await picker.innerText(), /Ieškoti naujinimų/);
		await pick('Kas naujo?');
		await panel.locator('#notesDialog[open]').waitFor();
		await picture('kas-naujo');
		await panel.locator('#notesHistory').click();
		await panel.selectOption('#notesVersion','0.1.0');
		await panel.getByText('Ši versija neturėjo atskiros „Git“ žymos.').waitFor();
		await panel.locator('#notesDone').click();
		const appearance=async label=>{
			await click('updates');
			await pick('Išvaizda');
			if(label==='Tamsi')await picture('isvaizda');
			await pick(label);
		};
		const theme=async (type,color)=>{
			await panel.locator('body.vscode-'+type).waitFor();
			await window.waitForFunction(value=>getComputedStyle(document.querySelector('.monaco-workbench')).getPropertyValue('--vscode-editor-background').trim().toLowerCase()===value,color);
		};
		await appearance('Tamsi');
		await theme('dark','#111827');
		await window.mouse.move(1,1);
		await picture('tamsi');
		await click('updates');
		await pick('Versijų istorija');
		await panel.locator('#notesDialog[open]').waitFor();
		await picture('istorija');
		await panel.locator('#notesClose').click();
		const sidebar=window.locator('.part.sidebar').first();
		for(const action of ['files','changes']){
			await click(action);
			await sidebar.waitFor({state:'visible'});
			await picture(action);
			assert.match(await sidebar.innerText(),action==='files'?/failai/i:/pakeitimai|versijų valdymas/i);
			await click(action);
			await sidebar.waitFor({state:'hidden'});
		}
		await appearance('Šviesi');
		await theme('light','#ffffff');
		await picture('sviesi');
		await appearance('Pagal sistemą');
		const prefs=path.join(profile,'profile/User/settings.json');
		for(let i=0;i<60;i++){
			const settings=JSON.parse(fs.readFileSync(prefs,'utf8'));
			if(settings['window.autoDetectColorScheme']&&await app.evaluate(({nativeTheme})=>nativeTheme.themeSource==='system'))break;
			await window.waitForTimeout(100);
		}
		assert.equal(JSON.parse(fs.readFileSync(prefs,'utf8'))['window.autoDetectColorScheme'],true);
		assert.equal(await app.evaluate(({nativeTheme})=>nativeTheme.themeSource),'system');
		// The workbench resets themeSource to 'system' when saving the window.
		// Simulate the OS signal itself inside this disposable Electron process.
		for(const type of ['dark','light']){
			console.log('Tikrinamas sistemos temos pakeitimas',type);
			await app.evaluate(({nativeTheme},type)=>{
				Object.defineProperty(nativeTheme,'shouldUseDarkColors',{configurable:true,get:()=>type==='dark'});
				nativeTheme.emit('updated');
			},type);
			await theme(type,type==='dark'?'#111827':'#ffffff');
		}
		await app.evaluate(({nativeTheme})=>{
			delete nativeTheme.shouldUseDarkColors;
			nativeTheme.emit('updated');
		});
		console.log('Patikrinta versijų istorija ir visi trys išvaizdos režimai.');

		await window.evaluate(async base => {
			const bytes = Uint8Array.from(atob(base), x => x.charCodeAt(0));
			const ctx = new AudioContext({ sampleRate: 16000 });
			const wave = await ctx.decodeAudioData(bytes.buffer);
			window.testAudio = { ctx, requests: [] };
			Object.defineProperty(navigator.mediaDevices, 'getUserMedia', { value: async constraints => {
				window.testAudio.requests.push(constraints);
				if (window.testAudio.deny) throw new DOMException('Denied', 'NotAllowedError');
				const source = ctx.createBufferSource();
				source.buffer = wave;
				const out = ctx.createMediaStreamDestination();
				source.connect(out);
				await ctx.resume();
				source.start(ctx.currentTime + 0.21);
				window.testAudio.stream = out.stream;
				return out.stream;
			} });
		}, wav.toString('base64'));
		await window.bringToFront();
		await panel.locator('#mic').hover();
		await window.mouse.down();
		await panel.getByText('Klausau…', { exact: true }).waitFor();
		await window.waitForTimeout(3700);
		await window.mouse.up();
		await panel.waitForFunction(() => document.getElementById('prompt').value.length > 0 ||
			document.getElementById('alert').textContent.length > 0, null, { timeout: 15000 });
		console.log('Diktavimas',await panel.locator('#alert').textContent());
		assert.match(await panel.locator('#prompt').inputValue(), /parodyk pakeitimus atidaryk failus/i);
		assert(await window.evaluate(() => window.testAudio.requests.length === 1 &&
			window.testAudio.requests[0].video === false && window.testAudio.stream.getTracks().every(t => t.readyState === 'ended')));
		await picture('mic');
		await window.evaluate(() => { window.testAudio.deny = true; });
		await panel.locator('#mic').click({ delay: 320 });
		await panel.getByText(/leisk „PO-Code“ naudoti mikrofoną/).waitFor();
		console.log('Patikrintas „PO-Code“ langas. Bandymo failų aplankas – ' + profile);
	} catch(error) {
		const failed=app.windows()[0];
		if(failed)await failed.screenshot({path:path.join(profile,'klaida.png')}).catch(()=>{});
		console.error(error);
		throw error;
	} finally {
		const timeout=setTimeout(()=>app.process().kill('SIGKILL'),6000);
		try { await app.close(); } finally { clearTimeout(timeout);clearTimeout(watchdog); }
	}
}

smoke().catch(error => { console.error(error); process.exitCode = 1; });
