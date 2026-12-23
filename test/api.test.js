import test from 'node:test'
import assert from 'node:assert/strict'
import {createHmac,randomBytes} from 'node:crypto'
import worker,{cleanup} from '../worker.js'
import {localDB} from '../server.js'

const base='https://agenda.example'
function setup(t){
 const env={LOCAL_TEST:'1',DB:localDB(),PUBLIC_URL:base,WA_KEY:randomBytes(32).toString('base64')}
 t.after(()=>env.DB.close())
 async function call(path,b,cookie='',status=200){
 const r=await worker.fetch(new Request(base+'/api/'+path,{method:b?'POST':'GET',headers:{Cookie:cookie,Origin:base,'Content-Type':'application/json'},body:JSON.stringify(b)}),env)
 const result=await r.json()
 assert.equal(r.status,status,path+' '+(result.error||r.status))
 return {...result,cookie:r.headers.get('set-cookie')?.split(';')[0]}
 }
 const register=(slug='loja',plan=0,status)=>call('register',{slug,plan,recurring:'yes',credential:'user1',name:'Loja Central',owner:'João'},'',status)
 return {env,call,register}
}
const monday=new Date(Date.now()+7*86400000)
monday.setUTCDate(monday.getUTCDate()+(8-monday.getUTCDay())%7)
const day=monday.toISOString().slice(0,10)
const b={shop:'loja',day,barber:'p1',start:540,service:0,version:1,name:'Cliente',phone:'11999999999'}
const slots='slots?shop=loja&day='+day+'&barber=p1&service=0'
test('Cadastro, link único, encerramento e nova sessão',async t=>{
 const {call,register}=setup(t)
 const {cookie,key}=await register()
 await register('loja',0,409)
 await call('logout',{},cookie)
 await call('panel',undefined,cookie,401)
 const a=await call('login',{key})
 assert.equal((await call('panel',undefined,a.cookie)).slug,'loja')
 assert.equal((await call('shop?shop=loja')).keyhash,undefined)
})
test('Concorrência, isolamento, cancelamento e bloqueio',async t=>{
 const {call,register,env}=setup(t)
 const a=await register(),other=await register('outra')
 const results=await Promise.allSettled([call('book',b),call('book',b)])
 assert.equal(results.filter(r=>r.status==='fulfilled').length,1)
 assert.match(results.find(r=>r.reason).reason.message,/409|reservou|alterado/)
 assert.equal((await call(slots)).slots[0],585)
 const v=(await call('panel?day='+day,undefined,a.cookie)).visits[0]
 assert.equal(v.phone,b.phone)
 assert.deepEqual((await call('panel?day='+day,undefined,other.cookie)).visits,[])
 await call('status',{id:v.id,status:'cancelled'},other.cookie,409)
 await call('cancel',{ticket:results.find(r=>r.value).value.ticket})
 assert.equal((await call(slots)).slots[0],540)
 await call('block',{...b,duration:60},a.cookie)
 await call('book',{...b,start:585},'',409)
 assert.equal((await call(slots)).slots[0],600)
 await cleanup(env)
})
test('Regras de plano, versão da agenda e faturamento por conclusão',async t=>{
 const {register,call}=setup(t)
 const {cookie}=await register()
 const {d}=await call('shop?shop=loja')
 d.team.push({id:'p2',name:'Leo'})
 await call('settings',{d,version:1},cookie,400)
 d.plan=2
 await call('settings',{d,version:1},cookie)
 await call('book',b,'',409)
 await call('book',{...b,version:2})
 await call('book',{...b,version:2,barber:'p2'})
 const panel=()=>call('panel?day='+day,undefined,cookie)
 const p=await panel()
 assert.equal(p.report.revenue,0)
 assert.equal(p.visits.length,2)
 await call('status',{id:p.visits[0].id,status:'done'},cookie)
 assert.equal((await panel()).report.revenue,4500)
})
test('Piloto com 100 cadastros',async t=>{
 const {env,register}=setup(t)
 for(let i=0;i<99;i++)env.DB.prepare('INSERT INTO shops(slug,keyhash,settings) VALUES(?,?,?)').bind('test'+i,String(i),'{}').run()
 await register()
 await register('outra',0,409)
})
test('WhatsApp simulado, assinatura, link, deduplicação e desconexão',async t=>{
 const {env,register,call}=setup(t)
 const {cookie}=await register()
 const phoneId='123456789',secret='mock'.repeat(8),token='test'.repeat(10),sent=[]
 t.mock.method(globalThis,'fetch',async(url,opt)=>{
 if(opt.body){
 const msg=JSON.parse(opt.body)
 sent.push(msg)
 if(msg.to==='5511999999997'&&sent.length===2)throw new Error('network')
 if(msg.to==='5511999999996')return Response.json({error:{code:190}},{status:401})
 }
 return Response.json({id:phoneId,display_phone_number:'teste'})
 })
 const {verify}=await call('whatsapp',{phoneId,secret,token},cookie)
 assert.ok(!env.DB.prepare('SELECT wa FROM shops').bind().first().wa.includes(token))
 const other=await register('outra')
 await call('whatsapp-check',{},other.cookie,409)
 await call('whatsapp-check',{},'',401)
 assert.equal((await call('whatsapp-check',{},cookie)).verified,false)
 const endpoint=base+'/api/hook/loja'
 const challenge=await worker.fetch(new Request(endpoint+'?hub.mode=subscribe&hub.verify_token='+verify+'&hub.challenge=123'),env)
 assert.equal(await challenge.text(),'123')
 const diag=await call('whatsapp-check',{},cookie)
 assert.equal(diag.verified,true)
 assert.equal(sent.length,0)
 assert.equal(diag.token,undefined)
 async function send(id,from='5511999999999',body='Olá',key=secret){
 const msg={from,id,timestamp:Math.floor(Date.now()/1000),type:'text',text:{body}}
 const raw=JSON.stringify({entry:[{changes:[{field:'messages',value:{metadata:{phone_number_id:phoneId},messages:[msg]}}]}]})
 return (await worker.fetch(new Request(endpoint,{method:'POST',body:raw,headers:{'X-Hub-Signature-256':'sha256='+createHmac('sha256',key).update(raw).digest('hex')}}),env)).status
 }
 assert.equal(await send('1',undefined,undefined,'invalid'),403)
 assert.equal(await send('1'),200)
 await send('1');await send('2');await send('3','5511999999998','ATENDENTE')
 assert.equal(sent.length,1)
 assert.ok(sent[0].text.body.includes(base+'/a/loja'))
 assert.equal(await send('4','5511999999997'),503)
 assert.equal(await send('4','5511999999997'),200)
 assert.equal(sent.length,3)
 await send('5','5511999999996')
 assert.match((await call('panel',undefined,cookie)).waerror,/Token/)
 await call('whatsapp',{disconnect:true},cookie)
 assert.equal(await send('4'),404)
})


