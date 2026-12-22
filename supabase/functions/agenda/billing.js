import {sql,check} from './worker.js'
export {billing,receive}

const links=['bj2quum_1520776','pyaovxb','j49f643']
const prices=[2990,4990,7990]
async function billing(env,slug,plan){
 let row=await sql(env,'SELECT * FROM billing WHERE shop=?',slug).first()
 if(!row){
 await sql(env,'INSERT INTO billing(shop,callback,plan) VALUES(?,?,?) ON CONFLICT(shop) DO NOTHING',slug,crypto.randomUUID(),plan).run()
 row=await sql(env,'SELECT * FROM billing WHERE shop=?',slug).first()
 }
 return {state:row.state,validUntil:row.valid_until,active:row.valid_until>Date.now()&&['active','cancelled','trial'].includes(row.state),url:env.CAKTO_LIVE==='true'&&env.CAKTO_SECRET?.length>=20&&['pending','trial'].includes(row.state)?'https://pay.cakto.com.br/'+links[row.plan]+'?callback='+row.callback:null}
}
const enc=s=>new TextEncoder().encode(s)
async function receive(req,env){
 check(req.method==='POST'&&env.CAKTO_SECRET?.length>=20,'Indisponível.',503)
 const ts=req.headers.get('X-Cakto-Timestamp'),sig=req.headers.get('X-Cakto-Signature')||''
 check(Number(req.headers.get('Content-Length'))<=262144,'Evento muito grande.',413)
 const raw=await req.text()
 check(raw.length<=262144,'Evento muito grande.',413)
 let payload
 try{payload=JSON.parse(raw)}catch{check(false,'Evento inválido.',400)}
 if(ts!==null||req.headers.has('X-Cakto-Signature')){
 check(/^\d+$/.test(ts)&&/^v1=[a-f0-9]{64}$/.test(sig),'Formato dos cabeçalhos inválido.',403)
 check(Math.abs(+ts*1000-Date.now())<300000,'Data fora da janela de validação.',403)
 const key=await crypto.subtle.importKey('raw',enc(env.CAKTO_SECRET),{name:'HMAC',hash:'SHA-256'},false,['verify'])
 check(await crypto.subtle.verify('HMAC',key,Uint8Array.from(sig.slice(3).match(/../g),n=>parseInt(n,16)),enc(ts+'.'+raw)),'Assinatura divergente.',403)
 }else{
 // Legacy/test delivery: authenticate the shared body secret only when both headers are absent.
 check(new URL(req.url).protocol==='https:'&&typeof payload?.secret==='string','Credencial ausente.',403)
 const [actual,expected]=await Promise.all([payload.secret,env.CAKTO_SECRET].map(async value=>new Uint8Array(await crypto.subtle.digest('SHA-256',enc(value)))))
 let mismatch=0
 for(let i=0;i<32;i++)mismatch|=actual[i]^expected[i]
 check(!mismatch,'Credencial inválida.',403)
 }
 const {event,data:d}=payload
 const ok=()=>Response.json({ok:true})
 if(!d||Array.isArray(d)||d.product?.id!=='5d5f72fc-098a-4061-8762-2a6baa21e16e'||(d.pix&&d.card&&d.boleto))return ok()
 const db=(q,...a)=>sql(env,q,...a)
 const sub=d.subscription?.id,order=d.id
 if(!sub||!order)return ok()
 const row=await db('SELECT * FROM billing WHERE subscription=? OR (subscription IS NULL AND callback=?) ORDER BY subscription DESC LIMIT 1',String(sub),d.callback||'').first()
 check(row,'Compra sem vínculo.',422)
 if(['refund','chargeback'].includes(event)){
 await db("INSERT INTO payments VALUES(?,?,'revoked') ON CONFLICT(order_id) DO UPDATE SET state='revoked'",order,row.shop).run()
 await db("UPDATE billing SET state='revoked', valid_until=0 WHERE shop=? AND last_order=?",row.shop,order).run()
 }else if(['subscription_canceled','subscription_paused'].includes(event)){
 await db("UPDATE billing SET state=? WHERE shop=? AND subscription=? AND state!='revoked'",event==='subscription_paused'?'paused':'cancelled',row.shop,String(sub)).run()
 }else if(['purchase_approved','subscription_created','subscription_renewed'].includes(event)&&d.status==='paid'){
 const paid=Date.parse(d.paidAt)
 check(d.currency==='BRL'&&Math.round(d.amount*100)===prices[row.plan]&&Math.round(d.baseAmount*100)===prices[row.plan]&&Number.isFinite(paid)&&paid<=Date.now()+300000,'Dados inconsistentes.',422)
 await db("INSERT INTO payments VALUES(?,?,'paid') ON CONFLICT(order_id) DO NOTHING",order,row.shop).run()
 await db(`UPDATE billing SET subscription=?,state='active',valid_until=?,paid_at=?,last_order=?
 WHERE shop=? AND paid_at<? AND (subscription IS NULL OR subscription=?)
 AND EXISTS(SELECT 1 FROM payments WHERE order_id=? AND shop=? AND state='paid')`,String(sub),paid+30*86400000,paid,order,row.shop,paid,String(sub),order,row.shop).run()
 }
 return ok()
}


