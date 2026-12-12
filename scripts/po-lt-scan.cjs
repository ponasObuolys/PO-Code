'use strict';
// Collect only static localisation templates. User files, command output and agent responses are never scanned.
const path = require('node:path');
const fs = require('node:fs');
const ts = require('typescript');
const root = path.join(__dirname, '..');
function scan() {
	const sources = new Map();
	function add(message, file) {
		if (typeof message !== 'string' || !message.trim()) return;
		if (!sources.has(message)) sources.set(message, new Set());
		sources.get(message).add(file);
	}
	function walk(dir) {
		for (const entry of fs.readdirSync(path.join(root,dir), {withFileTypes:true})) {
			const name = entry.name;
			if (/^(?:node_modules|out|dist|test|tests|fixtures|testFixtures|copilot|vscode-api-tests|vscode-test-resolver|target|\.build|\.git)$/.test(name)) continue;
			const file = dir + '/' + name;
			if (entry.isDirectory()) { walk(file); continue; }
			if (name==='package.nls.json') {
				const dict = ts.parseConfigFileTextToJson(file,fs.readFileSync(path.join(root,file),'utf8')).config;
				for(const value of Object.values(dict)) add(typeof value==='string'?value:value?.message,file);
				continue;
			}
			if(!/\.[cm]?[tj]sx?$/.test(name)||name.endsWith('.d.ts')||name.endsWith('.min.js')) continue;
			const data=fs.readFileSync(path.join(root,file),'utf8');
			if(!/\blocalize2?\(|\bl10n\.t\(/.test(data)) continue;
			const tree=ts.createSourceFile(file,data,ts.ScriptTarget.Latest);
			function visit(node) {
				if(ts.isCallExpression(node)){
					const fn=node.expression;
					const key=ts.isPropertyAccessExpression(fn)?fn.name.text:fn.text;
					let msg;
					if(key==='localize'||key==='localize2')msg=node.arguments[1];
					if(key==='t'&&ts.isPropertyAccessExpression(fn)&&fn.expression.getText(tree).endsWith('l10n')){
						msg=node.arguments[0];
						if(msg&&ts.isObjectLiteralExpression(msg))msg=msg.properties.find(p=>p.name?.text==='message')?.initializer;
					}
					if(msg&&ts.isStringLiteralLike(msg))add(msg.text,file);
				}
				ts.forEachChild(node,visit);
			}
			visit(tree);
		}
	}
	walk('src'); walk('extensions');
	return sources;
}
if(require.main===module){
	const all=scan();
	console.log(JSON.stringify(Object.fromEntries(Array.from(all,([msg,files])=>[msg,[...files]]))));
}
module.exports={scan};
