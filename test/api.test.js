import test from 'node:test'
import assert from 'node:assert/strict'
import {createHmac,randomBytes} from 'node:crypto'
import worker,{cleanup} from '../worker.js'
import {localDB} from '../server.js'

const base='https://agenda.example'
function setup(t){
 const env={DB:localDB(),PUBLIC_URL:base,WA_KEY:randomBytes(32).toString('base64')}
 t.after(()=>env.DB.close())
 async function call(path,b,cookie='',status=200){
 const r=await worker.fetch(new Request(base+'/api/'+path,{method:b?'POST':'GET',headers:{Cookie:cookie,Origin:base,'Content-Type':'application/json'},body:JSON.stringify(b)}),env)
 const result=await r.json()
 assert.equal(r.status,status,path+' '+(result.error||r.status))
 return {...result,cookie:r.headers.get('set-cookie')?.split(';')[0]}
 }
 const register=(slug='loja',plan=0,status)=>call('register',{slug,plan,name:'Loja Central',owner:'João'},'',status)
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
 if(opt.body)sent.push(JSON.parse(opt.body))
 return Response.json({id:phoneId,display_phone_number:'teste'})
 })
 const {verify}=await call('whatsapp',{phoneId,secret,token},cookie)
 assert.ok(!env.DB.prepare('SELECT wa FROM shops').bind().first().wa.includes(token))
 const endpoint=base+'/api/hook/loja'
 const challenge=await worker.fetch(new Request(endpoint+'?hub.mode=subscribe&hub.verify_token='+verify+'&hub.challenge=123'),env)
 assert.equal(await challenge.text(),'123')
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
 await call('whatsapp',{disconnect:true},cookie)
 assert.equal(await send('4'),404)
})

