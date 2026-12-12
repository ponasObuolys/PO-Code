// Finder and the Dock can reopen the development runtime without the launcher's arguments.
// Keep this entry inside the development bundle only. Installed builds have their own app.
import { app, dialog } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const { checkout, node } = require('./package.json');
const main = path.join(checkout, 'out/main.js');
if (!fs.existsSync(main)) {
	dialog.showErrorBox('PO-Code', 'Neradau sukompiliuotos kūrimo versijos. Atverk „PO-Code“ diegimo paketą arba iš naujo surink projektą.');
	app.exit(1);
} else {
	const { config } = require(path.join(checkout, 'scripts/po-code.cjs'));
	const args = process.argv.slice(1).filter(arg => !arg.startsWith('-psn_'));
	// VS Code strips the first positional argument in development mode.
	if (!args.some(arg => /^--user-data-dir(?:=|$)/.test(arg))) {
		if (args[0] === checkout || args[0] === '.') args.shift();
		args.unshift(...config(process.env.PO_CODE_DEV_PROFILE || undefined).args);
	} else if (!args.includes(checkout) && args[0] !== '.') {
		args.unshift(checkout);
	}
	process.argv.splice(1, process.argv.length - 1, ...args);
	process.env.VSCODE_DEV = '1';
	process.env.NODE_ENV = 'development';
	process.env.PO_CODE_NODE ||= node;
	process.env.PATH = [path.dirname(node), process.env.PATH].filter(Boolean).join(path.delimiter);
	process.chdir(checkout);
	await import(pathToFileURL(main).href);
}
