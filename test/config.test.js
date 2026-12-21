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
  for(const host of ['id-preview--c64056e3-5bb8-433c-a1be-6b6c8f8af450.lovable.app','preview--c64056e3-5bb8-433c-a1be-6b6c8f8af450.lovable.app','oi-creation-club.lovable.app'])assert.equal(api(host),endpoint)
  assert.equal(api('localhost',true),endpoint)
})
test('Execução local comum mantém API local',()=>{
  for(const host of ['localhost','127.0.0.1','outro.lovable.app','example.com'])assert.equal(api(host),'')
})