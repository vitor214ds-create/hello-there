
const $=s=>document.querySelector(s), app=$('#app'),modal=$('#modal')
const x=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
const price=n=>(n/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'})
const pad=n=>String(n).padStart(2,'0'),time=n=>pad(Math.floor(n/60))+':'+pad(n%60)
const minutes=s=>Number(s.split(':')[0])*60+Number(s.split(':')[1])
const add=(day,n)=>new Date(Date.parse(day)+n*86400000).toISOString().slice(0,10)
const fmt=(d,o={weekday:'short',day:'numeric',month:'short'})=>new Date(d+'T12:00Z').toLocaleDateString('pt-BR',{...o,timeZone:'UTC'})
const icons={arrow:'M4 12h16m-7-7 7 7-7 7',back:'M20 12H4m7 7-7-7 7-7',check:'M4 12l5 5L20 6',calendar:'M3 5h18v16H3zM7 3v4m10-4v4M3 10h18M8 15h3',chat:'M20 15a8 8 0 1 0-15 1l-2 5 6-1a8 8 0 0 0 11-5M9 10h6m-6 4h3',team:'M12 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0M1 21a7 7 0 0 1 14 0M16 4q7 4 0 8m1 3q5 0 5 6',copy:'M8 8h13v13H8zM4 16H3V3h13v1',edit:'M3 21l5-1L21 7l-4-4L4 16zM14 6l4 4',plus:'M12 4v16M4 12h16',clock:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2'}
const icon=k=>`<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round"><path d="${icons[k]}"/></svg>`
const brand='<a class="brand" href="/"><img src="/mark.svg" alt="">ZBarberPlus</a>'
const btn=(act,label,cls='light',v='')=>`<button type="button" class="${cls}" data-act="${act}" data-v="${x(v)}">${label}</button>`
const link=(url,text,cls='dark')=>`<a class="btn ${cls}" href="${x(url)}">${text}</a>`
const inp=(label,name,value='',attrs='required')=>`<label>${label}<input name="${name}" value="${x(value)}" ${attrs}></label>`
const submit=label=>`<div class="error" role="alert"></div><button class="dark wide">${label} ${icon('arrow')}</button>`
const fees=[2990,4990,7990]
const plans=['Solo','Equipe','Gestão']
const serviceFee=99
const checkoutSummary=i=>'Total exibido na Cakto de '+price(fees[i]+serviceFee)+' com a taxa de '+price(serviceFee)+'.'
function cards(change=false){
 return `<div class="grid">${plans.map((name,i)=>`<div class="card ${i===1?'dark':''}"><h3>${name}</h3><div class="big">${price(fees[i])} <small>/ mês</small></div><small>${checkoutSummary(i)}</small><div class="features">${[
 ['1 profissional','Até 5 serviços','Agenda e bloqueios','Resposta via WhatsApp¹'],
 ['Até 4 profissionais','Até 15 serviços','Tudo do Solo','Filtro por profissional'],
 ['Até 12 profissionais','Até 40 serviços','Tudo do Equipe','Receita e volume mensais']
 ][i].map(a=>`<div>${icon('check')} ${a}</div>`).join('')}</div>${change?(panel.d.plan===i?'<b>Plano atual</b>':''):link('/criar?plano='+i,'Configurar '+name,i===1?'mint wide':'light wide')}</div>`).join('')}</div>
 <p class="gap">¹ A resposta automática depende da conexão com a API oficial da Meta. As regras e tarifas do WhatsApp são independentes da mensalidade.</p>`
}
let timer,revision=0,panel,shop,slug,book={},step=0,tab='agenda',filter='',demo=false
function notify(m){$('#flash').textContent=m;clearTimeout(timer);timer=setTimeout(()=>$('#flash').textContent='',4200)}
function fail(err,container=app){let e=container.querySelector('.error');if(!e)return notify(err.message);e.textContent=err.message;e.scrollIntoView({block:'nearest'})}
const cloudBase=typeof window==='undefined'?'':window.ZB_API
async function request(path,body){
 if(cloudBase){
 const headers={'Content-Type':'application/json','X-ZB':sessionStorage.getItem('zb')||''}
 const r=await fetch(cloudBase+'/'+path,{method:body?'POST':'GET',headers,body:body?JSON.stringify(body):undefined})
 if(r.headers.has('X-ZB'))sessionStorage.setItem('zb',r.headers.get('X-ZB'))
 const data=await r.json().catch(()=>{throw Error('Não foi possível conectar ao servidor. Tente novamente.')})
 if(!r.ok){let e=new Error(data.error||'Serviço indisponível.');e.status=r.status;throw e}
 return data
 }
 const r=await fetch('/api/'+path,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})
 if(!r.headers.get('content-type')?.includes('application/json'))throw Error('Servidor indisponível. Esta tela precisa da API da agenda.')
 const data=await r.json().catch(()=>{throw Error('Não foi possível conectar ao servidor. Tente novamente.')})
 if(!r.ok){let e=new Error(data.error);e.status=r.status;throw e}
 return data
}

function recommend(n,level){
 const i=Math.max(n>4?2:n>1?1:0,level)
 return '<strong>'+plans[i]+' · '+price(fees[i])+'/mês</strong><p>'+checkoutSummary(i)+'</p>'+link('#planos','Comparar planos','dark wide')
}
function home(){
 app.innerHTML=`<div class="sales">
 <header class="canopy"><div class="wrap"><nav>${brand}<div class="row desktop"><a href="#como">Como funciona</a><a href="#planos">Planos</a><a href="#duvidas">Dúvidas</a></div>${link('/painel','Entrar '+icon('arrow'),'outline')}</nav>
 <section class="showcase"><div class="pitch"><div class="overline">Agenda online para barbearias</div>
 <h1>O cliente agenda.<br><em>Você continua<br>o corte.</em></h1>
 <p>Chega de parar o atendimento para responder “tem horário hoje?”. Envie um link pelo WhatsApp e deixe o cliente escolher o serviço, o barbeiro e a hora.</p>
 <div class="row">${link('#planos','Escolher meu plano '+icon('arrow'),'mint')}${link('/painel','Entrar no painel','outline')}</div>
 <small>Planos desde ${price(fees[0])}/mês + taxa da Cakto · Funciona no celular e no computador</small></div>
 <aside class="sample stack"><b>${icon('team')} Qual plano cabe na sua rotina?</b>
 <label>Profissionais <select id="chairs">${Array.from({length:12},(_,i)=>'<option>'+(i+1)+'</option>').join('')}</select></label>
 <label>Serviços no catálogo<select id="catalog"><option value="0">Até 5</option><option value="1">6 a 15</option><option value="2">16 a 40</option></select></label>
 <div id="pick" aria-live="polite">${recommend(1,0)}</div></aside></section></div></header>
  <section class="wrap flow" id="como"><div class="overline">Do WhatsApp à cadeira</div><h2>Uma conversa mais curta.<br>Uma agenda mais clara.</h2>
 <div class="grid">${[['chat','Envie só um link','Use a saudação do WhatsApp Business ou configure a API da Meta para responder automaticamente.'],['calendar','O cliente escolhe','O link mostra horários que comportam o serviço inteiro. O cliente reserva sem instalar outro aplicativo.'],['team','Acompanhe o dia','Veja quem chega em seguida, bloqueie a pausa do almoço e acompanhe o valor dos serviços concluídos.']].map(([i,h,p],j)=>`<article><div class="between"><span>${icon(i)}</span>0${j+1}</div><h3>${h}</h3><p>${p}</p></article>`).join('')}</div>
 <div class="routine"><div><div class="overline">No painel do barbeiro</div><h2>Do primeiro corte ao fechamento.</h2><p>Abra a agenda no navegador do celular ou do computador. Veja o próximo cliente, o serviço, a duração e o valor combinado.</p>${link('/painel','Acessar minha agenda '+icon('arrow'),'dark')}</div>
 <div class="stack">${[['clock','Antes de abrir','Cadastre preços e durações em intervalos de 15 minutos. Defina os dias de trabalho e bloqueie horários para almoço ou compromissos.'],['calendar','Entre um cliente e outro','Consulte a semana, filtre a equipe e abra a conversa pelo WhatsApp. Uma reserva cancelada devolve o horário à agenda.'],['check','No fim do dia','Marque os serviços concluídos e confira os valores do dia. No Gestão, acompanhe também a quantidade de atendimentos e a receita do mês.']].map(([i,h,t])=>`<div><b>${icon(i)} ${h}</b><p>${t}</p></div>`).join('')}</div></div>
 <div class="estimate"><div><div class="overline">Faça a conta</div><h2>Quanto tempo você passa marcando horários?</h2><p>Estime o tempo mensal gasto com mensagens de agendamento. Ajuste os controles à sua rotina.</p><small>Estimativa para 22 dias de trabalho. A economia real depende do uso.</small></div>
 <div class="stack"><label>Conversas por dia <output id="nLabel">12</output><input type="range" min="1" max="50" value="12" id="chats"></label><label>Minutos por conversa <output id="mLabel">3</output><input type="range" min="1" max="12" value="3" id="mins"></label><div class="sum" id="sum" aria-live="polite">13 h 12 min</div><small>por mês respondendo sobre horários</small></div></div></section>
 <section class="wrap plans" id="planos"><div class="overline">Assinaturas mensais</div><h2>Quantas cadeiras tem a sua barbearia?</h2><p>Escolha seu plano. Para iniciar os 7 dias, autorize a assinatura com cartão de crédito ou Pix Automático na Cakto. A agenda só é liberada após a confirmação.</p>${cards()}
 <div class="info" id="availability" role="status">A contratação depende da confirmação da data de cobrança pela Cakto. Consulte a disponibilidade antes de assinar.</div></section>
  <section class="wrap faq" id="duvidas"><h2>Antes de começar</h2>${[
 ['Posso usar meu WhatsApp Business?','Sim. Copie a mensagem pronta para a saudação do aplicativo. Para respostas automáticas pelo sistema, é necessário conectar um número habilitado na Cloud API da Meta.'],
 ['O que acontece se duas pessoas escolherem o mesmo horário?','A primeira reserva confirmada ocupa a cadeira. A segunda pessoa recebe a agenda atualizada para escolher outro horário.'],
 ['Meu cliente precisa criar uma conta?','Não. Ele confirma o nome e o celular e recebe na tela um link privado para cancelar antes da hora marcada. O serviço é pago na barbearia.'],
 ['Quando começa a cobrança?','O teste de 7 dias depende da confirmação do cartão ou do Pix Automático pela Cakto. Quando a contratação estiver disponível, confira se a tela indica zero a pagar hoje e a data da primeira cobrança. Se o valor aparecer para pagamento imediato, não prossiga. Após 7 dias, a Cakto tenta a primeira cobrança e repete o pagamento a cada 30 dias até o cancelamento. Sem confirmação de pagamento, a agenda fica suspensa.'],
 ['Como cancelo a assinatura?','Abra Planos no painel e selecione Gerenciar ou cancelar. Use o e-mail da compra no portal da Cakto. Para evitar a primeira cobrança, cancele antes de terminar o teste.'],
 ['Como entro de outro aparelho?','Use a mesma conta em todos os aparelhos. Durante a transição para o Google, barbearias antigas podem usar o acesso anterior. O link /a/ da barbearia é público e serve para os clientes reservarem.'],
 ['Como configurar uma nova barbearia?','Quando as ativações estiverem abertas, escolha o plano, entre com o Google e informe o nome e o endereço da agenda. Autorize o cartão ou o Pix Automático na Cakto. Ao receber a confirmação, o sistema cria a conta. Volte à aba de cadastro para entrar e ajustar serviços, horários e equipe.'],
 ['O que acontece se a cobrança falhar?','Ao terminar o período autorizado, o acesso e as novas reservas ficam suspensos até a confirmação do pagamento. Entre no painel para consultar a assinatura.']
  ].map(([q,a])=>`<details><summary>${q}</summary><p>${a}</p></details>`).join('')}
 <div class="finalcall between"><h2>Ficou com alguma dúvida?</h2>${link('https://ig.me/m/zbarberplus','Falar pelo Instagram '+icon('arrow'),'dark')}</div></section>
 <footer class="wrap between">${brand}<a href="https://www.instagram.com/zbarberplus/">@zbarberplus ↗</a><a href="/privacidade">Privacidade</a></footer></div>`
 if(cloudBase)request('enrollment').then(state=>{
 const box=$('#availability')
 if(box)box.textContent=state.available&&state.flow==='google-v1'&&state.googleClientId?'Novas assinaturas disponíveis. Entre com o Google e conclua a autorização na Cakto.':'Novas ativações pausadas até a confirmação da data da primeira cobrança. Clientes atuais podem acessar o painel.'
 }).catch(()=>{if($('#availability'))$('#availability').textContent='Não foi possível consultar novas ativações. Tente novamente em alguns minutos.'})
 if(['#planos','#como','#duvidas'].includes(location.hash))$(location.hash)?.scrollIntoView()
}

function entry(html){app.innerHTML=`<div class="wrap"><nav>${brand}${link('/','Início','light')}</nav><section class="entry stack">${html}</section></div>`}
let googleCredential='',signedEmail='',pendingTimer,checkingPayment=false
const oldAccess=()=>`<details><summary>Já usava a versão anterior?</summary><form id="login" class="stack gap">${inp('Chave anterior','key','','type="password" required autocomplete="current-password"')}${submit('Entrar com acesso anterior')}</form></details>`
const migrateAccess=()=>`<details><summary>Vincular uma barbearia antiga</summary><form id="migrate" class="stack gap"><p>Confirme a chave antiga uma única vez. A agenda e a assinatura ficarão vinculadas a ${x(signedEmail)}. A chave e as sessões antigas deixarão de funcionar.</p>${inp('Chave anterior','key','','type="password" required autocomplete="current-password"')}${submit('Vincular ao meu Google')}</form></details>`
// Isolated acceptance check. No production cookies, existing sessions or subscriptions are touched.
async function validateGoogle(credential){
 const endpoint='https://sxawxvopezkaohlgjbon.supabase.co/functions/v1/agenda/'
 const r=await fetch(endpoint+(credential?'google':'enrollment'),{credentials:'omit',cache:'no-store',...(credential?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({credential})}:{})})
 const info=await r.json()
 if(!r.ok)throw Error('O servidor não conseguiu confirmar o login. Tente novamente.')
 if(!credential)return googleEntry(info,false,true)
 if(!info.slug&&!['new','pending','expired'].includes(info.state))throw Error('Resposta inesperada.')
 entry('<h2>Login Google confirmado</h2><p>O servidor de validação reconheceu a conta. Nenhuma barbearia foi criada ou alterada e nenhuma cobrança foi solicitada.</p>'+link('/entrar','Voltar ao site'))
}
async function googleEntry(config,create,validation=false){
 const i=Number(new URLSearchParams(location.search).get('plano')||0)
 const available=config.flow==='google-v1'&&config.googleClientId
 entry(`<span class="tag">${create?x(plans[i]||plans[0])+' · '+price(fees[i]||fees[0])+'/mês':'Área do barbeiro'}</span>
 <h2>${validation?'Validar login Google':create?'Crie sua agenda':'Acessar painel'}</h2>
 ${validation?'<p>Ambiente separado do ZBarberPlus no Supabase. Confirme sua identidade sem criar agenda ou autorizar cobranças.</p><div id="googleButton"></div>':available?'<p>Use a mesma conta Google em todos os aparelhos. Vamos consultar sua assinatura antes de oferecer um novo cadastro.</p><div id="googleButton"></div>':'<p>O login Google está em configuração. Se você já usa a agenda, mantenha seu acesso anterior por enquanto.</p>'}
 <div role="alert" class="error"></div>
 ${create&&(!available||!config.available)?'<strong>Novas ativações pausadas</strong><p>A primeira cobrança após os sete dias ainda está em validação. Nenhum pagamento foi solicitado.</p>':''}
 ${validation?'':oldAccess()}${link('https://ig.me/m/zbarberplus','Preciso de ajuda','light')}`)
 if(!available)return
 const script=document.createElement('script')
 script.src='https://accounts.google.com/gsi/client'
 script.referrerPolicy='strict-origin-when-cross-origin'
 script.onerror=()=>fail(Error('Não foi possível carregar o Google. Atualize a página.'))
 script.onload=()=>{
 const id=window.google.accounts.id
 id.initialize({client_id:config.googleClientId,auto_select:false,callback:async result=>{
 if(validation){try{await validateGoogle(result.credential)}catch(e){fail(e)}return}
 sessionStorage.removeItem('zb')
 googleCredential=result.credential
 try{await identify()}catch(e){fail(e)}
 }})
 id.renderButton($('#googleButton'),{type:'standard',theme:'outline',size:'large',text:'continue_with',locale:'pt-BR'})
 }
 document.head.appendChild(script)
}
async function identify(){
 const result=await request('google',{credential:googleCredential})
 if(result.slug)return location.replace('/painel')
 if(!['pending','expired','new'].includes(result.state))throw Error('Não foi possível confirmar sua assinatura. Tente novamente sem refazer o pagamento.')
 signedEmail=result.email
 if(result.state==='pending')return waitingForPayment(result)
 if(result.state==='new'&&result.available)return auth(true)
 entry(`<h2>${result.state==='expired'?'Reserva expirada':'Conta Google verificada'}</h2><p>${x(signedEmail)}</p><p>Nenhuma assinatura localizada nesta conta. Se já autorizou, confira o Gmail usado na inscrição ou consulte o suporte antes de tentar novamente.</p>${result.state==='new'?'<p>Novas ativações temporariamente pausadas.</p>':''}${migrateAccess()}${link('/entrar','Trocar de conta')}${link('https://ig.me/m/zbarberplus','Falar com a equipe','light')}`)
}
function waitingForPayment(r){
 clearInterval(pendingTimer)
 const safe=r.url?.startsWith('https://pay.cakto.com.br/')
 entry(`<span class="tag">${x(plans[r.plan])}</span><h2 id="paymentTitle">Cadastro pendente</h2><p>${x(signedEmail)}</p>
 <p role="status" id="progress">Ainda não recebemos a confirmação. Se já autorizou, aguarde nesta tela. Não pague novamente.</p>
 <div class="error" role="alert"></div>${btn('checkPayment','Verificar autorização','dark')}
 ${safe?'<details id="resume"><summary>Ainda não autorizei a assinatura</summary><p>Para concluir o cadastro, autorize o cartão ou Pix Automático. Confira se há zero a pagar hoje e sete dias grátis. Se houver cobrança imediata, não prossiga.</p><a class="btn dark" id="checkout" target="_blank" rel="noopener noreferrer" href="'+x(r.url)+'">Finalizar cadastro na Cakto</a></details>':'<p>Novas autorizações pausadas.</p>'}
 ${link('/entrar','Trocar de conta','light')}${link('https://ig.me/m/zbarberplus','Preciso de ajuda','light')}`)
 if(safe)$('#checkout').addEventListener('click',()=>{$('#resume').open=false;$('#paymentTitle').textContent='Aguardando confirmação'})
 let ticks=0
 pendingTimer=setInterval(()=>{if(++ticks>=40)clearInterval(pendingTimer);if(!document.hidden)checkPayment()},12000)
 window.addEventListener('focus',checkPayment)
}
async function checkPayment(){
 if(checkingPayment||!$('#progress'))return
 checkingPayment=true
 try{
 const result=await request('google',{credential:googleCredential})
 if(result.slug){clearInterval(pendingTimer);return location.replace('/painel')}
 if(result.state!=='pending'||!result.url){if($('#resume'))$('#resume').hidden=true}
 $('#progress').textContent='Confirmação ainda não localizada. Se já autorizou, não repita o pagamento. Consulte a equipe se a espera continuar.'
 }catch(e){
 if($('#resume'))$('#resume').hidden=true
 $('#progress').textContent=e.status===401?'Entre novamente com sua conta Google.':'Não conseguimos consultar a assinatura. Tente verificar novamente, sem refazer o pagamento.'
 }finally{checkingPayment=false}
}

