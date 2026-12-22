import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import {readFileSync} from 'node:fs'

function render(source,pathname){
 const elements={},events={}
 const document={
 querySelector:id=>elements[id]??={innerHTML:''},
 addEventListener:(type,fn)=>(events[type]??=[]).push(fn)
 }
 const ctx=vm.createContext({document,location:{pathname,hash:''},window:{addEventListener(){}},URLSearchParams,FormData,console})
 vm.runInContext(source,ctx)
 return {ctx,app:elements['#app'],elements,click:(act,v)=>events.click[0]({target:{closest:()=>({dataset:{act,v}})}})}
}
const src=readFileSync('public/app.js','utf8')
test('Interface de cadastro e acesso',()=>{
 assert.match(render(src,'/criar').app.innerHTML,/id="register"/)
 assert.match(render(src,'/entrar').app.innerHTML,/id="login"/)
 assert.match(render(src,'/').app.innerHTML,/Gestão/)
})
test('Fluxo de quatro etapas da simulação',async()=>{
 const {app,click,elements}=render(src,'/exemplo')
 assert.match(app.innerHTML,/Escolha o serviço/)
 await click('service','0')
 assert.match(app.innerHTML,/Quem vai atender/)
 await click('staff','p1')
 assert.match(elements['#slots'].innerHTML,/09:00/)
 await click('time','540')
 assert.match(app.innerHTML,/Simular reserva/)
 assert.doesNotMatch(app.innerHTML,/name="phone"/)
})
test('Painel, equipe e opções de integração',()=>{
 const {ctx,app}=render(src,'/')
 vm.runInContext(`panel={slug:'teste',day:'2026-12-21',visits:[],d:{...example,plan:2,open:540,close:1080}};dashboard()`,ctx)
 assert.match(app.innerHTML,/Minha agenda/)
 for(const [name,text] of [['whatsapp','Copiar mensagem'],['settings','Abertura'],['plans','Plano atual']]){
 vm.runInContext(`tab='${name}';dashboard()`,ctx)
 assert.ok(app.innerHTML.includes(text))
 }
})

test('Simulação de mensalidades sem acesso à rede',async()=>{
 const {app,click}=render(src,'/simular')
 for(const [i,price] of ['29,90','49,90','79,90'].entries()){
 await click('simulate',String(i))
 assert.ok(app.innerHTML.includes(price))
 await click('approved',String(i))
 assert.match(app.innerHTML,/aprovado na simulação/)
 await click('refused',String(i))
 assert.match(app.innerHTML,/recusado na simulação/)
 }
})

test('Página comercial e controle de link inativo',()=>{
 const {ctx,app}=render(src,'/')
 assert.match(app.innerHTML,/id="chats"/)
 assert.match(app.innerHTML,/data-act="sample"/)
 vm.runInContext("panel={slug:'teste',bill:{active:false},day:'2026-12-21',visits:[],d:{...example,plan:0}};tab='whatsapp';dashboard()",ctx)
 assert.doesNotMatch(app.innerHTML,/wa.me|Copiar mensagem/)
 vm.runInContext("panel.bill.active=true;panel.publicUrl='https://publica.example';dashboard()",ctx)
 assert.match(app.innerHTML,/https:\/\/publica.example\/a\/teste/)
})
test('Após o expediente a agenda pula o domingo e abre na segunda',async()=>{
 const {ctx,click}=render(src,'/exemplo')
 vm.runInContext("demo=false;shop.today=book.day='2026-12-19';shop.d.close=1080;Date.now=()=>Date.parse('2026-12-19T21:10:00Z');request=async()=>({slots:[540]})",ctx)
 await click('service','0')
 await click('staff','p1')
 assert.equal(vm.runInContext('book.day',ctx),'2026-12-21')
})
