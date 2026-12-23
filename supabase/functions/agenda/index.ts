// @ts-nocheck
import {createRemoteJWKSet,jwtVerify} from 'npm:jose@6'
import postgres from "npm:postgres@3.4.7"
import worker,{cleanup} from "./worker.js"

// Public OAuth client identifier, restricted to the ZBarberPlus web origin.
const GOOGLE_CLIENT_ID=Deno.env.get('GOOGLE_CLIENT_ID')||'145397376289-tojqsrphj1uk25504lumlvb3r7r3730h.apps.googleusercontent.com'
let keys
async function verifyGoogle(token){
 keys??=createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'))
 const verified=await jwtVerify(token,keys,{issuer:['https://accounts.google.com','accounts.google.com'],
 audience:GOOGLE_CLIENT_ID,algorithms:['RS256'],requiredClaims:['exp','iat','sub','email','email_verified'],maxTokenAge:'60m'})
 return verified.payload
}
const sql=postgres(Deno.env.get('SUPABASE_DB_URL'),{prepare:false,max:2,idle_timeout:8,connect_timeout:8})
const DB={prepare(query){return {bind(...args){
 let n=0
 const q=query.replace(/\?/g,()=>'$'+(++n)).replace(/\bend\b/g,'"end"')
 .replace(/\b(intents|shops|sessions|visits|limits|billing|payments|replies)\b/g,'zb.$1')
 .replace('count=count+1','count=limits.count+1')
 .replace('INSERT OR IGNORE INTO zb.replies','INSERT INTO zb.replies')
 .replace(/(INSERT INTO zb.replies.*) RETURNING id/,'$1 ON CONFLICT DO NOTHING RETURNING id')
 const run=async()=>{
 try{
 const rows=await sql.unsafe(q,args)
 return rows.map(r=>{
 for(const k of ['count','total','revenue','start','end','version','verified','lastsend','plan','valid_until','paid_at','expires'])if(r[k]!=null)r[k]=Number(r[k])
 return r
 })
 }catch(err){if(err.code==='23P01')throw Error('SLOT_BUSY');throw err}
 }
 return {run,first:async()=>(await run())[0],all:async()=>({results:await run()})}
}}}}
const allowed=['https://zbarberplus.lovable.app','https://id-preview--c64056e3-5bb8-433c-a1be-6b6c8f8af450.lovable.app','https://preview--c64056e3-5bb8-433c-a1be-6b6c8f8af450.lovable.app','https://c64056e3-5bb8-433c-a1be-6b6c8f8af450.lovableproject.com',Deno.env.get('PUBLIC_URL')]
Deno.serve(async req=>{
 const origin=req.headers.get('origin')||''
 const path=new URL(req.url).pathname.replace(/^.*?\/agenda\//,'/')
 const hook=path==='/cakto'||path.startsWith('/hook/')
 const headers=new Headers({'Access-Control-Allow-Origin':allowed.includes(origin)?origin:'null','Access-Control-Allow-Methods':'GET,POST,OPTIONS','Access-Control-Allow-Headers':'content-type,x-zb','Access-Control-Expose-Headers':'X-ZB','Vary':'Origin'})
 if(!hook&&!allowed.includes(origin))return Response.json({error:'Origem inválida'},{status:403,headers})
 if(req.method==='OPTIONS')return new Response(null,{headers})
 const h=new Headers(req.headers)
 h.delete('cookie')
 if(!hook)h.set('cookie','zb='+(h.get('x-zb')||''))
 h.set('CF-Connecting-IP',req.headers.get('x-real-ip')||req.headers.get('x-forwarded-for')?.split(',').at(-1)?.trim()||'unknown')
 const url=new URL(req.url)
 const api=new Request((hook?url.origin:origin)+'/api'+path+url.search,{method:req.method,headers:h,body:req.body})
 const env={DB,GOOGLE_CLIENT_ID,verifyGoogle,PUBLIC_URL:Deno.env.get('PUBLIC_URL')||'https://zbarberplus.lovable.app',WA_KEY:Deno.env.get('WA_KEY'),CAKTO_SECRET:Deno.env.get('CAKTO_SECRET'),CAKTO_LIVE:Deno.env.get('CAKTO_LIVE'),CAKTO_TRIAL_VERIFIED:Deno.env.get('CAKTO_TRIAL_VERIFIED')}
 // Resolve only on the dedicated server. Never send secrets to the client.
 if(!env.WA_KEY&&Deno.env.get('SUPABASE_URL')==='https://sxawxvopezkaohlgjbon.supabase.co'&&
 (path==='/panel'||path.startsWith('/whatsapp')||path.startsWith('/hook/'))){
 try{
 const [record]=await sql.unsafe("SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name='zb_wa_key_v1' LIMIT 1",[])
 env.WA_KEY=record?.decrypted_secret
 }catch{console.error('Cofre de integração indisponível')}
 }
 // One cleanup per UTC day across isolates, retried on failure.
 if(!hook&&typeof EdgeRuntime!=='undefined'){
 const now=Date.now(),key='cleanup-'+Math.floor(now/86400000)
 const sweep=async()=>{
 const lock=await DB.prepare('INSERT INTO limits VALUES(?,1,?) ON CONFLICT(id) DO NOTHING RETURNING id').bind(key,now+86400000).first()
 if(lock)try{await cleanup(env)}catch(error){
 await DB.prepare('DELETE FROM limits WHERE id=?').bind(key).run()
 throw error
 }
 }
 EdgeRuntime.waitUntil(sweep().catch(()=>console.error('Falha na limpeza da agenda')))
 }
 const result=await worker.fetch(api,env)
 const cookie=result.headers.get('set-cookie')
 if(cookie)headers.set('X-ZB',cookie.split(';')[0].slice(3))
 headers.set('Content-Type',result.headers.get('Content-Type')||'application/json')
 headers.set('Cache-Control','no-store')
 return new Response(result.body,{status:result.status,headers})
})