function auth(create){
 const selected=Number(new URLSearchParams(location.search).get('plano')||0)
 entry(create?`<h2>Crie sua agenda</h2><p>Reserve o link por 24 horas e autorize a assinatura na Cakto com cartão ou Pix Automático. O acesso só começa quando a Cakto confirmar a autorização.</p>
 ${signedEmail?'<strong>'+x(signedEmail)+'</strong>'+migrateAccess():''}
 <form id="register"  class="stack">${inp('Barbearia','name','','required minlength="2" maxlength="60" placeholder="Barbearia Central"')}${inp('Seu nome profissional','owner','','required minlength="2" maxlength="38"')}${inp('Link público · /a/','slug','','required minlength="3" maxlength="36" pattern="[a-z0-9]+(\\x2d[a-z0-9]+)*" placeholder="barbearia-central"')}
 <label>Plano mensal<select name="plan">${plans.map((n,i)=>`<option value="${i}" ${i===selected?'selected':''}>${n} · ${price(fees[i])}/mês</option>`).join('')}</select></label>
 <small id="signupCost">${checkoutSummary(plans[selected]?selected:0)} A renovação é a cada 30 dias. Reservar o link não contrata uma assinatura.</small>
 <label class="tick"><input type="checkbox" required name="recurring" value="yes">Entendi que, após 7 dias de teste, o plano será cobrado automaticamente a cada 30 dias. Posso cancelar antes do fim do teste para evitar a primeira cobrança.</label>
 ${submit('Continuar para a ativação')}</form>${link('/entrar','Trocar de conta','light')}`:
 `<h2>Acessar painel</h2><p>Cole a chave privada de 64 caracteres que você guardou. Se acabou de autorizar a assinatura, aguarde a confirmação da Cakto e tente entrar novamente.</p><form id="login" class="stack">${inp('Chave da barbearia','key','','type="password" required autocomplete="current-password" autocapitalize="none" spellcheck="false"')}${submit('Entrar')}</form>${link('/criar','Criar uma barbearia','light')}`)
}
function keyPage(key){
 entry(`<h2>Pré-cadastro iniciado</h2><p>Guarde esta chave no seu gerenciador de senhas. Ela só aparece agora e dá acesso aos dados de clientes. Não envie pelo WhatsApp.</p><code class="info">${key}</code>${btn('copy','Copiar chave '+icon('copy'),'light',key)}<form id="saved" class="stack"><label class="tick"><input required type="checkbox">Já guardei minha chave. Sei que não há recuperação automática.</label>${submit('Autorizar assinatura')}</form>`)
}
function pop(title,content){
 modal.innerHTML=`<div class="between"><h3>${title}</h3>${btn('close','Fechar','tiny light')}</div>${content}`
 modal.showModal()
}
function privacyPage(){
 entry(`<h2>Privacidade no ZBarberPlus</h2>
 <p>O ZBarberPlus organiza reservas de barbearias. Confira quais dados cada etapa utiliza e como pedir ajuda.</p>
 <h3>Conta do barbeiro</h3><p>Ao continuar com o Google, o sistema valida sua identidade e seu e-mail verificado. Um identificador derivado da conta associa você à sua agenda. O login não solicita acesso à sua caixa de entrada, contatos ou arquivos. A sessão do painel fica na aba do navegador e expira em até sete dias.</p>
 <h3>Reservas</h3><p>A barbearia usa nome, telefone, serviço, profissional e horário para atender o cliente. Nome e telefone são removidos ao concluir ou cancelar o atendimento ou na rotina de limpeza após 30 dias da data agendada. Dados do serviço e valor podem continuar nos relatórios. Guarde o link de cancelamento em sigilo.</p>
 <h3>Assinatura e mensagens</h3><p>A Cakto processa os dados de pagamento. O ZBarberPlus usa os identificadores da assinatura, os eventos de pagamento e a validade do acesso. Não informe número de cartão ou código de segurança à nossa equipe. Se a barbearia conectar o WhatsApp, a Meta processa as mensagens e o sistema usa identificadores derivados do contato e da mensagem para evitar respostas repetidas.</p>
 <h3>Onde os dados são tratados</h3><p>Usamos Lovable e Supabase para hospedagem e banco de dados. A validação separada do login consulta o servidor de testes no Supabase, sem copiar agendas de produção.</p>
 <h3>Solicitações sobre seus dados</h3><p>Para corrigir uma reserva, procure a barbearia. Para consultar, corrigir ou solicitar exclusão dos dados da conta, entre em contato com a equipe pelo Direct. Não envie senhas ou informações bancárias.</p>${link('https://ig.me/m/zbarberplus','Falar com @zbarberplus')}`)
}
function privacy(){pop('Uso de dados','<p>A barbearia recebe nome e telefone para organizar a reserva e entrar em contato sobre o atendimento. Esses dados são removidos ao concluir ou cancelar, ou na limpeza executada com o uso do sistema após 30 dias da data marcada.</p><p>Guarde o link de cancelamento em sigilo. Para correções, procure a barbearia. A sessão expira em até sete dias. Na versão online, a chave de sessão fica no armazenamento temporário da aba. A integração opcional envia a resposta pelo WhatsApp da Meta.</p>')}
const example={name:'Barbearia Central',team:[{id:'p1',name:'Rafa'},{id:'p2',name:'Bruno'}],services:[{name:'Corte',duration:45,price:4500},{name:'Barba',duration:30,price:3000},{name:'Corte + barba',duration:60,price:6500}],days:[1,2,3,4,5,6]}
const pick=(action,i,a,b,c)=>btn(action,`<span>${x(a)}<br><small>${x(b)}</small></span><span>${c} ${icon('arrow')}</span>`,'choice',i)
async function booking(){
 const rev=++revision
 const d=shop.d,s=d.services[book.service],staff=d.team.find(t=>t.id===book.barber)
 const heads=['Escolha o serviço','Quem vai atender?','Escolha o horário','Confirme a reserva']
 const summary=`${x(s?.name)} · ${x(staff?.name)}<br>${fmt(book.day)} às ${time(book.start||0)} · ${s?.duration} min · ${price(s?.price||0)}`
 app.innerHTML=`<div class="booking stack"><div class="cover"><span class="tag">${demo?'Exemplo fictício':'Agendamento online'}</span><h2>${x(d.name)}</h2><small>${x(d.address||'Horários de Brasília')}</small></div>
 <div class="between">${step?btn('back',icon('back')+' Voltar','tiny'):''}<small>Etapa ${step+1} de 4</small></div>
 <div class="progress"><div style="width:${(step+1)*25}%"></div></div><h3>${heads[step]}</h3>
 ${step===0?d.services.map((s,i)=>pick('service',i,s.name,s.duration+' minutos',price(s.price))).join(''):step===1?d.team.map(t=>pick('staff',t.id,t.name,s.name,'')).join(''):step===2?`
 <p>${x(s.name)} com ${x(staff.name)} · ${s.duration} min</p>
 <label>Data · horário de Brasília<input id="date" type="date" min="${shop.today}" max="${add(shop.today,60)}" value="${book.day}"></label>
 <div class="days">${Array.from({length:Math.min(7,61-Math.round((Date.parse(book.day)-Date.parse(shop.today))/86400000))},(_,i)=>{let a=add(book.day,i);return btn('day',`${fmt(a,{weekday:'short'})}<strong>${a.slice(-2)}</strong>`,i?'light':'dark',a)}).join('')}</div>
 <div id="slots">Buscando horários…</div>`:`
 <div class="info">${summary}</div>
 <form class="stack" id="book">${demo?'<p>Simulação sem envio de dados.</p>':inp('Seu nome','name','','required minlength="2" maxlength="60" autocomplete="name"')+inp('Celular com DDD','phone','','required type="tel" maxlength="21" placeholder="(11) 99999-9999"')+'<small>Usaremos estes dados para a reserva e o contato da barbearia. Pagamento no local.</small>'}
 ${submit(demo?'Simular reserva':'Confirmar horário')}</form>`}
 <div class="between"><small>Agenda por ZBarberPlus</small>${btn('privacy','Privacidade','tiny')}</div>${demo?link('/criar','Criar minha agenda','mint'):''}</div>`
 if(step===2){
 try{
 const result=demo?{slots:d.days.includes(new Date(book.day).getUTCDay())?[540,630,780,840,945,1020].filter(m=>Date.parse(book.day+'T00:00:00-03:00')+m*60000>Date.now()):[]}:
 await request('slots?'+new URLSearchParams({shop:slug,day:book.day,barber:book.barber,service:book.service}))
 if(rev!==revision)return
 if(!demo&&result.version!==shop.version)return location.reload()
 $('#slots').innerHTML=result.slots.length?`<div class="slots">${result.slots.map(n=>btn('time',time(n),'slot',n)).join('')}</div>`:'<div class="info">Sem horários disponíveis. Escolha outra data.</div>'
 }catch(e){if(rev===revision)$('#slots').textContent=e.message}
 }
}


