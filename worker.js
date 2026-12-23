import {billing,receive,checkoutReady,checkoutUrl} from './billing.js'
import {connect,webhook,verifyConnection} from './whatsapp.js'
const encode=s=>new TextEncoder().encode(s)
export const hash=async s=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',encode(s)))].map(n=>n.toString(16).padStart(2,'0')).join('')
const nonce=()=>crypto.randomUUID().replaceAll('-','')+crypto.randomUUID().replaceAll('-','')
export const sql=(env,q,...args)=>env.DB.prepare(q).bind(...args)
export const check=(test,message,status=400)=>{if(!test)throw new Response(message,{status})}
const json=(data,headers={})=>Response.json(data,{headers:{'Cache-Control':'no-store',...headers}})
const local=(time=Date.now())=>new Date(time-10800000).toISOString()
const date=(offset=0)=>local(Date.now()+offset*86400000).slice(0,10)
const stamp=(day,start)=>Date.parse(day+'T00:00:00-03:00')+start*60000
function dayOK(day){
 return typeof day==='string'&&/^\d{4}-\d\d-\d\d$/.test(day)&&Number.isFinite(stamp(day,0))&&local(stamp(day,0)).startsWith(day)
}
const str=(v,max=60,min=2)=>{
 check(typeof v==='string'&&v.trim().length>=min&&v.trim().length<=max&&!/[\x00-\x1f<>]/.test(v),'Confira os campos de texto.')
 return v.trim()
}
const interval=(n,a,b,s=1)=>Number.isInteger(n)&&n>=a&&n<=b&&n%s===0
function settings(d){
 check(d&&typeof d==='object','Configuração inválida.')
 const plan=d.plan
 check(interval(plan,0,2),'Escolha um plano.')
 check(Array.isArray(d.team)&&d.team.length&&d.team.length<=[1,4,12][plan],'Confira o limite de profissionais do plano.')
 check(Array.isArray(d.services)&&d.services.length&&d.services.length<=[5,15,40][plan],'Confira o limite de serviços do plano.')
 check(Array.isArray(d.days)&&d.days.length&&d.days.every(n=>interval(n,0,6)),'Selecione os dias de atendimento.')
 check(interval(d.open,0,1410,15)&&interval(d.close,d.open+15,1440,15),'Confira os horários de abertura e fechamento.')
 const team=d.team.map(t=>({id:str(t?.id,40,1),name:str(t.name,38)}))
 check(new Set(team.map(t=>t.id)).size===team.length&&team.every(t=>/^[\w-]+$/.test(t.id)),'Identificador inválido.')
 const services=d.services.map(s=>{
 check(interval(s?.duration,15,Math.min(360,d.close-d.open),15)&&interval(s.price,0,1000000),'Use duração de 15 em 15 minutos dentro do expediente e preço entre R$ 0 e R$ 10 mil.')
 return {name:str(s.name,48),duration:s.duration,price:s.price}
 })
 return {name:str(d.name),address:str(d.address||'',120,0),team,services,plan,days:d.days,open:d.open,close:d.close}
}
async function limit(req,env,kind,max){
 const ip=req.headers.get('CF-Connecting-IP')||'local'
 const now=Date.now(),id=await hash(kind+ip+Math.floor(now/600000))
 const r=await sql(env,'INSERT INTO limits VALUES(?,1,?) ON CONFLICT(id) DO UPDATE SET count=count+1 RETURNING count',id,now+600000).first()
 check(r.count<=max,'Muitas tentativas. Aguarde dez minutos.',429)
}
async function api(req,env,u){
 const path=u.pathname.slice(5),get=req.method==='GET',q=k=>u.searchParams.get(k)
 check(get||req.method==='POST','Método inválido.',405)
 const google=env.GOOGLE_CLIENT_ID&&typeof env.verifyGoogle==='function'
 if(get&&path==='enrollment')return json({flow:'google-v1',googleClientId:google?env.GOOGLE_CLIENT_ID:null,available:env.LOCAL_TEST==='1'||!!(google&&checkoutReady(env))})
 if(path==='cakto')return receive(req,env)
 if(path.startsWith('hook/'))return webhook(req,env,u,path.slice(5))
 let b={}
 if(!get){
 check(req.headers.get('Origin')===u.origin&&req.headers.get('Content-Type')?.startsWith('application/json'),'Origem inválida.',403)
 check(Number(req.headers.get('Content-Length'))<=96000,'Dados muito grandes.',413)
 const text=await req.text()
 check(text.length<=24000,'Dados muito grandes.')
 try{b=JSON.parse(text)}catch{check(false,'JSON inválido.')}
 check(b&&typeof b==='object','Dados inválidos.')
 }
 const cookie=req.headers.get('Cookie')?.match(/(?:^|; *)zb=([a-f0-9]{64})(?:;|$)/)?.[1]
 const session=await hash(cookie||'')
 const setCookie=(v,sec)=>({'Set-Cookie':'zb='+v+'; HttpOnly; SameSite=Lax; Path=/; Max-Age='+sec+(u.protocol==='https:'?'; Secure':'')})
 const db=(s,...args)=>sql(env,s,...args)
 const identity=async()=>{
 check(google,'O login Google ainda não está disponível.',503)
 check(typeof b.credential==='string'&&b.credential.length>0&&b.credential.length<8192,'Entre novamente com o Google.',401)
 let person
 try{person=await env.verifyGoogle(b.credential)}catch(e){
 check(e.code?.startsWith('ERR_JWT_')||e.code?.startsWith('ERR_JWS_')||e.code==='ERR_JWKS_NO_MATCHING_KEY','Não foi possível consultar o Google. Tente novamente.',503)
 check(false,'Entre novamente com o Google.',401)
 }
 check(person?.email_verified===true&&typeof person.sub==='string'&&person.sub.length>0&&typeof person.email==='string','Use uma conta Google verificada.',401)
 // Separate namespace from legacy hex credentials. Never link by a typed email.
 return {owner:'google:'+await hash(person.sub),email:person.email}
 }
 const issue=async(slug,key)=>{
 const token=nonce()
 await db('INSERT INTO sessions VALUES(?,?,?)',await hash(token),slug,Date.now()+604800000).run()
 return json({slug,key},setCookie(token,604800))
 }
 if(!get&&['google','migrate'].includes(path)){
 await limit(req,env,path,path==='google'?120:5)
 const {owner,email}=await identity()
 if(path==='migrate'){
 const old=await hash(str(b.key,64,64))
 const migrated=await db(`UPDATE shops SET keyhash=? WHERE keyhash=?
 AND NOT EXISTS(SELECT 1 FROM shops WHERE keyhash=?)
 AND NOT EXISTS(SELECT 1 FROM intents WHERE keyhash=?)
 RETURNING slug`,owner,old,owner,owner).first()
 check(migrated,'Não foi possível vincular. Confira a conta e o acesso anterior.',409)
 await db('DELETE FROM sessions WHERE shop=?',migrated.slug).run()
 return issue(migrated.slug)
 }
 // A single consistent snapshot prevents a false new signup during webhook processing.
 const found=await db(`SELECT slug,NULL AS callback,NULL AS plan,NULL AS expires FROM shops WHERE keyhash=?
 UNION ALL SELECT slug,callback,plan,expires FROM intents WHERE keyhash=? LIMIT 1`,owner,owner).first()
 if(found&&!found.callback)return issue(found.slug)
 if(found)return json({state:found.expires>Date.now()?'pending':'expired',email,plan:found.plan,
 url:checkoutReady(env)&&found.expires>Date.now()?checkoutUrl(found.plan,found.callback):null})
 return json({state:'new',email,available:!!checkoutReady(env)})
 }
 if(!get&&['register','login'].includes(path)){
 await limit(req,env,path,path==='register'?5:30)
 let key,slug
 if(path==='register'){
 check(env.LOCAL_TEST==='1'||checkoutReady(env),'Ativação temporariamente indisponível. Nenhuma conta foi criada.',503)
 check(env.LOCAL_TEST==='1'||b.recurring==='yes','Confirme as condições da assinatura.',400)
 slug=str(b.slug,36,3)
 check(/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug),'Use letras minúsculas, números e hífens no link.')
 key=nonce()
 const data=settings({name:b.name,plan:b.plan,team:[{id:'p1',name:b.owner}],open:540,close:1080,days:[1,2,3,4,5,6],
 services:[{name:'Corte',duration:45,price:4500},{name:'Barba',duration:30,price:3000},{name:'Corte + barba',duration:60,price:6500}]})
 if(env.LOCAL_TEST!=='1'){
 // Only a signed provider event may convert this short-lived reservation into an account.
 const {owner}=await identity()
 const callback=crypto.randomUUID(),now=Date.now()
 await db('DELETE FROM intents WHERE expires<=?',now).run()
 const intent=await db(`INSERT INTO intents(slug,callback,keyhash,settings,plan,expires)
 SELECT ?,?,?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM shops WHERE slug=? OR keyhash=?)
 AND (SELECT count(*) FROM shops)+(SELECT count(*) FROM intents)<100
 ON CONFLICT DO NOTHING RETURNING slug`,slug,callback,owner,JSON.stringify(data),data.plan,now+86400000,slug,owner).first()
 check(intent,'Conta ou link em uso, ou capacidade atingida. Entre com o Google para verificar a assinatura existente.',409)
 return json({state:'pending',plan:data.plan,url:checkoutUrl(data.plan,callback)})
 }
 const r=await db('INSERT INTO shops(slug,keyhash,settings) SELECT ?,?,? WHERE (SELECT count(*) FROM shops)<100 ON CONFLICT(slug) DO NOTHING RETURNING slug',slug,await hash(key),JSON.stringify(data)).first()
 check(r,'Link em uso ou limite de 100 barbearias atingido.',409)
 }else{
 const row=await db('SELECT slug FROM shops WHERE keyhash=?',await hash(str(b.key,64,64))).first()
 check(row,'Chave incorreta.',401);slug=row.slug
 }
 return issue(slug,key)
 }
 if(path==='logout'&&!get){
 await db('DELETE FROM sessions WHERE hash=?',session).run()
 return json({},setCookie('',0))
 }
 if(path==='cancel'&&!get){
 await limit(req,env,path,30)
 const v=await db("SELECT id,day,start FROM visits WHERE ticket=? AND status='booked'",await hash(str(b.ticket,64,64))).first()
 check(v&&stamp(v.day,v.start)>Date.now(),'Reserva indisponível ou já iniciada.',409)
 const cancelled=await db("UPDATE visits SET status='cancelled',name=NULL,phone=NULL WHERE id=? AND status='booked' RETURNING id",v.id).first()
 check(cancelled,'A reserva já foi alterada.',409)
 return json({ok:true})
 }
 const pub=['shop','slots','book'].includes(path)
 const shop=pub?await db('SELECT slug,settings,version FROM shops WHERE slug=?',str(get?q('shop'):b.shop,36)).first():
 await db('SELECT shops.* FROM shops JOIN sessions ON sessions.shop=shops.slug WHERE sessions.hash=? AND sessions.expires>?',session,Date.now()).first()
 check(shop,pub?'Barbearia não encontrada.':'Entre na sua conta.',pub?404:401)
 const {slug,version}=shop,d=JSON.parse(shop.settings)
 const bill=env.LOCAL_TEST==='1'?null:await billing(env,slug,d.plan)
 if(bill&&!bill.active){
 if(path==='panel'&&get)return json({bill,day:date(),today:date(),d:{plan:d.plan,team:[]},visits:[],report:null})
 check(path==='whatsapp'&&!get&&b.disconnect===true,'Assinatura inativa. Confirme a autorização ou regularize o pagamento.',403)
 }
 if(path==='shop'&&get)return json({publicUrl:env.PUBLIC_URL||null,d,version,today:date()})
 if(path==='panel'&&get){
 const day=q('day')||date();check(dayOK(day),'Data inválida.')
 const visits=(await db("SELECT id,day,start,end,barber,staff,service,price,name,phone,status FROM visits WHERE shop=? AND day=? AND status!='cancelled' ORDER BY start",slug,day).all()).results
 const report=d.plan===2?await db("SELECT count(*) AS total,coalesce(sum(price),0) AS revenue FROM visits WHERE shop=? AND day>=? AND day<? AND status='done'",slug,day.slice(0,7)+'-01',day.slice(0,7)+'-32').first():null
 return json({publicUrl:env.PUBLIC_URL||null,bill,d,day,today:date(),slug,version,visits,report,waCheck:true,wa:!!shop.wa,verified:!!shop.verified,lastsend:shop.lastsend,waerror:shop.waerror,cloud:!!(env.WA_KEY&&env.PUBLIC_URL)})
 }
 if(path==='settings'&&!get){
 check(Number.isInteger(b.version),'Versão inválida.')
 const next=settings(b.d)
 for(const member of d.team)if(!next.team.some(m=>m.id===member.id)){
 const future=await db("SELECT id FROM visits WHERE shop=? AND barber=? AND day>=? AND status='booked' LIMIT 1",slug,member.id,date()).first()
 check(!future,'Há reservas em aberto para '+member.name+'. Conclua ou cancele antes de remover.',409)
 }
 check(!bill||next.plan===d.plan,'Mudança de assinatura requer atualização na Cakto.',403)
 const row=await db('UPDATE shops SET settings=?,version=version+1 WHERE slug=? AND version=? RETURNING version',JSON.stringify(next),slug,b.version).first()
 check(row,'Configuração alterada em outra aba. Atualize.',409);return json(row)
 }
 if(path==='whatsapp-check'&&!get){await limit(req,env,path,8);return json(await verifyConnection(env,shop))}
 if(path==='whatsapp'&&!get){check(!bill||bill.active||b.disconnect,'Assinatura inativa.',403);await limit(req,env,path,12);return json(await connect(env,shop,b))}
 if(path==='status'&&!get){
 check(['cancelled','done'].includes(b.status),'Ação inválida.')
 const row=await db("UPDATE visits SET status=?,name=NULL,phone=NULL WHERE shop=? AND id=? AND (status='booked' OR (status='blocked' AND ?='cancelled')) RETURNING id",b.status,slug,str(b.id),b.status).first()
 check(row,'Esse atendimento já foi alterado.',409);return json(row)
 }
 if((path==='slots'&&get)||(!get&&['block','book'].includes(path))){
 check(path!=='block'||!bill||bill.active,'Agenda inativa.',403)
 const block=path==='block',day=get?q('day'):b.day,barber=get?q('barber'):b.barber
 const staff=d.team.find(t=>t.id===barber)
 const idx=get&&/^\d+$/.test(q('service'))?Number(q('service')):b.service
 check(block||interval(idx,0,d.services.length-1),'Serviço inválido.')
 const service=block?{duration:b.duration,price:0,name:'Horário bloqueado'}:d.services[idx]
 check(staff&&service&&interval(service.duration,15,1440,15),'Selecione profissional e serviço.')
 check(dayOK(day)&&day>=date()&&day<=date(60),'Escolha uma data nos próximos 60 dias.')
 const busy=(await db("SELECT start,end FROM visits WHERE shop=? AND day=? AND barber=? AND status!='cancelled'",slug,day,barber).all()).results
 const slots=[]
 if(d.days.includes(new Date(day).getUTCDay()))for(let s=d.open;s+service.duration<=d.close;s+=15){
 if(stamp(day,s)>Date.now()&&!busy.some(v=>s<v.end&&s+service.duration>v.start))slots.push(s)
 }
 if(get)return json({slots,version})
 if(!block)await limit(req,env,'book',15)
 check(slots.includes(b.start)&&b.version===version,'Horário ou serviço alterado. Atualize a agenda.',409)
 const name=block?null:str(b.name),phone=block?null:str(typeof b.phone==='string'?b.phone.replace(/^55(?=\d{10,11}$)/,''):b.phone,11,10)
 check(block||/^[1-9]\d{9,10}$/.test(phone),'Informe o telefone com DDD.')
 const ticket=nonce()
 const saved=await db('INSERT INTO visits SELECT ?,slug,?,?,?,?,?,?,?,?,?,?,? FROM shops WHERE slug=? AND version=? RETURNING id',
 crypto.randomUUID(),day,barber,staff.name,service.name,service.price,b.start,b.start+service.duration,name,phone,block?'blocked':'booked',await hash(ticket),slug,version).first()
 check(saved,'Atualize a agenda.',409);return json({ticket})
 }
 check(false,'Rota inválida.',404)
}
export async function cleanup(env){
 for(const [query,arg] of [['DELETE FROM sessions WHERE expires<?',Date.now()],['DELETE FROM limits WHERE until<?',Date.now()],['DELETE FROM replies WHERE stamp<?',Date.now()-172800000],['UPDATE visits SET name=NULL,phone=NULL WHERE day<? AND phone IS NOT NULL',date(-30)],['DELETE FROM intents WHERE expires<=?',Date.now()]])await sql(env,query,arg).run()
}
export default {
 async fetch(req,env){
 const u=new URL(req.url)
 try{
 if(!u.pathname.startsWith('/api/'))return env.ASSETS.fetch(req)
 return await api(req,env,u)
 }catch(e){
 if(e instanceof Response)return jsonError(await e.text(),e.status)
 if(String(e).includes('SLOT_BUSY'))return jsonError('Outra pessoa reservou esse horário. Escolha outro.',409)
 return jsonError('Falha temporária. Confira a agenda antes de tentar novamente.',500)
 }
 },scheduled:(_,env)=>cleanup(env)
}
function jsonError(error,status){return Response.json({error},{status,headers:{'Cache-Control':'no-store'}})}

