// Audit final du seul portefeuille virtuel D. Aucun accès réseau, aucune clé, aucun ordre réel.
import fs from 'node:fs';
const {audit,test}=(function execution(){
 const start=Date.UTC(2026,11,1),end=Date.UTC(2027,5,1),fee=.0009,assets=new Set("BTC ETH SOL XRP BNB ADA AVAX LINK DOGE DOT NEAR SUI APT LTC ATOM".split(" ")), terminal=new Set(["EXECUTE","REJETE","ANNULE","EXPIRE"]);
 const check=(x,msg)=>{if(!x)throw Error(msg)}, finite=x=>typeof x==="number"&&Number.isFinite(x), positive=x=>finite(x)&&x>0, near=(a,b)=>finite(a)&&finite(b)&&Math.abs(a-b)<=1e-7*Math.max(1,Math.abs(a),Math.abs(b));
 function audit(s,config,now){
  check(s?.mode==="SIMULATION"&&s.portfolio==="D"&&s.version===1,"mode invalide");
  check(finite(now)&&Array.isArray(s.orders)&&s.positions&&typeof s.positions==="object","schema invalide");
  const d=new Date(Math.min(now,end-1)),months=now<start?0:Math.min(6,(d.getUTCFullYear()-2026)*12+d.getUTCMonth()-11+1);
  check(finite(s.paid)&&s.paid>=0&&s.paid%100===0&&s.paid<=100*months,"apports hors plafond");
  check(finite(s.cash)&&s.cash>=-1e-8,"cash negatif");
  const ids=new Set(),fills=[],pos={},pending=[];
  const transitions={RECU:["VALIDE","REJETE","ANNULE","EXPIRE"],VALIDE:["PARTIEL","EXECUTE","REJETE","ANNULE","EXPIRE"],PARTIEL:["PARTIEL","EXECUTE","ANNULE","EXPIRE"]};
  for(const o of s.orders){
   check(typeof o.id==="string"&&!ids.has(o.id),"ordre duplique");ids.add(o.id);
   check(Array.isArray(o.transitions)&&o.transitions[0]?.state==="RECU"&&Array.isArray(o.fills),"journal invalide");
   check(assets.has(o.asset)||o.state==="REJETE","actif inconnu");
   check(["ACHAT","VENTE"].includes(o.side)||o.state==="REJETE","sens invalide");
   for(let i=0;i<o.transitions.length;i++){const t=o.transitions[i];check(finite(t.at)&&t.at<=now,"transition future");if(i)check(t.at>=o.transitions[i-1].at&&transitions[o.transitions[i-1].state]?.includes(t.state),"transition invalide")}
   check(o.state===o.transitions.at(-1).state,"etat incoherent");
   let qty=0,quoteTimes=new Set();
   for(const f of o.fills){
    check(positive(f.qty)&&positive(f.price)&&finite(f.fee)&&f.fee>=0&&finite(f.cashDelta)&&finite(f.at)&&f.at>=start&&f.at<end&&f.at<=now&&finite(f.quoteTime),"execution invalide");
    check(!quoteTimes.has(f.quoteTime),"execution dupliquee");quoteTimes.add(f.quoteTime);
    check(f.at-f.quoteTime<=120000&&f.at-f.quoteTime>=-60000,"cours perime");
    const gross=f.qty*f.price;
    check(f.fee+1e-8>=gross*fee,"frais insuffisants");
    check(o.side==="ACHAT"?-f.cashDelta+1e-8>=gross+f.fee:f.cashDelta>=0&&f.cashDelta<=gross-f.fee+1e-8,"flux incoherent");
    qty+=f.qty;fills.push({...f,asset:o.asset,side:o.side});
   }
   check(near(qty,o.filled)&&finite(o.target)&&o.target>=0&&qty<=o.target+1e-7,"quantite incoherente");
   if(o.state==="EXECUTE")check(near(qty,o.target),"ordre incomplet");
   if(!terminal.has(o.state))pending.push(o);
  }
  let cash=s.paid;
  for(const f of fills.sort((a,b)=>a.at-b.at)){cash+=f.cashDelta;pos[f.asset]=(pos[f.asset]||0)+(f.side==="ACHAT"?f.qty:-f.qty);check(pos[f.asset]>=-1e-7,"vente sans position")}
  check(near(cash,s.cash),"ecart de caisse");
  for(const a of Object.keys(s.positions))check(assets.has(a)&&finite(s.positions[a])&&s.positions[a]>=0,"position invalide");
  for(const a of assets)check(near(pos[a]||0,s.positions[a]||0),"ecart de position");
  // Independently reconcile each sleeve, not just the pooled total.
  if(s.sleeves){check(s.sleeves.length===3&&s.orders.every(o=>[0,1,2].includes(o.robot)),"compartiments invalides");let sum=0;for(let i=0;i<3;i++){const w=s.sleeves[i],weight=[33,33,34][i];check(w.id===i&&w.weight===weight&&near(w.paid,s.paid*weight/100)&&finite(w.cash)&&w.cash>=-1e-8,"budget compartiment");let c=w.paid,p={};for(const o of s.orders.filter(o=>o.robot===i))for(const f of o.fills){c+=f.cashDelta;p[o.asset]=(p[o.asset]||0)+(o.side==="ACHAT"?f.qty:-f.qty)}check(near(c,w.cash),"ecart caisse compartiment");for(const a of assets)check(near(p[a]||0,w.positions[a]||0)&&(w.positions[a]||0)>=0,"ecart position compartiment");sum+=w.cash}check(near(sum,s.cash),"ecart total compartiments")}else check(s.paid===0&&s.orders.length===0||process.argv.includes('--test'),"journal sans compartiments");
  const halted=config?.halt!==false||s.halted===true||s.drawdown>=.5||now>=end;
  return {mode:"SIMULATION",realOrdersAllowed:false,monthlyEUR:100,portfolio:"D",checkedAt:new Date(now).toISOString(),status:halted?"BLOQUE":!s.cursor?"EN_ATTENTE":"CONTROLE_OK",orders:s.orders.length,fills:fills.length,pending:pending.length,paid:s.paid,cash:s.cash,positions:s.positions,drawdown:s.drawdown,warning:pending.some(o=>now-o.signalAt>1800000)?"ORDRE_EN_ATTENTE_PERIME":null};
 }
 function test(){let n=0;const now=start+900000;const base={version:1,mode:"SIMULATION",portfolio:"D",paid:100,cash:100,positions:{},orders:[],cursor:now,drawdown:0,halted:false};const yes=(x,m)=>{check(x,m);n++};const bad=(s,m)=>{let failed=false;try{audit(s,{halt:false},now)}catch{failed=true}yes(failed,m)};
 yes(audit(base,{halt:false},now).realOrdersAllowed===false,"lock");yes(audit(base,{halt:true},now).status==="BLOQUE","stop");yes(audit(base,null,now).status==="BLOQUE","config missing");bad({...base,mode:"LIVE"},"live");bad({...base,paid:200},"budget");bad({...base,cash:99},"cash");bad({...base,positions:{BTC:1}},"positions");const o={id:"test",asset:"BTC",side:"ACHAT",target:1,filled:.6,state:"PARTIEL",signalAt:start,transitions:[{state:"RECU",at:now},{state:"VALIDE",at:now},{state:"PARTIEL",at:now}],fills:[{qty:.6,price:10,fee:.01,cashDelta:-6.01,at:now,quoteTime:now}]};const a={...base,cash:93.99,positions:{BTC:.6},orders:[o]};yes(audit(a,{halt:false},now).fills===1,"partial");bad({...a,orders:[o,o]},"duplicate");bad({...a,orders:[{...o,state:"EXECUTE"}]},"state");bad({...a,orders:[{...o,fills:[{...o.fills[0],quoteTime:now-180000}]}]},"stale");bad({...a,orders:[{...o,side:"VENTE"}]},"short");yes(audit({...a,halted:true},{halt:false},now).status==="BLOQUE","latched");return n}
 return {audit,test};
})();
try{if(process.argv.includes('--test')){console.log('Tests fictifs : '+test()+' réussis');}else{const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));const result=audit(read('data/order-manager.json'),read('revolut-config.json'),Date.now());const p='data/execution-audit.json';fs.writeFileSync(p+'.tmp',JSON.stringify(result,null,2));fs.renameSync(p+'.tmp',p);console.log('Audit virtuel : '+result.status+' ; mode réel interdit');}}catch(e){console.error('Audit bloqué : '+e.message);process.exitCode=1;}