test('Assinaturas Cakto por plano, aprovação, renovação, duplicata, cancelamento e estorno',async t=>{
 for(const [plan,amount] of [29.9,49.9,79.9].entries()){
 const {env,register,call}=setup(t)
 delete env.LOCAL_TEST
 env.CAKTO_SECRET=randomBytes(24).toString('hex')
 env.CAKTO_LIVE='true'
 env.CAKTO_TRIAL_VERIFIED='true'
 env.LOCAL_TEST='1' // legacy account created before the authorization requirement
 const {cookie}=await register('loja',plan)
 delete env.LOCAL_TEST
 const panel=async()=>(await call('panel',undefined,cookie)).bill
 const bill=await panel()
 assert.equal(bill.active,false)
 assert.equal(new URL(bill.url).pathname,'/'+['bj2quum_1520776','pyaovxb','j49f643'][plan])
 const callback=new URL(bill.url).searchParams.get('callback')
 const data={id:'first',paymentMethod:'credit_card',offer:{id:['bj2quum','pyaovxb','j49f643'][plan],price:amount},subscription:{id:'sub'},product:{id:'5d5f72fc-098a-4061-8762-2a6baa21e16e'},amount,baseAmount:amount,currency:'BRL',callback,status:'paid',paidAt:new Date(Date.now()-86400000).toISOString()}
 async function post(event,change={},secret=env.CAKTO_SECRET){
 const body=JSON.stringify({event,data:{...data,...change}}),ts=Math.floor(Date.now()/1000)
 const r=await worker.fetch(new Request(base+'/api/cakto',{method:'POST',body,headers:{'X-Cakto-Timestamp':String(ts),'X-Cakto-Signature':'v1='+createHmac('sha256',secret).update(ts+'.'+body).digest('hex')}}),env)
 return r.status
 }
 await call('shop?shop=loja',undefined,'',403)
 assert.equal(await post('purchase_approved',{},'wrong'),403)
 assert.equal(await post('purchase_approved',{amount:1}),422)
 assert.equal(await post('purchase_refused',{status:'refused'}),200)
 assert.equal((await panel()).active,false)
 assert.equal(await post('purchase_approved'),422)
 // A previously verified subscription whose initial trial ended two days ago.
 env.DB.prepare("UPDATE billing SET subscription='sub',state='trial',valid_until=?").bind(Date.now()-2*86400000).run()
 assert.equal(await post('purchase_approved'),200)
 const first=await panel()
 assert.equal(first.active,true)
 await call('shop?shop=loja')
 assert.equal(await post('purchase_approved'),200)
 assert.deepEqual(await panel(),first)
 const renewal={id:'second',callback:null,paidAt:new Date().toISOString()}
 assert.equal(await post('subscription_renewed',renewal),200)
 assert.ok((await panel()).validUntil>first.validUntil)
 await post('subscription_canceled',renewal)
 assert.equal((await panel()).state,'cancelled')
 assert.equal((await panel()).active,true)
 await post('refund',renewal)
 await post('subscription_renewed',renewal)
 assert.equal((await panel()).active,false)
 }
})


