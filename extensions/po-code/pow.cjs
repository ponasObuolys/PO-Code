'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const purchaseUrl = 'https://ponasobuolys.lt/irankiai/ponas-obuolys-workflow';
const required = ['commands/po-create-prd.md', 'commands/po-process-tasks.md', 'skills/po-create-prd/SKILL.md'];

function validPow(root) {
	if (typeof root !== 'string' || !path.isAbsolute(root)) return false;
	try {
		const manifest = path.join(root, '.claude-plugin', 'plugin.json');
		const info = fs.statSync(manifest);
		if (!info.isFile() || info.size > 65536) return false;
		return JSON.parse(fs.readFileSync(manifest, 'utf8')).name === 'ponas-obuolys'
			&& required.every(file => fs.statSync(path.join(root, file)).isFile());
	} catch {
		return false;
	}
}

// Only inspect known user plugin directories. Never load a plugin from the open project.
function installedIn(base) {
	if (!path.isAbsolute(base)) return '';
	const directory = path.join(base, 'plugins', 'cache', 'ponas-obuolys-workflow', 'ponas-obuolys');
	try {
		const versions = fs.readdirSync(directory, { withFileTypes: true })
			.filter(entry => entry.isDirectory() && /^\d+\.\d+\.\d+$/.test(entry.name))
			.map(entry => entry.name)
			.sort((a, b) => b.localeCompare(a, 'en', { numeric: true }));
		for (const version of versions) {
			const root = path.join(directory, version);
			if (validPow(root)) return root;
		}
	} catch {
		// A missing or unreadable cache does not prevent using the other agent.
	}
	return '';
}

function findPow({ saved, configured, agent, home = os.homedir(), env = process.env }) {
	if (validPow(saved)) return saved;
	if (validPow(configured)) return configured;
	const claude = env.CLAUDE_CONFIG_DIR || path.join(home, '.claude');
	const codex = env.CODEX_HOME || path.join(home, '.codex');
	const [first, second] = agent === 'codex' ? [codex, claude] : [claude, codex];
	return installedIn(first) || installedIn(second);
}

module.exports = { findPow, validPow, purchaseUrl };
