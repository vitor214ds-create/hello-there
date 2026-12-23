import {readFileSync,writeFileSync,mkdirSync,copyFileSync} from 'node:fs'

const read=n=>readFileSync(n,'utf8')
const source=read('public/app.js')
const out='dist-vercel/'
mkdirSync(out,{recursive:true})
for(const file of ['mark.svg','studio.webp','style.css','400Regular.woff','700Bold.woff','OFL.txt'])copyFileSync('public/'+file,out+file)
const between=(a,b)=>{
 const start=source.indexOf(a),end=source.indexOf(b,start+1)
 if(start<0||end<0)throw Error('Atualize as seções da demonstração: '+a)
 return source.slice(start,end)
}
const script=[
 between('const $=','function cards('),
 between('let timer,','const cloudBase='),
 between('function entry(','let googleCredential='),
 between('function pop(','function privacyPage('),
 between('const example=','const url=').replace("link('/criar','Criar minha agenda'","link('/painel','Ver painel de teste'"),
 between("document.addEventListener('input',","if(e.target.name==='name'")+'})',
 between('function simulate(','async function start('),
 read('hosting/prototype.js')
].join('\n')
if(/fetch\(|https?:\/\/|mailto:|pay\.cakto|supabase/i.test(script))throw Error('A demonstração não permite serviços externos')
writeFileSync(out+'app.js',script)
writeFileSync(out+'index.html',read('public/index.html').replace('<script src="/config.js"></script>','').replace(/<meta name="description".*?>/,'<meta name="robots" content="noindex,nofollow">').replace('Agenda para barbearias','Demonstração da agenda'))

