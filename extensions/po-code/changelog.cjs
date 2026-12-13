'use strict';
const fs = require('node:fs');
const path = require('node:path');
const current = require('./package.json').version;
const headings = new Map([
	['Naujos funkcijos', 'feature'],
	['Patobulinimai', 'improvement'],
	['Klaidų pataisymai', 'fix'],
	['Saugumo pataisymai', 'security'],
	['Saugumas', 'security'],
	['Pastabos', 'note']
]);

function parseVersion(value) {
	if (typeof value !== 'string' || !/^(?:0|[1-9]\d{0,7})(?:\.(?:0|[1-9]\d{0,7})){2}$/.test(value)) {
		throw Error('Netinkamas versijos numeris.');
	}
	return value.split('.').map(Number);
}

function newer(candidate, installed) {
	const next = parseVersion(candidate);
	const from = parseVersion(installed);
	const i = next.findIndex((v,index) => v !== from[index]);
	return i !== -1 && next[i] > from[i];
}

// Deliberately support only named sections and plain-text bullets, including in signed updates.
function parseEntry(markdown, expected) {
	if(typeof markdown!=='string')throw Error('Trūksta versijos aprašo.');
	const [title,...lines]=markdown.trim().split(/\r?\n/);
	const match=/^## (\S+) – (\d{4}-\d{2}-\d{2})$/.exec(title);
	if(!match || (expected && match[1]!==expected))throw Error('Nesutampa aprašo versija.');
	const [,version,date]=match;
	parseVersion(version);
	if(!Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0,10)!==date){
		throw Error('Netinkama versijos data.');
	}
	const groups=[];
	for(const raw of lines){
		const line=raw.trim();
		if(!line)continue;
		if(line.startsWith('### ')){
			const label=line.slice(4);
			if(!headings.has(label))throw Error('Nežinoma pakeitimų grupė: '+label);
			groups.push({label,kind:headings.get(label),items:[]});
		}else if(groups.length && line.startsWith('- ') && line.slice(2).trim()){
			groups.at(-1).items.push(line.slice(2).trim());
		}else{
			throw Error('Versijos '+version+' pakeitimams reikia grupės ir sąrašo.');
		}
	}
	if(!groups.length || groups.some(group=>!group.items.length))throw Error('Trūksta pakeitimų aprašo.');
	return {version,date,groups};
}

function parseChangelog(text, expected=current) {
	const sections=text.replace(/\r\n/g,'\n').split(/(?=^## )/m)
		.filter(part=>part.startsWith('## ')&&!/^## Dar neišleista\s*$/m.test(part));
	const entries=sections.map((part,index)=>parseEntry(part,index===0?expected:undefined));
	if(!entries.length)throw Error('Nerasta versijų istorija.');
	for(let i=1;i<entries.length;i++){
		if(!newer(entries[i-1].version,entries[i].version))throw Error('Versijos turi didėti.');
	}
	return {entries,latest:sections[0].trim()};
}

function history(){
	return parseChangelog(fs.readFileSync(path.resolve(__dirname,'../../CHANGELOG.md'),'utf8')).entries;
}

module.exports={history,parseChangelog,parseEntry,newer,parseVersion};
