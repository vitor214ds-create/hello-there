import {readFileSync, writeFileSync} from 'node:fs'

const file=name=>readFileSync('public/'+name,'utf8')
const embed=(name,mime)=>'data:'+mime+';base64,'+readFileSync('public/'+name).toString('base64')
const css=file('style.css').replaceAll('/studio.webp',embed('studio.webp','image/webp')).replace('/400Regular.woff',embed('400Regular.woff','font/woff')).replace('/700Bold.woff',embed('700Bold.woff','font/woff'))
const app=file('app.js').replace("const path=location.pathname","const path=location.hash==='#reserva'?'/exemplo':location.hash==='#simular'?'/simular':'/'")
.replace("if(location.hash==='#planos')","if(location.hash==='#planos')")
.replace("href=\"/painel\"","href=\"#reserva\"")
.replace("'/painel','Entrar '","'/exemplo','Simular '")
.replaceAll('Criar minha agenda','Simular agendamento').replaceAll('Começar no ','Simular no ')
.replace("link('/exemplo','Ver exemplo','light')","link('#planos','Ver planos','light')")
.replace("${demo?link('/criar','Simular agendamento','mint'):''}","${demo?link('/','Voltar ao início','mint'):''}")
.replace("link('/criar','Criar agenda')","link('/','Voltar ao início')")
.replace('Agendamento para barbearias','Demonstração · dados fictícios')
const offline=`
document.addEventListener('click',e=>{
 const a=e.target.closest('a')
 if(!a)return
 const href=a.getAttribute('href')
 if(!href.startsWith('/'))return
 e.preventDefault()
 location.hash=href==='/'?'inicio':href==='/simular'?'simular':'reserva'
 step=0;book={};start();window.scrollTo(0,0)
})
window.addEventListener('hashchange',()=>{step=0;book={};start()})
`
const html=file('index.html').replace('<script src="/config.js"></script>','').replace('<link rel="stylesheet" href="/style.css">','<style>'+css+'</style>').replace('<script type="module" src="/app.js"></script>','').replace('</body>',()=>'<script>'+app+offline+'</script></body>').replaceAll('/mark.svg',embed('mark.svg','image/svg+xml'))
writeFileSync('dist/ZBarberPlus_Demo.html',html)

