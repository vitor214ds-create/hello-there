import test from 'node:test'
import assert from 'node:assert/strict'
import {createHmac,randomBytes} from 'node:crypto'
import worker from '../supabase/functions/agenda/worker.js'

// Ephemeral fixture only: no Cloud secrets, network, payload logging or database access.
const secret=randomBytes(32).toString('hex')
const env={CAKTO_SECRET:secret,DB:{prepare(){throw Error('Webhook validation must not access the database')}}}
async function post(headers={},body='{}'){
 const response=await worker.fetch(new Request('https://agenda.example/api/cakto',{method:'POST',headers,body}),env)
 return {status:response.status,body:await response.json()}
}
const signed=(ts,body='{}')=>({'X-Cakto-Timestamp':String(ts),'X-Cakto-Signature':'v1='+createHmac('sha256',secret).update(ts+'.'+body).digest('hex')})

test('Cloud Cakto: JSON vazio sem cabeçalhos exige credencial',async()=>{
 assert.deepEqual(await post(),{status:403,body:{error:'Credencial ausente.'}})
})
test('Cloud Cakto: cabeçalhos incompletos ou malformados não usam segredo do corpo',async()=>{
 const body=JSON.stringify({secret})
 for(const headers of [
  {'X-Cakto-Signature':'invalid'},
  {'X-Cakto-Timestamp':String(Math.floor(Date.now()/1000))},
  {'X-Cakto-Timestamp':'not-a-date','X-Cakto-Signature':'v1='+'0'.repeat(64)},
  {'X-Cakto-Timestamp':'','X-Cakto-Signature':''}
 ])assert.deepEqual(await post(headers,body),{status:403,body:{error:'Formato dos cabeçalhos inválido.'}})
})
test('Cloud Cakto: datas anteriores ou futuras fora de cinco minutos são rejeitadas',async()=>{
 const now=Math.floor(Date.now()/1000)
 for(const ts of [now-301,now+301])assert.deepEqual(await post(signed(ts)),{status:403,body:{error:'Data fora da janela de validação.'}})
})
test('Cloud Cakto: assinatura divergente é rejeitada sem fallback',async()=>{
 const headers={'X-Cakto-Timestamp':String(Math.floor(Date.now()/1000)),'X-Cakto-Signature':'v1='+'0'.repeat(64)}
 assert.deepEqual(await post(headers,JSON.stringify({secret})),{status:403,body:{error:'Assinatura divergente.'}})
})
test('Cloud Cakto: assinatura válida dentro da janela continua aceita',async()=>{
 assert.deepEqual(await post(signed(Math.floor(Date.now()/1000))),{status:200,body:{ok:true}})
})
test('Cloud Cakto: segredo do corpo só autentica em HTTPS e sem cabeçalhos',async()=>{
 assert.deepEqual(await post({},JSON.stringify({secret})),{status:200,body:{ok:true}})
 assert.deepEqual(await post({},JSON.stringify({secret:'invalid'})),{status:403,body:{error:'Credencial inválida.'}})
 const response=await worker.fetch(new Request('http://agenda.example/api/cakto',{method:'POST',body:JSON.stringify({secret})}),env)
 assert.equal(response.status,403)
 assert.deepEqual(await response.json(),{error:'Credencial ausente.'})
})