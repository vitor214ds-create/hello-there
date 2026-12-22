import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import {readFileSync} from 'node:fs'

const source=readFileSync('public/config.js','utf8')
function api(hostname,preview=false){
  const window={location:{hostname},ZB_LOVABLE_PREVIEW:preview}
  vm.runInNewContext(source,{window})
  return window.ZB_API
}
test('API Cloud habilitada apenas no ambiente Lovable',()=>{
  const endpoint='https://c--927092b6-7605-47b5-a76a-ac445c4aa0d2-prod.lovable.cloud/functions/v1/agenda'
  for(const host of ['id-preview--c64056e3-5bb8-433c-a1be-6b6c8f8af450.lovable.app','preview--c64056e3-5bb8-433c-a1be-6b6c8f8af450.lovable.app','zbarberplus.lovable.app'])assert.equal(api(host),endpoint)
  assert.equal(api('localhost',true),endpoint)
})
test('Execução local comum mantém API local',()=>{
  for(const host of ['localhost','127.0.0.1','outro.lovable.app','example.com'])assert.equal(api(host),'')
})
test('Iframe exato usa Cloud sem liberar outros hosts lovableproject.com',()=>{
  const host='c64056e3-5bb8-433c-a1be-6b6c8f8af450.lovableproject.com'
  assert.equal(api(host),'https://c--927092b6-7605-47b5-a76a-ac445c4aa0d2-prod.lovable.cloud/functions/v1/agenda')
  for(const other of ['outro.lovableproject.com',host+'.example.com'])assert.equal(api(other),'')
})
test('Origem exata do iframe e origens anteriores passam pela validação Cloud',async()=>{
  let handler
  const source=readFileSync('supabase/functions/agenda/index.ts','utf8').replace(/^import .*$/gm,'')
  vm.runInNewContext(source,{
    Deno:{env:{get:()=>undefined},serve:fn=>{handler=fn}},
    postgres:()=>({unsafe(){throw Error('Database must not be accessed')}}),
    Response,Request,Headers,URL,
    worker:{fetch:async()=>Response.json({error:'Sessão ausente'},{status:401})}
  })
  for(const origin of [
    'https://zbarberplus.lovable.app',
    'https://c64056e3-5bb8-433c-a1be-6b6c8f8af450.lovableproject.com',
    'https://id-preview--c64056e3-5bb8-433c-a1be-6b6c8f8af450.lovable.app',
    'https://preview--c64056e3-5bb8-433c-a1be-6b6c8f8af450.lovable.app'
  ]){
    const response=await handler(new Request('https://api.example/functions/v1/agenda/panel',{headers:{Origin:origin}}))
    assert.equal(response.status,401)
    assert.equal(response.headers.get('Access-Control-Allow-Origin'),origin)
    assert.deepEqual(await response.json(),{error:'Sessão ausente'})
  }
  const response=await handler(new Request('https://api.example/functions/v1/agenda/panel',{headers:{Origin:'https://outro.lovableproject.com'}}))
  assert.equal(response.status,403)
  assert.deepEqual(await response.json(),{error:'Origem inválida'})
})