test('Cakto exige segredo em HTTPS sem cabeçalhos e rejeita assinatura incompleta',async t=>{
 const {env}=setup(t)
 env.CAKTO_SECRET=randomBytes(24).toString('hex')
 const post=async(secret,headers={})=>(await worker.fetch(new Request(base+'/api/cakto',{method:'POST',headers,body:JSON.stringify({secret,event:'purchase_approved',data:{id:'test'}})}),env)).status
 assert.equal(await post('errado'),403)
 assert.equal(await post(env.CAKTO_SECRET),200)
 assert.equal(await post(env.CAKTO_SECRET,{'X-Cakto-Signature':'invalid'}),403)
})

test('Teste de acesso expira e celular com +55 é normalizado',async t=>{
 const {call,env,register}=setup(t)
 const {cookie}=await register()
 delete env.LOCAL_TEST
 const panel=()=>call('panel?day='+day,undefined,cookie)
 assert.equal((await panel()).bill.active,false)
 env.DB.prepare("UPDATE billing SET state='trial',valid_until=?").bind(Date.now()+60000).run()
 assert.equal((await panel()).bill.active,true)
 const state=await call('shop?shop=loja')
 assert.equal(state.publicUrl,env.PUBLIC_URL)
 const {ticket}=await call('book',{...b,phone:'55'+b.phone})
 assert.equal((await panel()).visits[0].phone,b.phone)
 env.DB.prepare("UPDATE billing SET valid_until=0").bind().run()
 await call('book',{...b,start:630},'',403)
 await call('cancel',{ticket})
 await call('cancel',{ticket},'',409)
})
test('Uma alteração de equipe não pode ocultar reservas futuras',async t=>{
 const {register,call}=setup(t)
 const {cookie}=await register()
 const {d,version}=await call('panel',undefined,cookie)
 await call('book',b)
 d.team=[{id:'p2',name:'João'}]
 await call('settings',{d,version},cookie,409)
 await call(slots.replace('service=0','service='),undefined,'',400)
})

