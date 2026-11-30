// Public market data only. No account credentials, no trading endpoint.
import fs from 'node:fs';
import {createHash} from 'node:crypto';
const assets='BTC ETH SOL XRP BNB ADA AVAX LINK DOGE DOT NEAR SUI APT LTC ATOM'.split(' ');
const fee=.0009, step=900000, start=Date.UTC(2026,11,1), end=Date.UTC(2027,5,1);
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const write=(p,x)=>{fs.writeFileSync(p+'.tmp',JSON.stringify(x,null,2));fs.renameSync(p+'.tmp',p)};
const num=x=>x===null||x===undefined||x===''?NaN:Number(x);
const pos=x=>Number.isFinite(x)&&x>0;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function get(url){const r=await fetch(url,{method:'GET',redirect:'error',signal:AbortSignal.timeout(20000)});if(!r.ok)throw Error('HTTP '+r.status);return r.json()}
function markets(pairs,tickers,binance,now){
 if(!pairs||Array.isArray(pairs)||!Array.isArray(tickers.data)||!Array.isArray(binance))throw Error('Schema marche invalide');
 const ts=num(tickers.metadata?.timestamp);
 return assets.map(asset=>{
 const symbol=asset+'/EUR',p=pairs[symbol],q=tickers.data.find(x=>x.symbol===symbol&&(!x.region||x.region==='EEA')),b=binance.find(x=>x.symbol===asset+'EUR');
 const bid=num(q?.bid),ask=num(q?.ask),bb=num(b?.bidPrice),ba=num(b?.askPrice);
 const baseStep=num(p?.base_step),quoteStep=num(p?.quote_step),minQty=num(p?.min_order_size),maxQty=num(p?.max_order_size),minEUR=num(p?.min_order_size_quote);
 const compatible=p?.status==='active'&&p.base===asset&&p.quote==='EUR'&&[baseStep,quoteStep,minQty,maxQty,minEUR].every(pos)&&maxQty>=minQty;
 const fresh=Number.isFinite(ts)&&now-ts>=-60000&&now-ts<=120000;
 const quoteOK=pos(bid)&&pos(ask)&&ask>=bid&&fresh;
 const bm=pos(bb)&&pos(ba)&&ba>=bb?(bb+ba)/2:null,mid=quoteOK?(bid+ask)/2:null;
 return {asset,symbol,status:!p?'absent':!compatible?'configuration_invalide_ou_inactive':!quoteOK?'cours_indisponible_ou_perime':'compatible',bid:quoteOK?bid:null,ask:quoteOK?ask:null,mid,binanceMid:bm,spreadPct:mid?(ask-bid)/mid*100:null,ecartPct:mid&&bm?(mid/bm-1)*100:null,baseStep,quoteStep,minQty,maxQty,minEUR,quoteTime:Number.isFinite(ts)?ts:null};
 });
}
const roundDown=(x,s)=>Math.floor(x/s+1e-10)*s;
const roundUp=(x,s)=>Math.ceil(x/s-1e-10)*s;
function simulate(j,m,w){
 if(!m||m.status!=='compatible')return {status:'rejet',reason:'Paire ou prix indisponible'};
 if(!['ACHAT','VENTE'].includes(j.side)||!pos(j.qty)||!pos(j.price))return {status:'rejet',reason:'Signal invalide'};
 const buy=j.side==='ACHAT',price=buy?m.ask:m.bid;
 const maxBuy=Math.min(w.cash,j.qty*j.price*(1+fee));
 // Reserve both quote rounding and commission rounding within the order budget.
 const cap=buy?Math.max(0,maxBuy-2*m.quoteStep)/(price*(1+fee)):w.pos[j.asset]||0;
 const qty=roundDown(Math.min(j.qty,m.maxQty,cap),m.baseStep);
 const gross=qty*price, commission=roundUp(gross*fee,m.quoteStep);
 const cashDelta=buy?-roundUp(gross,m.quoteStep)-commission:roundDown(gross,m.quoteStep)-commission;
 if(!pos(qty)||qty<m.minQty||gross<m.minEUR||qty>m.maxQty||!Number.isFinite(cashDelta)||cashDelta>0&&buy||!buy&&cashDelta<0||buy&&(-cashDelta>w.cash+1e-8||-cashDelta>maxBuy+1e-8))return {status:'rejet',reason:'Minimum, arrondi ou capital insuffisant'};
 w.cash+=cashDelta;w.pos[j.asset]=(w.pos[j.asset]||0)+(buy?qty:-qty);
 if(w.pos[j.asset]<1e-12)delete w.pos[j.asset];
 return {status:'simule',qty,price,commission,cashDelta,spreadPct:m.spreadPct};
}
const weights=[33,33,34];
const wallet=()=>({cash:0,paid:0,pos:{},peak:1,dd:0,halted:false,events:[]});
function migrate(state){const w=state.wallets[3];if(!w.sleeves){if(w.paid||w.cash||w.events.length||Object.keys(w.pos).length)throw Error('Migration D non vierge interdite');w.sleeves=weights.map((weight,id)=>({...wallet(),weight,id}))}return state}
function reconcile(w){if(!w.sleeves)return;const pos={};for(const [i,z] of w.sleeves.entries()){if(z.id!==i||z.weight!==weights[i]||z.cash< -1e-8||Math.abs(z.paid-w.paid*weights[i]/100)>1e-7)throw Error('Budget D incoherent');let cash=z.paid,p={};for(const e of w.events.filter(e=>e.robot===i&&e.status==='simule')){cash+=e.cashDelta;p[e.asset]=(p[e.asset]||0)+(e.side==='ACHAT'?e.qty:-e.qty)}if(Math.abs(cash-z.cash)>1e-6)throw Error('Caisse D incoherente');for(const a of assets){const q=z.pos[a]||0;if(q<0||Math.abs(q-(p[a]||0))>1e-8)throw Error('Position D incoherente');if(q)pos[a]=(pos[a]||0)+q}}if(Math.abs(w.sleeves.reduce((a,z)=>a+z.cash,0)-w.cash)>1e-6)throw Error('Total D incoherent');for(const a of assets)if(Math.abs((pos[a]||0)-(w.pos[a]||0))>1e-8)throw Error('Total position D incoherent')}
function sync(w,until){
 const d=new Date(until),months=Math.max(0,Math.min(6,(d.getUTCFullYear()-2026)*12+d.getUTCMonth()-11+1));
 if(months*100>w.paid){const dep=months*100-w.paid;w.cash+=dep;w.paid=months*100;if(w.sleeves)for(const z of w.sleeves){const a=dep*z.weight/100;z.cash+=a;z.paid+=a}}
}
function checkRisk(w,ms){let v=w.cash;for(const [a,q] of Object.entries(w.pos)){const m=ms.find(x=>x.asset===a);if(!m||m.status!=='compatible')return false;v+=q*m.bid}
 // Equity adjusted for deposits, conservative close valuation. Peak is on observed snapshots only.
 const nav=w.paid?v/w.paid:1; // contribution-normalised proxy, not TWR
 w.peak=Math.max(w.peak,nav);w.dd=Math.max(w.dd,1-nav/w.peak);if(w.dd>=.5)w.halted=true;w.value=v;return true}
