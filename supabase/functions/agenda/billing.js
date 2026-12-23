import {sql,check} from './worker.js'
export {billing,receive}

const links=['bj2quum_1520776','pyaovxb','j49f643']
export const checkoutReady=env=>env.CAKTO_LIVE==='true'&&env.CAKTO_TRIAL_VERIFIED==='true'&&env.CAKTO_SECRET?.length>=20
export const checkoutUrl=(plan,callback)=>'https://pay.cakto.com.br/'+links[plan]+'?callback='+callback
const recurring=new Set(['credit_card','threeDs','pix_auto'])
const prices=[2990,4990,7990]
async function billing(env,slug,plan){
 let row=await sql(env,'SELECT * FROM billing WHERE shop=?',slug).first()
 if(!row){
 await sql(env,'INSERT INTO billing(shop,callback,plan) VALUES(?,?,?) ON CONFLICT(shop) DO NOTHING',slug,crypto.randomUUID(),plan).run()
 row=await sql(env,'SELECT * FROM billing WHERE shop=?',slug).first()
 }
 return {linked:!!row.subscription,state:row.state,validUntil:row.valid_until,active:row.valid_until>Date.now()&&['active','cancelled','trial'].includes(row.state),url:checkoutReady(env)&&row.state==='pending'&&!row.subscription?checkoutUrl(row.plan,row.callback):null}
}
const day=86400000
function periodEnd(subscription,paid){
 const next=Date.parse(subscription.next_payment_date??subscription.nextPaymentDate)
 if(next>=paid+27*day&&next<=paid+32*day)return next
 // Configured monthly offer uses a 30-day recurrence when no date is sent.
 return paid+30*day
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
 check(payload&&typeof payload==='object'&&!Array.isArray(payload),'Evento inválido.',400)
 const {event,data:d}=payload
 const ok=()=>Response.json({ok:true})
 if(!d||Array.isArray(d)||d.product?.id!=='5d5f72fc-098a-4061-8762-2a6baa21e16e'||(d.pix&&d.card&&d.boleto))return ok()
 const db=(q,...a)=>sql(env,q,...a)
 const sub=d.subscription?.id,order=d.id
 if(!sub)return ok()
 const method=d.paymentMethod??d.subscription.paymentMethod
 const authorized=recurring.has(method)&&(!d.subscription.paymentMethod||d.subscription.paymentMethod===method)
 if(!order&&!['subscription_canceled','subscription_paused','subscription_resumed','subscription_late','subscription_renewal_refused'].includes(event))return ok()
 let row=await db('SELECT * FROM billing WHERE subscription=? OR (subscription IS NULL AND callback=?) ORDER BY (subscription IS NULL) ASC LIMIT 1',String(sub),d.callback||'').first()
 if(!row&&d.callback&&event==='subscription_created'&&d.subscription.status==='trial'){
 row=await db("SELECT slug AS shop,callback,plan,'pending' AS state,expires FROM intents WHERE callback=? AND expires>?",d.callback,Date.now()).first()
 }
 check(row,'Compra sem vínculo.',422)
 if(event==='subscription_created'&&d.subscription.status==='trial'){
 if(row.subscription===String(sub))return ok() // retries never restart the clock
 const a=d.subscription
 const start=Date.parse(a.created_at??a.createdAt??d.createdAt)
 const end=Date.parse(a.next_payment_date??a.nextPaymentDate)
 check(checkoutReady(env),'Teste indisponível.',503)
 check(row.state==='pending'&&row.callback===d.callback&&d.currency==='BRL'&&
 authorized&&!['refused','canceled','cancelled','failed','pending','waiting_payment','paid'].includes(d.status)&&!d.paidAt&&
 (!a.recurrence_period||Number(a.recurrence_period)===30)&&Number(a.trial_days??a.trialDays)===7&&
 d.offer?.id===links[row.plan].split('_')[0]&&Math.round(Number(d.offer.price)*100)===prices[row.plan]&&
 start<=Date.now()+60000&&end>Date.now()&&Math.abs(end-start-7*day)<=60000,
 'Confira a oferta, a autorização de pagamento e as datas do teste.',422)
 if(row.expires){
 const created=await db("UPDATE intents SET subscription=?,valid_until=?,last_order=? WHERE callback=? AND expires>? AND subscription IS NULL RETURNING slug",String(sub),Math.min(end,start+7*day),order,row.callback,Date.now()).first()
 check(created,'Autorização expirada ou já processada.',409)
 return ok()
 }
 const saved=await db("UPDATE billing SET subscription=?,state='trial',valid_until=?,last_order=? WHERE shop=? AND state='pending' AND subscription IS NULL RETURNING shop",String(sub),Math.min(end,start+7*day),order,row.shop).first()
 check(saved,'Assinatura já vinculada.',409)
 }else if(['subscription_late','subscription_renewal_refused'].includes(event)){
 // Preserve an already earned period. Access always ends at valid_until even without this event.
 await db("UPDATE billing SET state='overdue' WHERE shop=? AND subscription=? AND valid_until<=? AND state IN ('trial','active')",row.shop,String(sub),Date.now()).run()
 }else if(event==='subscription_resumed'){
 if(row.state==='paused'&&row.valid_until>Date.now())await db("UPDATE billing SET state=? WHERE shop=? AND subscription=? AND state='paused'",row.paid_at?'active':'trial',row.shop,String(sub)).run()
 }else if(['refund','chargeback'].includes(event)){
 await db("INSERT INTO payments VALUES(?,?,'revoked') ON CONFLICT(order_id) DO UPDATE SET state='revoked'",order,row.shop).run()
 await db("UPDATE billing SET state='revoked', valid_until=0 WHERE shop=? AND last_order=?",row.shop,order).run()
 }else if(['subscription_canceled','subscription_paused'].includes(event)){
 await db("UPDATE billing SET state=? WHERE shop=? AND subscription=? AND state!='revoked'",event==='subscription_paused'?'paused':'cancelled',row.shop,String(sub)).run()
 }else if(['purchase_approved','subscription_created','subscription_renewed','subscription_late_recovered'].includes(event)&&d.status==='paid'){
 const paid=Date.parse(d.paidAt)
 check(row.subscription===String(sub)&&authorized&&d.offer?.id===links[row.plan].split('_')[0],'Assinatura, meio de pagamento ou oferta inválida.',422)
 check(row.paid_at>0||paid>=row.valid_until,'Primeira cobrança antes do fim do teste.',422)
 check(d.currency==='BRL'&&Math.round(d.amount*100)===prices[row.plan]&&Math.round(d.baseAmount*100)===prices[row.plan]&&Number.isFinite(paid)&&paid<=Date.now()+300000,'Dados inconsistentes.',422)
 await db("INSERT INTO payments VALUES(?,?,'paid') ON CONFLICT(order_id) DO NOTHING",order,row.shop).run()
 await db(`UPDATE billing SET subscription=?,state='active',valid_until=?,paid_at=?,last_order=?
 WHERE shop=? AND paid_at<? AND (last_order IS NULL OR last_order<>? OR paid_at=0) AND (subscription IS NULL OR subscription=?)
 AND EXISTS(SELECT 1 FROM payments WHERE order_id=? AND shop=? AND state='paid')`,String(sub),periodEnd(d.subscription,paid),paid,order,row.shop,paid,order,String(sub),order,row.shop).run()
 }
 return ok()
}