const url=()=>panel.publicUrl?panel.publicUrl+'/a/'+panel.slug:cloudBase?'':location.origin+'/a/'+panel.slug
const weekdays=['Dom','Seg','Ter','Qua','Qui','Sex','Sáb']
let phase='all',previewPanel=false,loadedAt=0,followingToday=true
const sampleDay=()=>new Date(Date.now()-10800000).toISOString().slice(0,10)
function samplePanel(day=sampleDay()){
 const today=sampleDay()
 const visits=day===today?[
 ['Carlos Lima',540,0,0,'done'],['Miguel Rosa',555,1,1,'done'],['Lucas Silva',600,0,2,'booked'],['Arthur Reis',630,1,0,'booked'],['Pausa',720,0,2,'blocked'],['Pedro Costa',840,0,1,'booked'],['João Melo',945,1,2,'booked']
 ].map(([name,start,i,j,status],id)=>{
 const staff=example.team[i],service=example.services[j]
 return {id,start,end:start+service.duration,barber:staff.id,staff:staff.name,service:status==='blocked'?name:service.name,price:service.price,name:status==='booked'?name:null,status}
 }):[]
 return {day,today,d:{...example,plan:1,open:540,close:1080},visits}
}
function dayView(contact=()=>'',commands=()=>''){
 const {d,visits,day}=panel
 const visible=visits.filter(v=>!filter||v.barber===filter).sort((a,b)=>a.start-b.start)
 const jobs=visible.filter(v=>v.status!=='blocked'),done=jobs.filter(v=>v.status==='done'),pending=jobs.filter(v=>v.status==='booked')
 const money=rows=>price(rows.reduce((a,v)=>a+v.price,0))
 const today=previewPanel?panel.today:sampleDay(),now=day<today?1440:day>today?0:previewPanel?615:Math.floor((Date.now()-Date.parse(day+'T00:00:00-03:00'))/60000)
 const next=pending.find(v=>v.end>now),late=pending.filter(v=>v.end<=now).length
 const selected=visible.filter(v=>phase==='all'||v.status===phase)
 const label=v=>v.status==='blocked'?'Bloqueado':v.status==='done'?'Concluído':v.end<=now?'Revisar':v.start<=now?'Neste horário':'Agendado'
 const offset=(new Date(day).getUTCDay()+6)%7
 const week=Array.from({length:7},(_,i)=>add(day,i-offset))
 const data=[['Reservas',jobs.length,'calendar'],['Concluídos',done.length,'check'],['A realizar',money(pending),'clock'],['Realizado',money(done),'team']]
 const fmtDay=fmt(day,{month:'long',year:'numeric'})
 return `<div class="board">
 <div class="between boardhead"><div><small>${x(d.name)} · Brasília</small><h2>Minha agenda</h2></div>
 <div class="row">${previewPanel?'<span class="tag">Exemplo fictício · 10h15</span>':btn('block',icon('clock')+' Bloquear','light')+(canShare()?btn('new',icon('plus')+' Agendar','dark'):'')}</div></div>
 <section class="datebar"><div class="between"><div class="row">${btn('move','‹ Semana','light tiny',-7)}<b>${fmtDay}</b>${btn('move','Semana ›','light tiny',7)}</div>
 <div class="row">${btn('today','Hoje','light tiny')}<input type="date" aria-label="Escolher data" id="panelDay" value="${day}"></div></div>
 <div class="weekstrip">${week.map((a,i)=>`<button type="button" data-act="pickDay" data-v="${a}" aria-label="${fmt(a)}" aria-pressed="${day===a}" class="${day===a?'chosen':''} ${a===today?'current':''}">${weekdays[(i+1)%7]}<b>${a.slice(-2)}</b></button>`).join('')}</div></section>
 <div class="boardtools between"><b>${day===today?'Hoje · ':''}${fmt(day)}</b>${d.plan>0?`<select aria-label="Filtrar por profissional" id="filter"><option value="">Toda a equipe</option>${d.team.map(t=>`<option ${filter===t.id?'selected':''} value="${x(t.id)}">${x(t.name)}</option>`).join('')}</select>`:''}</div>
 <div class="kpis">${data.map(([name,value,k])=>`<div><small>${icon(k)} ${name}</small><strong>${value}</strong></div>`).join('')}</div>
 <div class="boardgrid"><aside>
 <div class="spot"><small>${icon('clock')} ${next&&next.start<=now?'Horário atual':'Próximo atendimento'}</small>
 ${next?`<strong>${time(next.start)} <small>até ${time(next.end)}</small></strong><h3>${x(next.name)}</h3><div>${x(next.service)} · ${x(next.staff)}</div>${contact(next)}`:'<h3>Sem próximos horários nesta data</h3>'}
 ${late?`<p>${late} ${late===1?'atendimento para revisar':'atendimentos para revisar'}</p>`:''}</div>
 <section class="card pace"><b>Progresso do dia</b><div class="progress"><div style="width:${jobs.length?done.length/jobs.length*100:0}%"></div></div><small>${done.length} de ${jobs.length} concluídos · ${visible.length-jobs.length} bloqueios</small>
 ${d.team.filter(t=>!filter||t.id===filter).map(t=>`<div class="between"><span>${x(t.name)}</span><b>${jobs.filter(v=>v.barber===t.id).length}</b></div>`).join('')}</section>
 </aside><section class="card diary"><div class="between"><h3>Horários</h3>${previewPanel?'':btn('refresh','Atualizar','light tiny')}</div>
 ${previewPanel?'':`<small id="syncState" role="status">Atualizado às ${new Date(loadedAt).toLocaleTimeString('pt-BR',{timeZone:'America/Sao_Paulo'})} · a cada 45 s</small>`}
 <div class="phases">${[['all','Todos'],['booked','Agendados'],['done','Concluídos'],['blocked','Bloqueios']].map(([k,n])=>`<button type="button" data-act="phase" data-v="${k}" aria-pressed="${phase===k}">${n}</button>`).join('')}</div>
 ${selected.map(v=>`<article class="visit ${v.status}"><div><b>${time(v.start)}</b><small>${time(v.end)}</small></div><div><b>${x(v.name||v.service)}</b><small>${x(v.staff)}${v.name?' · '+x(v.service):''}${v.status==='blocked'?'':' · '+price(v.price)}</small>${contact(v)}</div><span class="flag">${label(v)}</span>${commands(v)}</article>`).join('')||'<div class="emptyday">'+icon('calendar')+'<b>Nenhum horário nesta seleção</b><small>Escolha outra data ou ajuste os filtros.</small></div>'}</section></div></div>`
}
function showSample(day){
 previewPanel=true
 panel=samplePanel(day)
 app.innerHTML=`<div class="shell"><nav>${brand}${link('/painel','Entrar','dark')}</nav>${dayView()}<p class="gap">Demonstração com dados fictícios. Nenhuma reserva real é alterada.</p></div>`
}
function agenda(){
 const {day,report}=panel
 const contact=v=>v.status==='booked'&&/^[1-9]\d{9,10}$/.test(v.phone)?`<a class="talk" href="https://wa.me/55${v.phone}?text=${encodeURIComponent('Olá, '+v.name+'! Aqui é da '+panel.d.name+'. Podemos confirmar seu horário de '+fmt(day)+' às '+time(v.start)+'?')}" target="_blank" rel="noopener noreferrer">${icon('chat')} ${v.phone}</a>`:''
 const commands=v=>v.status==='done'?'':`<div class="actions">${v.status==='booked'?btn('done','Concluir','mint tiny',v.id):''}${btn('cancel',v.status==='blocked'?'Liberar':'Cancelar','light danger tiny',v.id)}</div>`
 return dayView(contact,commands)+`
 ${report?`<div class="info gap">Equipe inteira em ${fmt(day,{month:'long',year:'numeric'})} · ${report.total} serviços concluídos · <b>${price(report.revenue)}</b></div>`:''}
 <div class="card gap"><div class="between"><h3>Link da sua barbearia</h3>${btn('tab',panel.waerror?'WhatsApp com erro':panel.verified?'WhatsApp verificado':panel.wa?'Verificar WhatsApp':'Configurar WhatsApp','light tiny','whatsapp')}</div>${shareBox()}</div>`
}

