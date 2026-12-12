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

	const options=process.env.PO_TEST_APP ? {
		executablePath:process.env.PO_TEST_APP,
		cwd:profile,
		args:['--user-data-dir',path.join(profile,'profile'),'--extensions-dir',path.join(profile,'external'),'--use-inmemory-secretstorage','--skip-welcome','--skip-release-notes',cwd]
	} : config(path.join(profile, 'profile'), [cwd]);
	console.log('Bandymo aplankas – '+profile);
	const app = await _electron.launch({ ...options, timeout: 30000 });
	const watchdog=setTimeout(()=>app.process().kill('SIGKILL'),65000);
	try {
		const window = await app.firstWindow({ timeout: 20000 });
		console.log('Atvertas bandomasis langas.');
		window.setDefaultTimeout(7500);
		assert.equal(await app.evaluate(({ app }) => app.getName()), 'PO-Code');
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
		const content = await panel.locator('body').innerText();
		assert.match(content, /Įrašyti pakeitimus/);
		assert.match(content, /Siųsti į „GitHub“/);
		assert(content.includes(require('../product.json').poCodeVersion));
		await click('updates');
		await picture('updates');
		assert.match(await window.locator('.quick-input-widget').first().innerText(), /Ieškoti naujinimų/);
		await window.keyboard.press('Escape');
		await click('files');
		await picture('files');
		await click('changes');
		await picture('changes');
		assert.match(await window.locator('body').innerText(), /pakeitimai/i);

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
		console.error(error);
		throw error;
	} finally {
		const timeout=setTimeout(()=>app.process().kill('SIGKILL'),6000);
		try { await app.close(); } finally { clearTimeout(timeout);clearTimeout(watchdog); }
	}
}

smoke().catch(error => { console.error(error); process.exitCode = 1; });