function processReport(report,ms,state,now,halt){
 migrate(state);reconcile(state.wallets[3]);if(halt)for(const w of state.wallets)w.halted=true;
 if(!report.cursor||report.status==='not_started')return;
 if(!Array.isArray(report.results)||report.results.length!==4||!Number.isFinite(report.cursor)||report.cursor>now||report.cursor<start||report.cursor<state.cursor)throw Error('Rapport V7 invalide');
 for(let i=0;i<4;i++){const r=report.results[i],w=state.wallets[i];sync(w,Math.min(now,end-1));if(halt||r.stopped)w.halted=true;
 const priced=checkRisk(w,ms); const seen=new Set(w.events.map(x=>x.id));
 for(const [index,j] of r.journal.entries()){
 const id=createHash('sha256').update(JSON.stringify([i,index,j.t,j.robot,j.asset,j.side,j.qty,j.price,j.reason])).digest('hex');
 if(seen.has(id))continue;
 let result;
 if(!Number.isFinite(j.t)||j.t<start||j.t>=end||j.t>=report.cursor||now-j.t>2*step||j.t>now||now>=end)result={status:'ignore',reason:'Signal ancien ou hors protocole'};
 else if(w.halted||!priced)result={status:'bloque',reason:'Arret securite ou valorisation indisponible'};
 else if(i===3){if(![0,1,2].includes(j.robot))throw Error('Robot D invalide');const z=w.sleeves[j.robot];result=simulate(j,ms.find(m=>m.asset===j.asset),z);if(result.status==='simule'){w.cash+=result.cashDelta;w.pos[j.asset]=(w.pos[j.asset]||0)+(j.side==='ACHAT'?result.qty:-result.qty);if(Math.abs(w.pos[j.asset])<1e-12)delete w.pos[j.asset]}}
 else result=simulate(j,ms.find(m=>m.asset===j.asset),w);
 w.events.push({id,robot:j.robot,t:j.t,asset:j.asset,side:j.side,signalQty:j.qty,signalPrice:j.price,observed:now,...result});seen.add(id);
 if(!checkRisk(w,ms))w.halted=true;
 }
 }
 reconcile(state.wallets[3]);state.cursor=report.cursor;
}
function initial(){return migrate({version:1,cursor:0,wallets:Array.from({length:4},wallet)})}
function test(){let m={status:'compatible',ask:10,bid:9.9,baseStep:.01,quoteStep:.01,minQty:.01,maxQty:100,minEUR:1};let w=initial().wallets[0];w.cash=100;let x;
 w=initial().wallets[0];w.cash=100; x=simulate({asset:'BTC',side:'ACHAT',qty:5,price:10},m,w);if(x.status!=='simule'||w.cash<0||w.pos.BTC<=0)throw Error('test achat');if(simulate({asset:'ETH',side:'VENTE',qty:2,price:10},m,w).status!=='rejet')throw Error('test vente a decouvert');if(simulate({asset:'BTC',side:'ACHAT',qty:.001,price:10},m,w).status!=='rejet')throw Error('test minimum');
 const now=start+step, s=initial(), report={cursor:now,results:Array.from({length:4},()=>({journal:[{t:start,robot:0,asset:'BTC',side:'ACHAT',qty:1,price:10}],stopped:false}))},quotes=[{...m,asset:'BTC'}];processReport(report,quotes,s,now,false);const cash=s.wallets[0].cash;processReport(report,quotes,s,now,false);if(s.wallets[0].events.length!==1||cash!==s.wallets[0].cash||s.wallets[0].paid!==100)throw Error('test doublon');const t=initial();processReport(report,quotes,t,now,true);if(t.wallets[0].events[0].status!=='bloque')throw Error('test arret');const d=s.wallets[3];if(d.sleeves[1].cash!==33||d.sleeves[2].cash!==34||d.sleeves[0].cash>=33)throw Error('isolation D');const cross=initial();const rr={...report,results:report.results.map((r,i)=>i===3?{...r,journal:[{t:start,robot:0,asset:'BTC',side:'ACHAT',qty:5,price:10},{t:start,robot:1,asset:'BTC',side:'VENTE',qty:1,price:10}]}:r)};processReport(rr,quotes,cross,now,false);if(cross.wallets[3].events[1].status!=='rejet'||cross.wallets[3].sleeves[0].cash<0)throw Error('vente inter compartiment');console.log('Tests simulation OK, isolation D verifiee')}
async function main(){if(process.argv.includes('--test'))return test();const pairs=await get('https://revx.revolut.com/api/1.0/public/configuration/pairs?region=EEA');await sleep(1200);const [ticks,bin]=await Promise.all([get('https://revx.revolut.com/api/1.0/public/tickers?region=EEA'),get('https://data-api.binance.vision/api/v3/ticker/bookTicker')]);const now=Date.now(),ms=markets(pairs,ticks,bin,now),report=read('data/report.json'),config=read('revolut-config.json'),file='data/revolut-paper.json',state=fs.existsSync(file)?read(file):initial();if(state.version!==1||state.wallets.length!==4)throw Error('Etat invalide');processReport(report,ms,state,now,config.halt!==false);state.updated=new Date(now).toISOString();state.market=ms;state.mode='simulation';state.emergencyStop=config.halt!==false;write(file,state);console.log('Paires compatibles '+ms.filter(x=>x.status==='compatible').length+'/15; aucun ordre reel');}
main().catch(e=>{console.error('Module simulation: '+e.message);process.exitCode=1});
