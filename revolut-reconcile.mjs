// Read only. No account data written to disk, stdout, artifacts or public reports.
import {createPrivateKey,sign} from 'node:crypto';
const check=(x)=>{if(!x)throw Error('CHECK_FAILED')};
const decimal=x=>typeof x==='string'&&/^\d+(\.\d+)?$/.test(x)&&Number.isFinite(Number(x));
function inspect(b,orders){
 check(Array.isArray(b)&&Array.isArray(orders));
 const seen=new Set();
 for(const x of b){check(typeof x.currency==='string'&&!seen.has(x.currency));seen.add(x.currency);
 check([x.available,x.reserved,x.total].every(decimal));check(x.staked===undefined||decimal(x.staked));
 const a=Number(x.available),r=Number(x.reserved),t=Number(x.total),s=Number(x.staked??0);
 check(Math.abs(a+r+s-t)<=Math.max(1e-8,t*1e-10)||Math.abs(a+r-t)<=Math.max(1e-8,t*1e-10));}
 const ids=new Set();
 for(const o of orders){check(typeof o.id==='string'&&!ids.has(o.id));ids.add(o.id);check(typeof o.symbol==='string'&&['buy','sell'].includes(o.side));check([o.quantity,o.filled_quantity,o.leaves_quantity].every(decimal));const q=Number(o.quantity),f=Number(o.filled_quantity),l=Number(o.leaves_quantity);check(Math.abs(q-f-l)<=Math.max(1e-8,q*1e-10));}
 // No real orders are expected from this robot. Existing external orders cannot be attributed to it.
 // Keep the live gate closed unconditionally; simulation is deliberately independent of real holdings.
 return {consistent:true,externalOrders:orders.length>0};
}
function test(){let b=[{currency:'EUR',available:'10',reserved:'0',total:'10'}];check(inspect(b,[]).consistent);let failed=false;try{inspect([{...b[0],total:'9'}],[])}catch{failed=true}check(failed);check(inspect(b,[{id:'fixture',symbol:'BTC/EUR',side:'buy',quantity:'1',filled_quantity:'0.3',leaves_quantity:'0.7'}]).externalOrders);console.log('Tests fictifs réussis. Mode réel verrouillé.')}
async function main(){
 if(process.argv.includes('--test'))return test();
 const api=process.env.REVOLUT_API_KEY?.trim(),pem=process.env.REVOLUT_PRIVATE_KEY;check(api&&pem);const key=createPrivateKey(pem);check(key.asymmetricKeyType==='ed25519');
 async function get(path,query=''){check(['/api/1.0/balances','/api/1.0/orders/active'].includes(path));const t=String(Date.now()),sig=sign(null,Buffer.from(t+'GET'+path+query),key).toString('base64');const r=await fetch('https://revx.revolut.com'+path+(query?'?'+query:''),{method:'GET',redirect:'error',headers:{'X-Revx-API-Key':api,'X-Revx-Timestamp':t,'X-Revx-Signature':sig},signal:AbortSignal.timeout(20000)});check(r.ok);return r.json()}
 const b=await get('/api/1.0/balances');let orders=[],cursor='',seen=new Set();for(let i=0;i<100;i++){const query=new URLSearchParams({limit:'100',...(cursor?{cursor}:{})}).toString();const page=await get('/api/1.0/orders/active',query);check(Array.isArray(page.data)&&page.metadata&&typeof page.metadata==='object');orders.push(...page.data);cursor=page.metadata.next_cursor;if(!cursor){const result=inspect(b,orders);check(!result.externalOrders);console.log('Contrôle lecture seule terminé. Aucun détail du compte publié. Mode réel verrouillé.');return}check(typeof cursor==='string'&&!seen.has(cursor));seen.add(cursor)}throw Error('CHECK_FAILED')
}
main().catch(()=>{console.error('Contrôle non validé. Aucun détail publié. Mode réel verrouillé.');process.exitCode=1});