function serviceRow(s){
 return `<div class="line">${inp('Serviço','service',s.name,'required minlength="2" maxlength="48"')}${inp('Minutos','duration',s.duration,'type="number" required min="15" step="15" max="360"')}${inp('Valor (R$)','price',s.price/100,'type="number" required min="0" max="10000" step=".01"')}${btn('remove','Excluir','tiny danger')}</div>`
}
function teamRow(t){
 return `<div class="row"><input aria-label="Profissional" style="flex:1" required minlength="2" maxlength="38" name="staff" data-id="${t.id}" value="${x(t.name)}">${btn('remove','Excluir','tiny danger')}</div>`
}
function settingsView(){
 const d=panel.d
 return `<h2>Minha barbearia</h2><form class="stack" id="settings">
 <div class="card stack">${inp('Nome público','name',d.name,'required maxlength="60"')}${inp('Endereço ou referência','address',d.address,'maxlength="120"')}
 <div class="pair">${inp('Abertura','open',time(d.open),'type="time" required step="900"')}${inp('Fechamento','close',time(d.close),'type="time" required step="900"')}</div>
 <small>Horário de Brasília. O expediente vale para toda a equipe.</small><div class="row week">${weekdays.map((n,i)=>`<label>${n}<input type="checkbox" name="days" value="${i}" ${d.days.includes(i)?'checked':''}></label>`).join('')}</div></div>
 <div class="card stack"><h3>Profissionais</h3><div class="stack" id="team">${d.team.map(teamRow).join('')}</div>${btn('addStaff','+ Profissional')}</div>
 <div class="card stack"><h3>Serviços</h3><div id="services" class="stack">${d.services.map(serviceRow).join('')}</div>${btn('addService','+ Serviço')}</div>
 <small>Alterações valem para novas reservas. Compromissos anteriores mantêm os dados originais.</small>${submit('Salvar configurações')}</form>`
}