for(const method of ['credit_card','pix_auto'])for(const [plan,price] of [29.90,49.90,79.90].entries())test('Cloud: 7 dias com '+method+', pagamento e estorno, plano '+plan,async t=>{
 const cloud=(await import('../supabase/functions/agenda/worker.js')).default
 const {env,register,call}=setup(t)
 delete env.LOCAL_TEST
 env.GOOGLE_CLIENT_ID='test'
 env.verifyGoogle=async sub=>({sub,email:sub+'@example.com',email_verified:true})
 env.CAKTO_SECRET=randomBytes(32).toString('hex')
 env.CAKTO_LIVE='true'
 assert.equal((await call('enrollment')).available,false)
 await register('loja',plan,503)
 env.CAKTO_TRIAL_VERIFIED='true'
 assert.equal((await call('enrollment')).available,true)
 await call('register',{slug:'loja',plan,name:'Loja Central',owner:'João'},'',400)
 const draft=await register('loja',plan)
 assert.equal(draft.cookie,undefined)
 const count=table=>env.DB.prepare('SELECT count(*) AS n FROM '+table).bind().first().n
 assert.equal(count('shops'),0)
 assert.equal(count('sessions'),0)
 assert.equal(draft.key,undefined)
 assert.equal((await call('google',{credential:'user1'})).state,'pending')
 assert.equal((await call('google',{credential:'user2'})).state,'new')
 await register('loja',plan,409)
 const link=new URL(draft.url)
 assert.equal(link.hostname,'pay.cakto.com.br')
 assert.equal(link.pathname,'/'+['bj2quum_1520776','pyaovxb','j49f643'][plan])
 const start=Date.now()-3600000,end=start+7*86400000
 const subscription={id:'sub-1',status:'trial',trial_days:7,created_at:new Date(start).toISOString(),next_payment_date:new Date(end).toISOString()}
 const data={id:'ord1',product:{id:'5d5f72fc-098a-4061-8762-2a6baa21e16e'},paymentMethod:method,currency:'BRL',offer:{id:link.pathname.slice(1).split('_')[0],price},callback:link.searchParams.get('callback'),subscription}
 async function send(change={},event='subscription_created'){
 const body=JSON.stringify({event,data:{...data,...change}}),ts=String(Math.floor(Date.now()/1000))
 const response=await cloud.fetch(new Request(base+'/api/cakto',{method:'POST',body,headers:{'X-Cakto-Timestamp':ts,'X-Cakto-Signature':'v1='+createHmac('sha256',env.CAKTO_SECRET).update(ts+'.'+body).digest('hex')}}),env)
 return response.status
 }
 await call('settings',{version:1,d:{}},'',401)
 await call('slots?shop=loja',undefined,'',404)
 await call('panel',undefined,'',401)
 for(const change of [{status:'pending'},{status:'refused'},{paidAt:new Date().toISOString()},{subscription:{...subscription,paymentMethod:'pix'}},{paymentMethod:'pix'},{paymentMethod:null},{subscription:{...subscription,trial_days:8}},{offer:{...data.offer,price:1}},{callback:'wrong'},{subscription:{...subscription,next_payment_date:new Date(end+90000).toISOString()}}]){
 assert.equal(await send(change),422)
 assert.equal(count('shops'),0)
 }
 assert.equal(await send(),200)
 assert.equal(await send(),200)
 assert.equal(count('shops'),1)
 assert.equal(count('intents'),0)
 const {cookie}=await call('google',{credential:'user1'})
 assert.equal((await call('google',{credential:'user2',slug:'loja'})).cookie,undefined)
 await register('segunda',plan,409)
 const panel=async()=>(await call('panel',undefined,cookie)).bill
 assert.equal((await panel()).validUntil,end)
 assert.equal((await panel()).url,null)
 await call('shop?shop=loja')
 assert.equal(await send({id:'early',amount:price,baseAmount:price,status:'paid',paidAt:new Date().toISOString(),subscription:{...subscription,status:'active'}},'subscription_renewed'),422)
 await send({},'subscription_renewal_refused')
 assert.equal((await panel()).validUntil,end)
 await send({id:null},'subscription_paused')
 assert.equal((await panel()).active,false)
 await send({id:null},'subscription_resumed')
 assert.equal((await panel()).state,'trial')
 await send({id:null},'subscription_canceled')
 await send()
 assert.equal((await panel()).state,'cancelled')
 env.DB.prepare("UPDATE billing SET state='trial',valid_until=?").bind(Date.now()-1).run()
 await send({},'subscription_renewal_refused')
 assert.equal((await panel()).state,'overdue')
 await call('shop?shop=loja',undefined,'',403)
 await call('settings',{},cookie,403)
 const now=Date.now(),next=now+31*86400000
 const paid={id:'ord2',amount:price,baseAmount:price,status:'paid',paidAt:new Date(now).toISOString(),subscription:{...subscription,status:'active',next_payment_date:new Date(next).toISOString()}}
 assert.equal(await send(paid,'subscription_late_recovered'),200)
 assert.equal((await panel()).validUntil,next)
 await send(paid,'chargeback')
 await send(paid,'subscription_renewed')
 assert.equal((await panel()).active,false)
})

