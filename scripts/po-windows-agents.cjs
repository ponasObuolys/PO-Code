/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/
'use strict';

// Use the official npm launchers in an isolated directory. Do not send prompts or sign in.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const agents = require('../extensions/po-code/agents.cjs');

assert.equal(process.platform, 'win32');
const prefix = path.resolve(process.argv[2]);
const home = path.dirname(prefix);
const runtime = path.dirname(process.execPath);
const env = { Path: '"' + prefix + '";' + runtime };
const installed = agents.discover({ home, env });
const fallback = agents.discover({ home, env: { APPDATA: home, PATH: runtime } });
assert.deepEqual(fallback, installed);
for (const command of ['codex', 'gemini']) {
	assert.ok(fs.statSync(path.join(prefix, command + '.cmd')).isFile());
	assert.ok(!fs.existsSync(path.join(prefix, command + '.exe')));
	const agent = installed[command];
	assert.equal(agent?.command, command);
	assert.equal(path.resolve(agent.file).toLowerCase(), process.execPath.toLowerCase());
	const args = agents.terminalArgs(agent, '', '');
	assert.deepEqual(args, [agent.script]);
	assert.ok(path.isAbsolute(agent.script) && agent.script.startsWith(prefix + path.sep));
	const version = execFileSync(agent.file, [...args, '--version'], {
		cwd: home, encoding: 'utf8', windowsHide: true, shell: false, timeout: 60000
	}).trim();
	assert.match(version, /\d+\.\d+\.\d+/);
	console.log(process.platform, command + '.cmd', 'PATH + APPDATA', version);
}
