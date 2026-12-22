
// Personal prototype. No connection to production, customers or payment providers.
const storeKey='zb-sample-v1'
const today=new Date(Date.now()-10800000).toISOString().slice(0,10)
let slots=[]
try{slots=JSON.parse(sessionStorage.getItem(storeKey)||'[]')}catch{}
function privacy(){pop('Demonstração local','<p>Nenhum dado é enviado à barbearia. Os exemplos ficam nesta aba até você fechá-la. Nenhum pagamento será processado.</p>')}
const nav=`<nav>${brand}${link('/painel','Painel de teste','outline')}</nav>`
function home(){
 app.innerHTML=`<div class="sales"><header class="canopy"><div class="wrap">${nav}
 <section class="showcase"><div class="pitch"><div class="overline">Protótipo · dados fictícios</div>
 <h1>O cliente agenda.<br><em>Você continua<br>o corte.</em></h1>
 <p>Experimente a agenda de uma barbearia fictícia. Escolha um serviço e um horário para ver como a reserva aparece no painel.</p>
 <div class="row">${link('/exemplo','Simular reserva '+icon('arrow'),'mint')}${link('/simular','Simular pagamento','outline')}</div>
 <small>Sem cadastro, reservas reais ou cobranças.</small></div>
 <aside class="sample"><div class="between"><b>${icon('calendar')} Corte + barba</b><small>60 min</small></div>
 <p>Experimente um horário para o próximo dia de atendimento.</p><div class="trytimes">${[540,840,945].map(n=>btn('quick',time(n),'',n)).join('')}</div><div id="sampleResult">${icon('clock')} Exemplo com Rafa</div></aside></section></div></header>
 <section class="wrap flow"><div class="overline">Agenda de exemplo</div><h2>Do serviço ao horário marcado</h2><div class="grid">${example.services.map((s,i)=>`<article><div class="between"><span>${icon('calendar')}</span>${s.duration} min</div><h3>${s.name}</h3>${btn('service',price(s.price)+' '+icon('arrow'),'light',i)}</article>`).join('')}</div>
 <div class="estimate"><div><div class="overline">Simulador</div><h2>Quanto tempo vai para a agenda?</h2><p>Experimente uma rotina de 22 dias de trabalho por mês.</p></div>
 <div class="stack"><label>Conversas por dia <output id="nLabel">12</output><input type="range" min="1" max="50" value="12" id="chats"></label><label>Minutos por conversa <output id="mLabel">3</output><input type="range" min="1" max="12" value="3" id="mins"></label><div class="sum" id="sum">13 h 12 min</div><small>por mês em mensagens de agendamento</small></div></div></section></div>`
}
function overview(){
 const list=slots.map((s,i)=>`<div class="card stack"><b>${x(s.title)}</b><span>${x(s.staff)} · ${x(s.day)} · ${x(s.at)}</span>${btn('clearOne','Cancelar simulação','light',i)}</div>`).join('')
 entry(`<span class="tag">Demonstração · só nesta aba</span><h2>Minha agenda</h2>${list||'<p>Simule uma reserva para vê-la aqui.</p>'}${link('/exemplo','Simular reserva')}${link('/simular','Simular pagamento','light')}`)
}
const persist=()=>{try{sessionStorage.setItem(storeKey,JSON.stringify(slots))}catch{}}
const free=m=>!slots.some(r=>r.day===book.day&&r.staffId===book.barber&&m<r.end&&m+example.services[book.service].duration>r.start)
async function draw(){
 await booking()
 if(step===2){
 for(const b of document.querySelectorAll('[data-act="time"]'))if(!free(+b.dataset.v))b.remove()
 if(!document.querySelector('[data-act="time"]'))$('#slots').textContent='Sem horários livres. Escolha outra data.'
 }
 window.scrollTo(0,0)
}
document.addEventListener('click',e=>{
 const el=e.target.closest('[data-act]')
 if(!el)return
 const {act,v}=el.dataset
 switch(act){
 case 'privacy':return privacy()
 case 'close':return modal.close()
 case 'simulate':return simulate(+v)
 case 'approved':case 'refused':return simulate(+v,act)
 case 'clearOne':slots.splice(+v,1);persist();return overview()
 case 'quick':book.service=2;book.barber='p1';book.start=+v;step=free(+v)?3:2;break
 case 'back':step--;break
 case 'service':book.service=+v;step=1;break
 case 'staff':book.barber=v;step=2;break
 case 'time':book.start=+v;step=3;break
 case 'day':book.day=v;break
 default:return
 }
 draw()
})
document.addEventListener('change',e=>{if(e.target.id==='date'&&e.target.value&&e.target.validity.valid){book.day=e.target.value;draw()}})
document.addEventListener('submit',e=>{
 e.preventDefault()
 if(e.target.id!=='book'||step!==3||!free(book.start))return
 const service=example.services[book.service]
 slots.push({day:book.day,staffId:book.barber,staff:example.team.find(t=>t.id===book.barber).name,title:service.name,start:book.start,end:book.start+service.duration,at:time(book.start)})
 persist()
 overview()
})
demo=true
shop={d:example,today}
book.day=add(today,1)
if(new Date(book.day).getUTCDay()===0)book.day=add(today,2)
const path=location.pathname.replace(/\/$/,'')
if(path==='/exemplo'||path.startsWith('/a/'))draw()
else if(path==='/simular')simulate()
else if(path)overview()
else home()