test('Google vincula apenas com prova de posse e separa duas agendas mesmo com e-mails iguais',async t=>{
 const {env,register,call}=setup(t)
 const first=await register('primeira'),second=await register('segunda')
 env.GOOGLE_CLIENT_ID='example'
 env.verifyGoogle=async sub=>({sub,email:'same@example.org',email_verified:sub!=='unknown'})
 await call('google',{credential:'unknown'},'',401)
 await call('google',{email:'same@example.org'},'',401)
 await call('migrate',{credential:'one',key:'0'.repeat(64)},'',409)
 await call('migrate',{credential:'one',key:first.key})
 await call('migrate',{credential:'one',key:second.key},'',409)
 await call('migrate',{credential:'two',key:second.key})
 await call('panel',undefined,first.cookie,401)
 await call('login',{key:first.key},'',401)
 for(const [credential,slug] of [['one','primeira'],['two','segunda']]){
 const r=await call('google',{credential,slug:'outra'})
 assert.equal(r.slug,slug)
 assert.equal((await call('panel?shop=outra',undefined,r.cookie)).slug,slug)
 await call('logout',{},r.cookie)
 await call('panel',undefined,r.cookie,401)
 }
})
test('Sem Google confirmado não há cadastro, mesmo com cobrança habilitada',async t=>{
 const {env,register,call}=setup(t)
 delete env.LOCAL_TEST
 Object.assign(env,{CAKTO_SECRET:'X'.repeat(32),CAKTO_LIVE:'true',CAKTO_TRIAL_VERIFIED:'true'})
 assert.equal((await call('enrollment')).available,false)
 await register('loja',0,503)
 env.GOOGLE_CLIENT_ID='example'
 env.verifyGoogle=async()=>{throw Error('offline')}
 await register('loja',0,503)
 env.verifyGoogle=async()=>({email_verified:false,sub:'123',email:'test@example.com'})
 await register('loja',0,401)
 assert.equal(env.DB.prepare('SELECT count(*) AS n FROM intents').bind().first().n,0)
})

test('Ativação expirada não libera acesso e conta paga mantém acesso mesmo com novas vendas pausadas',async t=>{
 const {env,call,register}=setup(t)
 delete env.LOCAL_TEST
 Object.assign(env,{CAKTO_LIVE:'true',CAKTO_TRIAL_VERIFIED:'true',CAKTO_SECRET:'x'.repeat(32),GOOGLE_CLIENT_ID:'test',verifyGoogle:async sub=>({sub,email_verified:true,email:'valid@example.com'})})
 await register('reserva')
 env.DB.prepare('UPDATE intents SET expires=?').bind(Date.now()-10).run()
 const expired=await call('google',{credential:'user1'})
 assert.equal(expired.state,'expired')
 assert.equal(expired.url,null)
 assert.equal(expired.cookie,undefined)
 await register('nova')
 const set=sql=>env.DB.prepare(sql).bind().run()
 set("UPDATE intents SET subscription='unique-id',valid_until=2100000000000,last_order='order1'")
 set("UPDATE billing SET state='active',paid_at=1700000000000")
 env.CAKTO_LIVE='false'
 const user=await call('google',{credential:'user1'})
 const {bill}=await call('panel',undefined,user.cookie)
 assert.equal(bill.active,true)
 assert.equal(bill.url,null)
 assert.equal(bill.linked,true)
 assert.equal(user.slug,'nova')
})
