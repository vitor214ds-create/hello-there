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
 assert.doesNotMatch(app.innerHTML,/data-act="sample"|demo=1|simular|exemplo/);assert.match(app.innerHTML,/id="chairs"/)
 vm.runInContext("panel={slug:'teste',bill:{active:false},day:'2026-12-21',visits:[],d:{...example,plan:0}};tab='whatsapp';dashboard()",ctx)
 assert.doesNotMatch(app.innerHTML,/wa.me|Copiar mensagem/)
 vm.runInContext("panel.bill.active=true;tab='whatsapp';panel.publicUrl='https://publica.example';dashboard()",ctx)
 assert.match(app.innerHTML,/https:\/\/publica.example\/a\/teste/)
})
test('Após o expediente a agenda pula o domingo e abre na segunda',async()=>{
 const {ctx,click}=render(src,'/exemplo')
 vm.runInContext("demo=false;shop.today=book.day='2026-12-19';shop.d.close=1080;Date.now=()=>Date.parse('2026-12-19T21:10:00Z');request=async()=>({slots:[540]})",ctx)
 await click('service','0')
 await click('staff','p1')
 assert.equal(vm.runInContext('book.day',ctx),'2026-12-21')
})
test('Teste e contratação aparecem somente com a autorização do servidor',()=>{
 const {ctx}=render(src,'/')
 vm.runInContext("panel={bill:{active:false,state:'pending'},d:{plan:1}}",ctx)
 const card=()=>vm.runInContext('subscriptionCard()',ctx)
 assert.doesNotMatch(card(),/Iniciar 7 dias/)
 vm.runInContext("panel.bill.url='https://pay.cakto.com.br/oferta'",ctx)
 assert.match(card(),/Autorizar cartão ou Pix Automático/)
 vm.runInContext("Object.assign(panel.bill,{active:true,linked:true,state:'trial',validUntil:Date.now()+604800000})",ctx)
 assert.match(card(),/Gerenciar ou cancelar/)
 assert.doesNotMatch(card(),/Iniciar 7 dias/)
 vm.runInContext('panel.bill.linked=false',ctx)
 assert.match(card(),/sem cobrança automática/)
})
test('Cancelamento sem código não oferece confirmação',()=>{
 assert.match(render(src,'/cancelar').app.innerHTML,/Link incompleto/)
})
test('Painel de exemplo isolado, semanas, filtros e resumo financeiro',async()=>{
 const {ctx,app,click}=render(src,'/')
 vm.runInContext("request=()=>{throw Error('Sem rede')};showSample()",ctx)
 assert.match(app.innerHTML,/Lucas Silva/)
 assert.match(app.innerHTML,/2 de 6 concluídos/)
 assert.match(app.innerHTML,/75,00/)
 assert.match(app.innerHTML,/205,00/)
 assert.doesNotMatch(app.innerHTML,/wa.me|data-act="done"|data-act="cancel"/)
 await click('phase','blocked')
 assert.equal((app.innerHTML.match(/<article/g)||[]).length,1)
 await click('move','7')
 assert.match(app.innerHTML,/Nenhum horário/)
 await click('today')
 await click('phase','all')
 vm.runInContext("filter='p1';showSample()",ctx)
 assert.match(app.innerHTML,/1 de 3 concluídos/)
 assert.doesNotMatch(app.innerHTML,/Arthur Reis/)
})
test('Painel profissional atualiza e preserva edição e privacidade',async()=>{
 const {ctx,app}=render(src,'/')
 vm.runInContext(`panel=samplePanel();panel.visits=[];panel.publicUrl='https://teste.example';panel.slug='loja';window.scrollTo=()=>{};dashboard()
 request=async()=>({...panel,visits:[{id:'a',status:'booked',name:'Rafa & Cia',phone:'11999999999',staff:'Léo',service:'Corte',barber:'p1',start:600,end:645,price:4500}]})
 notify=()=>{};modal.open=true`,ctx)
 await vm.runInContext('pollAgenda()',ctx)
 assert.doesNotMatch(app.innerHTML,/wa.me/)
 await vm.runInContext('modal.open=false;pollAgenda()',ctx)
 assert.match(app.innerHTML,/wa.me\/5511999999999\?text=/)
 assert.match(app.innerHTML,/Rafa &#38; Cia/)
 assert.match(app.innerHTML,/data-act="done"/)
 vm.runInContext("panel.visits[0].status='done';dashboard()",ctx)
 assert.doesNotMatch(app.innerHTML,/wa.me/)
})
test('Taxas e indisponibilidade do checkout são explícitas nos três planos',()=>{
 const {ctx,app}=render(src,'/')
 for(const v of ['30,89','50,89','80,89'])assert.ok(app.innerHTML.includes(v))
 assert.match(app.innerHTML,/zero a pagar hoje/)
 const status=vm.runInContext("panel={bill:{active:false,state:'pending',url:null},d:{plan:2}};subscriptionCard()",ctx)
 assert.match(status,/temporariamente indisponível/)
 assert.doesNotMatch(status,/pay\.cakto/)
})
test('Painel em Planos reconhece confirmação do servidor sem perder a sessão',async()=>{
 const {ctx,app}=render(src,'/')
 vm.runInContext(`panel=samplePanel();panel.bill={state:'pending',active:false,url:'https://pay.cakto.com.br/example'};tab='plans';window.scrollTo=()=>{};notify=()=>{};dashboard()
 request=async()=>({...panel,bill:{state:'trial',active:true,linked:true,validUntil:Date.now()+604800000}})`,ctx)
 assert.match(app.innerHTML,/Autorizar cartão ou Pix Automático/)
 await vm.runInContext('pollAgenda()',ctx)
 assert.match(app.innerHTML,/Minha agenda/)
 assert.doesNotMatch(app.innerHTML,/Autorizar cartão ou Pix Automático/)
})
test('Painel suspenso só disponibiliza a assinatura, sem dados dos clientes',()=>{
 const {ctx,app}=render(src,'/')
 vm.runInContext("panel=samplePanel();panel.bill={active:false,linked:true,state:'overdue'};dashboard()",ctx)
 assert.match(app.innerHTML,/Acesso suspenso/)
 assert.doesNotMatch(app.innerHTML,/Lucas Silva|Minha agenda|data-act="block"/)
})
test('Cadastro informa recorrência e exige consentimento sem coletar dados bancários',()=>{
 const {app}=render(src,'/criar')
 assert.match(app.innerHTML,/required name="recurring"/)
 assert.match(app.innerHTML,/Pix Automático/)
 assert.doesNotMatch(app.innerHTML,/name="(cvv|card|token)"/)
})
test('Links antigos no ambiente principal saem da simulação',()=>{
 for(const [path,search,dest] of [['/simular','','/#planos'],['/exemplo','','/#como'],['/painel','?demo=1','/painel']]){
 const {ctx,app}=render(src.replace("const cloudBase=typeof window==='undefined'?'':window.ZB_API","const cloudBase='https://api.example';location.search='"+search+"';location.replace=url=>location.dest=url"),path)
 assert.equal(ctx.location.dest,dest)
 assert.doesNotMatch(app.innerHTML,/Simular|Lucas Silva/)
 }
})
test('A recomendação considera simultaneamente equipe e número de serviços',()=>{
 const {ctx}=render(src,'/')
 for(const [n,level,plan] of [[1,0,'Solo'],[1,1,'Equipe'],[4,0,'Equipe'],[1,2,'Gestão'],[5,0,'Gestão']])
 assert.ok(vm.runInContext('recommend('+n+','+level+')',ctx).includes(plan))
})

test('Conta paga ou em teste autorizado nunca exibe checkout, mesmo com link residual',()=>{
 const {ctx}=render(src,'/')
 for(const state of ['trial','active','cancelled']){
 const card=vm.runInContext("panel={d:{plan:0},bill:{active:true,state:'"+state+"',linked:true,validUntil:Date.now()+3600000,url:'https://pay.cakto.com.br/test'}};subscriptionCard()",ctx)
 assert.doesNotMatch(card,/pay\.cakto|Finalizar cadastro|incompleto|Autorizar cartão/)
 if(state==='active')assert.match(card,/Pagamento confirmado/)
 }
})
test('Falha de consulta impede segunda tentativa de compra e mantém mensagem neutra',async()=>{
 const {ctx,elements}=render(src,'/')
 await vm.runInContext("request=async()=>{throw Error('rede')};checkPayment()",ctx)
 assert.equal(elements['#resume'].hidden,true)
 assert.match(elements['#progress'].textContent,/sem refazer o pagamento/)
})

test('Quando a confirmação chega, a verificação entra no painel sem abrir outro checkout',async()=>{
 const {ctx,elements}=render(src,'/')
 await vm.runInContext("clearInterval=()=>{};location.replace=value=>location.dest=value;request=async()=>({slug:'loja'});checkPayment()",ctx)
 assert.equal(ctx.location.dest,'/painel')
 assert.equal(elements['#progress'].textContent,undefined)
})
test('Uma resposta sem estado conhecido não inicia cadastro ou cobrança',async()=>{
 const {ctx,app}=render(src,'/entrar')
 await assert.rejects(vm.runInContext("request=async()=>({});identify()",ctx),/confirmar sua assinatura/)
 assert.doesNotMatch(app.innerHTML,/pay\.cakto|id="register"/)
})
