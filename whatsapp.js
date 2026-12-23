import {check,hash,sql} from './worker.js'
const bytes=s=>new TextEncoder().encode(s)
const pack=b=>btoa(String.fromCharCode(...new Uint8Array(b)))
const unpack=s=>Uint8Array.from(atob(s),x=>x.charCodeAt(0))
const graph=(env,id)=>'https://graph.facebook.com/'+(env.GRAPH_VERSION||'v25.0')+'/'+id
async function vault(env,slug,data){
 const key=await crypto.subtle.importKey('raw',unpack(env.WA_KEY),'AES-GCM',false,['encrypt','decrypt'])
 const seal=typeof data!=='string'
 const iv=seal?crypto.getRandomValues(new Uint8Array(12)):unpack(data.split('.')[0])
 const opts={name:'AES-GCM',iv,additionalData:bytes(slug)}
 if(seal)return pack(iv)+'.'+pack(await crypto.subtle.encrypt(opts,key,bytes(JSON.stringify(data))))
 return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt(opts,key,unpack(data.split('.')[1]))))
}
async function verifyNumber(env,phoneId,token){
 let r
 try{r=await fetch(graph(env,phoneId)+'?fields=id,display_phone_number',{signal:AbortSignal.timeout(7000),headers:{Authorization:'Bearer '+token}})}catch{check(false,'A Meta não respondeu. Tente novamente.',503)}
 const info=await r.json().catch(()=>null)
 check(info&&r.status!==429&&r.status<500,'A Meta está indisponível. Tente novamente em instantes.',503)
 check(r.ok&&info.id===phoneId&&info.display_phone_number,'A Meta recusou o número ou token. Confira as permissões.')
}
export async function verifyConnection(env,shop){
 check(shop.wa&&env.WA_KEY,'Conecte um número primeiro.',409)
 const {phoneId,token}=await vault(env,shop.slug,shop.wa)
 await verifyNumber(env,phoneId,token)
 return {verified:!!shop.verified}
}
export async function connect(env,shop,b){
 let config=null,verify
 if(!b.disconnect){
 check(/^https:\/\/[\w.-]+$/.test(env.PUBLIC_URL)&&env.WA_KEY,'Configure a URL pública e a chave do servidor.',503)
 const {phoneId,token,secret}=b
 check(typeof phoneId==='string'&&/^\d{6,30}$/.test(phoneId)&&typeof token==='string'&&token.length>=20&&token.length<3000&&typeof secret==='string'&&secret.length>=16&&secret.length<=128,'Credenciais incompletas.')
 await verifyNumber(env,phoneId,token)
 verify=crypto.randomUUID()
 config=await vault(env,shop.slug,{phoneId,token,secret,verify})
 }
 await sql(env,'UPDATE shops SET wa=?,verified=0,lastsend=NULL,waerror=NULL WHERE slug=?',config,shop.slug).run()
 return {verify}
}
async function signature(secret,body,header){
 if(!/^sha256=[0-9a-f]{64}$/.test(header))return false
 const key=await crypto.subtle.importKey('raw',bytes(secret),{name:'HMAC',hash:'SHA-256'},false,['verify'])
 return crypto.subtle.verify('HMAC',key,Uint8Array.from(header.slice(7).match(/../g),s=>parseInt(s,16)),body)
}
export async function webhook(req,env,u,slug){
 const db=(q,...a)=>sql(env,q,...a)
 const shop=await db('SELECT settings,verified,wa FROM shops WHERE slug=?',slug).first()
 check(shop?.wa,'Inativo.',404)
 check(env.WA_KEY&&/^https:\/\/[\w.-]+$/.test(env.PUBLIC_URL),'Configuração incompleta.',503)
 const {token,phoneId,secret,verify}=await vault(env,slug,shop.wa)
 if(req.method==='GET'){
 check(u.searchParams.get('hub.mode')==='subscribe'&&u.searchParams.get('hub.verify_token')===verify,'Token inválido.',403)
 await db('UPDATE shops SET verified=1 WHERE slug=? AND wa=?',slug,shop.wa).run()
 return new Response(u.searchParams.get('hub.challenge'),{headers:{'Content-Type':'text/plain'}})
 }
 check(Number(req.headers.get('Content-Length'))<=1048576,'Evento muito grande.',413)
 const raw=await req.arrayBuffer()
 check(raw.byteLength<=1024*1024&&await signature(secret,raw,req.headers.get('X-Hub-Signature-256')),'Assinatura inválida.',403)
 if(env.LOCAL_TEST!=='1'&&!await db("SELECT shop FROM billing WHERE shop=? AND valid_until>? AND state IN ('active','cancelled','trial')",slug,Date.now()).first())return new Response('ok')
 let payload
 try{payload=JSON.parse(new TextDecoder().decode(raw))}catch{check(false,'Evento inválido.')}
 check(shop.verified,'Conclua a verificação do webhook.',403)
 const name=JSON.parse(shop.settings).name
 for(const entry of payload.entry||[])for(const change of entry.changes||[]){
 const value=change.value
 if(change.field!=='messages'||value?.metadata?.phone_number_id!==phoneId)continue
 for(const delivery of value.statuses||[]){
 if(delivery.status==='failed'){
 const code=Number(delivery.errors?.[0]?.code)||0
 await db('UPDATE shops SET waerror=? WHERE slug=?','A Meta informou falha na entrega. Código '+code+'. Confira o número e as permissões.',slug).run()
 }
 }
 for(const msg of value.messages||[]){
 const now=Date.now(),age=now-Number(msg.timestamp)*1000
 if(!msg.id||!/^\d{7,15}$/.test(msg.from)||!(age>=-60000&&age<23*3600000)||['reaction','system','unsupported'].includes(msg.type))continue
 if(/^(sair|stop|parar|cancelar|atendente|humano)\b/i.test(msg.text?.body?.trim()||''))continue
 const id=await hash(slug+':'+msg.id),who=await hash(slug+':'+msg.from)
 const claimed=await db("INSERT OR IGNORE INTO replies SELECT ?,?,?,'pending' WHERE NOT EXISTS(SELECT 1 FROM replies WHERE recipient=? AND stamp>? AND state!='failed') RETURNING id",id,who,now,who,now-1800000).first()
 if(!claimed)continue
 // Only a direct reply, no paid templates, reminders or outbound campaigns.
 const body='Olá! Aqui é a equipe da '+name+'. Escolha seu serviço e horário aqui: '+env.PUBLIC_URL+'/a/'+slug+'\nPara falar com a equipe, escreva ATENDENTE.'
 let status,code=0
 try{
 const r=await fetch(graph(env,phoneId)+'/messages',{method:'POST',signal:AbortSignal.timeout(7000),headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({messaging_product:'whatsapp',to:msg.from,type:'text',text:{body}})})
 status=r.status
 if(!r.ok)code=Number((await r.json().catch(()=>null))?.error?.code)||0
 }catch{status=0}
 if(status>=200&&status<300){
 await db("UPDATE replies SET state='accepted' WHERE id=?",id).run()
 await db('UPDATE shops SET waerror=NULL,lastsend=? WHERE slug=?',now,slug).run()
 }else{
 await db('UPDATE shops SET waerror=? WHERE slug=?',code===190?'Token da Meta expirado ou inválido. Reconecte o número.':code===131030?'Destinatário fora da lista de testes da Meta.':'Falha no envio. Código '+(code||status),slug).run()
 if(!status||status===429||status>=500){
 await db('DELETE FROM replies WHERE id=?',id).run()
 return new Response('retry',{status:503})
 }
 await db("UPDATE replies SET state='failed' WHERE id=?",id).run()
 }
 }
 }
 return new Response('ok')
}

