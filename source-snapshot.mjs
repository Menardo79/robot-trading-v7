// Publish an atomic pair of public simulation inputs; no personal data.
import fs from 'node:fs';
import {createHash} from 'node:crypto';
const hash=x=>createHash('sha256').update(x).digest('hex');
const read=p=>fs.readFileSync(p,'utf8');
const report=read('data/report.json'),market=read('data/revolut-paper.json');
const r=JSON.parse(report),m=JSON.parse(market);
if(m.mode!=='simulation'||(r.cursor??0)!==m.cursor)throw Error('Sources non synchronisées');
const snapshot={version:1,mode:'SIMULATION',createdAt:new Date().toISOString(),cursor:r.cursor??0,reportSHA256:hash(report),marketSHA256:hash(market),report: r,market:{mode:m.mode,cursor:m.cursor,market:m.market}};
fs.writeFileSync('data/source-snapshot.json.tmp',JSON.stringify(snapshot));
fs.renameSync('data/source-snapshot.json.tmp','data/source-snapshot.json');
