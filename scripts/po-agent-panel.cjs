/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { _electron } = require('playwright');

// Test the installed application without any accounts, API calls or user projects.
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'PO Code panel '));
const bin = path.join(root, 'npm');
const project = path.join(root, 'Project');
const profile = path.join(root, 'Profile');
const text = 'Ką reiškia "A & B" ir %PATH%?\nAntra eilutė.';

function fixture(command, name) {
	const dir = path.join(bin, 'node_modules', name);
	fs.mkdirSync(dir, { recursive: true });
	fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name, bin: { [command]: 'test.cjs' } }));
	const entry = path.join(dir, 'test.cjs');
	fs.writeFileSync(entry, `#!/usr/bin/env node
const fs = require('node:fs');
const args = process.argv.slice(2);
if (args[0] === 'exec') {
	let input = '';
	process.stdin.setEncoding('utf8').on('data', chunk => input += chunk).on('end', () => {
		console.log(JSON.stringify({ type: 'item.completed', item: { type: 'agent_message', text: input.endsWith(${JSON.stringify(text)}) ? 'Gauta' : 'Klaida' } }));
	});
} else {
	fs.writeFileSync(require('node:path').join(__dirname, 'terminal.json'), JSON.stringify(args));
}
`, { mode: 0o755 });
	if (process.platform === 'win32') {
		// The package entry point must be used directly, with no batch interpreter.
		fs.writeFileSync(path.join(bin, command + '.cmd'), '@exit /b 17\r\n');
	} else {
		fs.symlinkSync(entry, path.join(bin, command));
	}
	return path.join(dir, 'terminal.json');
}

async function check() {
	const codex = fixture('codex', '@openai/codex');
	const gemini = fixture('gemini', '@google/gemini-cli');
	fs.mkdirSync(project);
	fs.mkdirSync(path.join(profile, 'User'), { recursive: true });
	fs.writeFileSync(path.join(profile, 'User/settings.json'), JSON.stringify({ 'poCode.automaticUpdates': false }));
	const env = { ...process.env, CODEX_HOME: root, CLAUDE_CONFIG_DIR: root };
	const key = Object.keys(env).find(name => name.toUpperCase() === 'PATH') || 'PATH';
	env[key] = [bin, path.dirname(process.execPath), env[key]].join(path.delimiter);
	assert.ok(process.env.PO_TEST_APP && path.isAbsolute(process.env.PO_TEST_APP));
	const app = await _electron.launch({
		executablePath: process.env.PO_TEST_APP, cwd: root, env,
		args: ['--user-data-dir', profile, '--extensions-dir', path.join(root, 'External'), '--force-disable-user-env',
			'--skip-welcome', '--skip-release-notes', '--use-inmemory-secretstorage', '--disable-telemetry', project],
		timeout: 60000
	});
	try {
		const window = await app.firstWindow({ timeout: 30000 });
		window.setDefaultTimeout(15000);
		const until = Date.now() + 45000;
		let panel;
		while (!panel && Date.now() < until) {
			await window.waitForTimeout(250);
			const trust = window.getByRole('button', { name: /Taip, pasitikiu autoriais|Yes, I trust the authors/i });
			if (await trust.count()) { await trust.first().click(); }
			for (const frame of window.frames()) {
				if (await frame.locator('#agent').count()) {
					panel = frame;
					break;
				}
			}
		}
		assert.ok(panel, 'Workspace not ready');
		await panel.locator('#open[hidden]').waitFor({ state: 'attached' });
		const trust = window.getByRole('button', { name: /Taip, pasitikiu autoriais|Yes, I trust the authors/i });
		if (await trust.count()) { await trust.first().click(); }
		if (await panel.locator('#trust').isVisible()) {
			await panel.click('#trust');
			await window.getByRole('button', { name: /^(Pasitikėti|Trust)$/ }).first().click();
			await window.keyboard.press('Escape');
		}
		await panel.locator('#trust[hidden]').waitFor({ state: 'attached' });
		console.log('Agent options:', await panel.locator('#agent option').allTextContents());
		await panel.selectOption('#agent', 'gemini');
		await panel.locator('#ask[hidden]').waitFor({ state: 'attached' });
		await panel.selectOption('#agent', 'codex');
		await panel.locator('#ask').waitFor();
		await panel.fill('#prompt', text);
		await panel.click('#ask');
		await panel.getByText('Gauta', { exact: true }).waitFor();
		console.log('Codex selected. Read-only discussion via stdin passed.');
		await panel.fill('#prompt', text);
		await panel.click('#build');
		const readArgs = async file => {
			const deadline = Date.now() + 20000;
			while (!fs.existsSync(file) && Date.now() < deadline) { await window.waitForTimeout(100); }
			return JSON.parse(fs.readFileSync(file, 'utf8'));
		};
		const args = await readArgs(codex);
		assert.equal(args.length, 1);
		assert.ok(args[0].includes(text), JSON.stringify(args));
		console.log('Codex terminal received one intact multiline argument.');
		await window.locator('.tab').filter({ hasText: 'PO-Code' }).first().click();
		await panel.locator('#agent').waitFor();
		await panel.selectOption('#agent', 'gemini');
		await panel.locator('#ask[hidden]').waitFor({ state: 'attached' });
		await panel.click('[data-go="login"]');
		assert.deepEqual(await readArgs(gemini), []);
		console.log('Gemini selected. Terminal launch passed.');
	} finally {
		const timer = setTimeout(() => app.process().kill('SIGKILL'), 10000);
		try { await app.close(); } finally { clearTimeout(timer); }
	}
}

check().finally(() => fs.rmSync(root, { recursive: true, force: true, maxRetries: 4 }))
	.catch(error => { console.error(error); process.exitCode = 1; });