const canShare=()=>!!url()&&(!panel.bill||panel.bill.active)
function shareBox(){
 if(!canShare())return `<div class="info">${panel.bill&&!panel.bill.active?'Agenda inativa. Confira a assinatura em Planos.':'A agenda ainda não tem endereço público. O link de prévia é privado.'}</div>`
 return `<div class="row">${btn('copy',icon('copy')+' Copiar link','dark',url())}<a href="${url()}" target="_blank" rel="noopener">Ver agenda pública ↗</a></div>`
}
function whatsapp(){
 const message=`Olá! 👋 Agende seu horário com ${panel.d.name}. Escolha o serviço, o profissional e o melhor horário pelo link: ${url()}`
 const hook=(cloudBase||location.origin+'/api')+'/hook/'+panel.slug
 return `<h2>WhatsApp</h2><div class="stack"><div class="card stack">
 <h3>Mensagem de saudação</h3><p>No WhatsApp Business, abra Ferramentas comerciais, escolha Mensagem de saudação, ative o envio e cole a mensagem abaixo. Confira os destinatários e salve.</p>
 ${canShare()?`<div class="info">${x(message)}</div><div class="row">${btn('copy','Copiar mensagem','dark',message)}<a class="btn light" href="https://wa.me/?text=${encodeURIComponent(message)}" rel="noopener noreferrer" target="_blank">Abrir WhatsApp ↗</a></div>`:shareBox()}
 <small>A saudação segue as regras do aplicativo. Para responder pelo sistema, use a integração abaixo.</small></div>
 <div class="card stack"><div class="between"><span class="tag">${!canShare()?'Agenda indisponível':!panel.cloud?'Configuração pendente':panel.verified?'Webhook verificado':panel.wa?'Aguardando verificação':'Número não conectado'}</span>${btn('refresh','Atualizar estado','light tiny')}</div><h3>Resposta automática pela Meta</h3>
 <p>Use um número habilitado na Cloud API e o aplicativo Meta da sua barbearia. O sistema responde com o link uma vez a cada 30 minutos por contato. A equipe acompanha os pedidos de atendimento humano.</p>
 ${panel.waCheck&&panel.wa&&panel.cloud?'<div class="row">'+btn('waCheck','Verificar conexão com a Meta','light')+'<span role="status" id="waStatus"></span></div>':''}
 ${panel.lastsend?`<small>Última resposta aceita pela Meta em ${new Date(panel.lastsend).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'})} · Brasília</small>`:''}
 ${panel.waerror?`<div class="error">${x(panel.waerror)}</div>`:''}
 ${!canShare()?'<p>Ative e publique a agenda antes de conectar o número.</p>':!panel.cloud?'<p>Falta configurar a chave de proteção no servidor. Não envie tokens por mensagem.</p>':`
 <details ${panel.wa?'':'open'}><summary>1. ${panel.wa?'Substituir credenciais':'Conectar número'}</summary><form class="stack gap" id="wa">
 ${inp('ID do número de telefone da Meta','phoneId','','required inputmode="numeric"')}${inp('Token de acesso da Meta','token','','required type="password" autocomplete="off"')}${inp('Chave secreta do aplicativo Meta','secret','','required type="password" autocomplete="off"')}${submit('Validar com a Meta')}</form></details>
 <details ${panel.wa&&!panel.verified?'open':''}><summary>2. Configurar o webhook</summary><p>Em WhatsApp → Configuração no seu aplicativo Meta, informe o endereço e o token de verificação exibido ao conectar. Assine o campo messages e vincule o aplicativo à conta empresarial do WhatsApp.</p><code class="info">${x(hook)}</code><div>${btn('copy','Copiar endereço','tiny light',hook)}</div></details>
 <details ${panel.verified?'open':''}><summary>3. Testar o recebimento</summary><p>De outro telefone, envie “Olá” ao número conectado. Abra o link recebido e confira os horários. Depois, atualize o estado aqui. Se não chegar, verifique o vínculo da conta, as permissões e o intervalo de 30 minutos.</p></details>`}
 ${panel.wa?btn('disconnect','Desconectar WhatsApp','light danger'):''}</div></div>`
}

function subscriptionCard(){
 const bill=panel.bill
 if(!bill)return ''
 const value=price(fees[panel.d.plan])
 const until=new Date(bill.validUntil).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',dateStyle:'short',timeStyle:'short'})
 const manage=link('https://assinatura.cakto.com.br/','Gerenciar ou cancelar','light')
 const support=link('https://ig.me/m/zbarberplus','Falar com a equipe','dark')
 let message='Seu cadastro está incompleto. Falta a autorização da assinatura. A contratação online está temporariamente indisponível. Fale com a equipe pelo Direct sem enviar senhas ou dados do cartão.'
 let action=support
 if(bill.active){
 message='Acesso até '+until+' (Brasília).'
 action=bill.linked?manage:support
 if(bill.state==='trial')message=bill.linked?'Teste autorizado até '+until+' (Brasília). Depois, renovação automática de '+value+'/mês, mais eventuais taxas do checkout. Cancele antes desse horário para evitar a cobrança.':'Acesso piloto sem cobrança automática. '+message
 if(bill.state==='active')message='Pagamento confirmado. '+message
 if(bill.state==='cancelled')message='Renovação cancelada. '+message
 }else if(bill.state==='trial'&&!bill.linked){
 message='O acesso piloto terminou. Consulte a equipe para iniciar uma assinatura.'
 }else if(bill.linked){
 message=bill.state==='cancelled'?'Seu período de acesso terminou e a renovação está cancelada.':bill.state==='paused'?'A assinatura está pausada. Consulte a Cakto para retomar o acesso.':bill.state==='revoked'?'O pagamento foi estornado ou contestado. Consulte a equipe.':'Acesso suspenso. Verifique a renovação na Cakto. Se já pagou, atualize o estado sem realizar outra compra.'
 action=manage
 }else if(bill.url&&bill.state==='pending'&&bill.url.startsWith('https://pay.cakto.com.br/')){
 message='7 dias grátis após a confirmação do cartão ou Pix Automático na Cakto. Depois, '+value+' a cada 30 dias até cancelar. '+checkoutSummary(panel.d.plan)+' Confira a data da primeira cobrança. Se aparecer cobrança imediata, não conclua. Cancele antes do fim do teste para não pagar.'
 action='<a class="btn dark" target="_blank" rel="noopener noreferrer" href="'+x(bill.url)+'">Autorizar cartão ou Pix Automático</a>'+manage
 }
 return '<section class="info gap"><strong>'+plans[panel.d.plan]+' · '+value+'/mês</strong><p>'+x(message)+'</p><div class="row">'+action+btn('refresh','Verificar assinatura','light')+'</div></section>'
}
function dashboard(){
 if(panel.bill&&!panel.bill.active){
 tab='plans'
 app.innerHTML=`<div class="shell"><nav>${brand}${btn('logout','Sair','tiny light')}</nav><h2>${panel.bill.linked?'Assinatura':'Conclua a ativação'}</h2>${subscriptionCard()}<div class="error" role="alert"></div><p class="gap">A agenda é liberada automaticamente após a confirmação. Se já autorizou, clique em Verificar assinatura antes de tentar de novo.</p></div>`
 return
 }
 app.innerHTML=`<div class="shell"><nav>${brand}<div class="row"><span class="tag desktop">${plans[panel.d.plan]}</span>${btn('logout','Sair','tiny light')}</div></nav>
 <div class="tabs">${[['agenda','Agenda','calendar'],['settings','Barbearia','edit'],['whatsapp','WhatsApp','chat'],['plans','Planos','team']].map(([id,name,i])=>btn('tab',icon(i)+name,id===tab?'active':'',id)).join('')}</div>
 ${tab==='plans'||(panel.bill&&!panel.bill.active)?subscriptionCard():''}
 <div class="error"></div>${tab==='agenda'?agenda():tab==='settings'?settingsView():tab==='whatsapp'?whatsapp():`<h2>Assinatura mensal</h2><p>Para alterar seu plano, entre em contato com o suporte.</p>${cards(true)}`}</div>`
}
async function refresh(day=panel?.day){
 if(previewPanel)return showSample(day||sampleDay())
 followingToday=!day||day===sampleDay()
 const rev=++revision
 try{
 const result=await request('panel'+(day?'?day='+day:''))
 if(rev===revision){if(panel?.bill&&!panel.bill.active&&result.bill?.active)tab='agenda'
 panel=result;loadedAt=Date.now();if(!panel.d.team.some(t=>t.id===filter))filter='';dashboard()}
 }catch(e){if(e.status===401)location.replace('/entrar');else throw e}
}
let checking=false
async function pollAgenda(){
 if(checking||previewPanel||!panel||!['agenda','plans'].includes(tab)||document.hidden||modal.open||Date.now()-loadedAt<44000)return
 const rev=revision,old=panel,originTab=tab
 checking=true
 try{
 const result=await request('panel'+(followingToday?'':'?day='+old.day))
 if(rev!==revision||tab!==originTab||modal.open||document.hidden)return
 loadedAt=Date.now()
 const timeLabel=$('#syncState')
 if(JSON.stringify(result)!==JSON.stringify(old)||(tab==='agenda'&&old.day===sampleDay())){
 if(document.activeElement?.matches('input,select,textarea'))return
 const scroll=window.scrollY
 if(!old.bill?.active&&result.bill?.active)tab='agenda'
 panel=result
 if(!panel.d.team.some(t=>t.id===filter))filter=''
 dashboard()
 window.scrollTo(0,scroll)
 if(!old.bill?.active&&result.bill?.active)notify('Agenda ativada. Seu link já está disponível.')
 else if(old.day===result.day&&result.visits.some(v=>v.status==='booked'&&!old.visits.some(o=>o.id===v.id)))notify('Nova reserva recebida.')
 }else if(timeLabel)timeLabel.textContent='Atualizado às '+new Date(loadedAt).toLocaleTimeString('pt-BR',{timeZone:'America/Sao_Paulo'})+' · a cada 45 s'
 }catch(e){
 if(e.status===401)return location.replace('/entrar')
 if($('#syncState'))$('#syncState').textContent='Falha na atualização. Confira sua conexão e tente novamente.'
 }finally{checking=false}
}
const ask=(title,action,v,body)=>pop(title,`<p>${body}</p><form class="stack" id="confirm" data-action="${action}" data-v="${x(v)}">${submit('Confirmar')}</form>`)
document.addEventListener('click',async e=>{
 const el=e.target.closest('[data-act]')
 if(!el)return
 const {act,v}=el.dataset
 try{
 switch(act){
 case 'waCheck':{
 el.disabled=true
 try{
 const status=await request('whatsapp-check',{})
 if($('#waStatus'))$('#waStatus').textContent=status.verified?'Número reconhecido e webhook verificado. Envie uma mensagem de outro celular para conferir a entrega.':'Número reconhecido. Falta verificar o webhook na Meta.'
 }finally{el.disabled=false}
 return
 }
 case 'checkPayment':return checkPayment()
 case 'privacy':return privacy()
 case 'close':return modal.close()
 case 'copy':try{await navigator.clipboard.writeText(v);notify('Copiado!')}catch{window.prompt('Copie este conteúdo',v)}return
 case 'back':step--;break
 case 'day':book.day=v;break
 case 'service':book.service=+v;step=1;break
 case 'staff':
 book.barber=v
 if(!demo&&book.day===shop.today){
 const d=shop.d
 const lastStart=Date.parse(shop.today+'T00:00:00-03:00')+(d.close-d.services[book.service].duration)*60000
 if(Date.now()>=lastStart){
 do{book.day=add(book.day,1)}while(!d.days.includes(new Date(book.day).getUTCDay()))
 }
 }
 step=2;break
 case 'time':book.start=+v;step=3;break
 case 'pickDay':return await refresh(v)
 case 'phase':phase=v;return previewPanel?showSample(panel.day):dashboard()
 case 'tab':tab=v;dashboard();if(tab==='agenda'||tab==='plans')return await refresh(followingToday?null:panel.day);return
 case 'addStaff':return $('#team').insertAdjacentHTML('beforeend',teamRow({id:crypto.randomUUID(),name:''}))
 case 'addService':return $('#services').insertAdjacentHTML('beforeend',serviceRow({name:'',duration:30,price:0}))
 case 'remove':return el.parentElement.remove()
 case 'logout':await request('logout',{});if(cloudBase)sessionStorage.removeItem('zb');return location.assign('/')
 case 'new':if(!canShare())return notify('Ative a agenda pública primeiro.');return window.open(url(),'_blank','noopener')
 case 'refresh':el.disabled=true;try{await refresh();notify('Dados atualizados.')}finally{el.disabled=false}return
 case 'move':return await refresh(add(panel.day,+v))
 case 'today':return await refresh(null)
 case 'block':return pop('Bloquear horário',`<form id="block" class="stack"><label>Profissional<select name="barber">${panel.d.team.map(t=>`<option value="${t.id}">${x(t.name)}</option>`).join('')}</select></label>${inp('Data','day',panel.day,'type="date" required')}${inp('Início','start','12:00','type="time" required step="900"')}${inp('Minutos','duration',60,'type="number" required min="15" step="15"')}${submit('Bloquear')}</form>`)
 case 'cancel':case 'done':return ask(act==='done'?'Concluir atendimento?':'Liberar esse horário?',act,v,'O registro será atualizado e os dados pessoais dessa reserva serão removidos.')
 case 'disconnect':return ask('Desconectar WhatsApp?',act,v,'A chave salva será removida e as respostas automáticas vão parar.')
 case 'simulate':return simulate(+v)
 case 'approved':case 'refused':return simulate(+v,act)
 default:return
 }
 await booking()
 }catch(err){fail(err)}
})
document.addEventListener('input',e=>{
 if(['chairs','catalog'].includes(e.target.id)){$('#pick').innerHTML=recommend(+$('#chairs').value,+$('#catalog').value);return}
 if(e.target.id==='chats'||e.target.id==='mins'){
 const n=Number($('#chats').value),m=Number($('#mins').value),total=n*m*22
 $('#nLabel').textContent=n;$('#mLabel').textContent=m
 $('#sum').textContent=Math.floor(total/60)+' h '+total%60+' min'
 return
 }
 if(e.target.name==='name'&&$('#register')&&!$('#register').dataset.custom)$('#register').elements.slug.value=e.target.value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').slice(0,36).replace(/^-|-$/g,'')
 if(e.target.name==='slug')$('#register').dataset.custom='yes'
})
document.addEventListener('change',async e=>{
 const {id,value}=e.target
 try{
 if(id==='date'&&value&&e.target.validity.valid){book.day=value;await booking()}
 if(e.target.name==='plan'&&$('#signupCost'))$('#signupCost').textContent=checkoutSummary(+value)+' A renovação é a cada 30 dias. Reservar o link não contrata uma assinatura.'
 if(id==='panelDay'&&value)await refresh(value)
 if(id==='filter'){filter=value;previewPanel?showSample(panel.day):dashboard()}
 }catch(err){fail(err)}
})


document.addEventListener('submit',async e=>{
 e.preventDefault()
 const f=e.target,fd=new FormData(f),b=Object.fromEntries(fd),button=f.querySelector('button:not([type])')
 if(button.disabled)return
 button.disabled=true
 try{
 switch(f.id){
 case 'migrate':await request('migrate',{key:b.key.trim(),credential:googleCredential});return location.replace('/painel')
 case 'register':{const r=await request('register',{...b,plan:+b.plan,credential:googleCredential});return cloudBase?waitingForPayment(r):keyPage(r.key)}
 case 'saved':return location.assign('/painel#plans')
 case 'login':await request('login',{key:b.key.trim()});return location.assign('/painel')
 case 'book':{
 if(demo)return entry('<h2>Simulação concluída</h2><p>'+x(shop.d.services[book.service].name)+' · '+fmt(book.day)+' às '+time(book.start)+'</p><p>Nenhum horário foi reservado.</p>'+link('/criar','Criar agenda')+link('/exemplo','Simular novamente','light'))
 const {ticket}=await request('book',{...book,shop:slug,version:shop.version,name:b.name,phone:b.phone.replace(/\D/g,'')})
 const cancel=(shop.publicUrl||location.origin)+'/cancelar#'+ticket
 entry(`<span class="tag">Reserva confirmada</span><h2>${x(shop.d.name)}</h2><div class="info">${fmt(book.day)} às ${time(book.start)} · Brasília<br>${x(shop.d.services[book.service].name)} com ${x(shop.d.team.find(t=>t.id===book.barber).name)}<br>${price(shop.d.services[book.service].price)} · pagar no local</div><p>Guarde seu link privado para cancelar antes do horário. Ele só aparece agora.</p>${btn('copy','Copiar link de cancelamento','light',cancel)}${link(cancel,'Cancelar reserva','light danger')}${link('/a/'+slug,'Nova reserva')}`)
 return
 }
 case 'cancelSelf':await request('cancel',{ticket:location.hash.slice(1)});history.replaceState(null,'','/cancelar');return entry('<h2>Reserva cancelada</h2><p>O horário foi liberado.</p>')
 case 'block':await request('block',{...b,duration:+b.duration,start:minutes(b.start),version:panel.version});modal.close();filter='';await refresh(b.day);return
 case 'settings':{
 const d={...panel.d,name:b.name,address:b.address,days:fd.getAll('days').map(Number),open:minutes(b.open),close:minutes(b.close),
 team:[...f.querySelectorAll('[name=staff]')].map(input=>({id:input.dataset.id,name:input.value})),
 services:fd.getAll('service').map((name,i)=>({name,duration:+fd.getAll('duration')[i],price:Math.round(fd.getAll('price')[i]*100)}))}
 await request('settings',{d,version:panel.version});filter='';tab='agenda';await refresh();notify('Configurações salvas.');return
 }
 case 'wa':{
 const {verify}=await request('whatsapp',Object.fromEntries(Object.entries(b).map(([k,v])=>[k,v.trim()])))
 await refresh()
 return pop('Verificação da Meta',`<div class="stack"><p>Use o callback exibido no painel e este token de verificação no aplicativo Meta. Guarde agora. Assine o campo messages e vincule o aplicativo à conta do WhatsApp Business.</p><code class="info">${x(verify)}</code></div>`)
 }
 case 'confirm':{
 const {action,v}=f.dataset
 if(action==='plan'){await request('settings',{d:{...panel.d,plan:+v},version:panel.version});filter=''}
 else if(action==='disconnect')await request('whatsapp',{disconnect:true})
 else await request('status',{id:v,status:action==='done'?'done':'cancelled'})
 modal.close();await refresh();return
 }
 }
 }catch(err){
 if(f.id==='book'&&err.status===409){step=2;notify(err.message);await booking()}
 else fail(err,f)
 }finally{button.disabled=false}
})
function simulate(i=0,result=''){
 entry(`<span class="tag">Simulação · sem dinheiro real</span><h2>Assinatura mensal</h2>
 <div class="row">${plans.map((n,j)=>btn('simulate',n,i===j?'dark':'light',j)).join('')}</div>
 <div class="card"><h3>ZBarberPlus ${plans[i]}</h3><div class="big">${price(fees[i])} <small>/ mês</small></div><p>${checkoutSummary(i)} Renovação a cada 30 dias até o cancelamento.</p></div>
 ${result?'<div class="info"><b>'+(result==='approved'?'Pagamento aprovado na simulação':'Pagamento recusado na simulação')+'</b><p>Nenhuma cobrança ou ativação real.</p></div>'+btn('simulate','Testar novamente','dark',i):btn('approved','Simular aprovação','mint',i)+btn('refused','Simular recusa','light',i)}
 ${link('/exemplo','Experimentar a agenda','light')}`)
}
async function start(){
 const path=location.pathname.replace(/\.html$/,'').replace(/\/$/,'')
 if(cloudBase){
 if(path==='/simular')return location.replace('/#planos')
 if(path==='/exemplo')return location.replace('/#como')
 if(path==='/painel'&&new URLSearchParams(location.search).has('demo'))return location.replace('/painel')
 }
 if(path==='/simular')return simulate()
 if(path==='/privacidade')return privacyPage()
 if(cloudBase&&path==='/entrar'&&new URLSearchParams(location.search).get('validar')==='google')return validateGoogle()
 if(cloudBase&&(path==='/criar'||path==='/entrar')){
 const config=await request('enrollment').catch(()=>({}))
 return googleEntry(config,path==='/criar')
 }
  if(path==='/criar'||path==='/entrar')return auth(path==='/criar')
 if(path==='/painel'&&new URLSearchParams(location.search).get('demo')==='1')return showSample()
 if(path==='/painel'){window.setInterval?.(pollAgenda,45000);window.addEventListener('focus',()=>{if(panel?.bill&&!panel.bill.active&&['agenda','plans'].includes(tab)){loadedAt=0;pollAgenda()}});document.addEventListener('visibilitychange',pollAgenda);if(location.hash==='#settings')tab='settings';return refresh()}
 if(path==='/cancelar'&&!/^#[0-9a-f]{64}$/.test(location.hash))return entry('<h2>Link incompleto</h2><p>Abra o link privado inteiro que você recebeu ao confirmar a reserva.</p>')
 if(path==='/cancelar')return entry(`<h2>Cancelar reserva?</h2><p>O horário voltará a ficar disponível para outras pessoas.</p><form id="cancelSelf">${submit('Confirmar cancelamento')}</form>`)
 if(path.startsWith('/a/')||path==='/exemplo'){
 demo=path==='/exemplo';slug=path.split('/')[2]
 shop=demo?{d:example,today:new Date(Date.now()-10800000).toISOString().slice(0,10)}:await request('shop?shop='+encodeURIComponent(slug))
 book.day=demo?add(shop.today,1):shop.today
 for(let i=0;i<7&&!shop.d.days.includes(new Date(book.day).getUTCDay());i++)book.day=add(book.day,1)
 return booking()
 }
 home()
}
start().catch(err=>entry(`<h3>Não foi possível abrir a agenda</h3><p>${x(err.message)}</p>${link('/','Voltar ao início')}`))


