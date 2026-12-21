// Static Lovable preview only; the independent local Worker stays in server.js.
import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'

const portFlag=process.argv.indexOf('--port')
const port=Number(process.env.PORT || (portFlag>=0?process.argv[portFlag+1]:8080))
const types={js:'text/javascript',css:'text/css',html:'text/html',svg:'image/svg+xml',webp:'image/webp',woff:'font/woff',txt:'text/plain'}
createServer((req,res)=>{
  if(!['GET','HEAD'].includes(req.method)){res.writeHead(405).end();return}
  const path=new URL(req.url,'http://localhost').pathname.slice(1)
  const file=path.includes('.')?path:'index.html'
  if(!/^[\w-]+\.\w+$/.test(file)){res.writeHead(404).end();return}
  try{
    let body=readFileSync(new URL('./public/'+file,import.meta.url))
    if(file==='config.js')body=Buffer.from('window.ZB_LOVABLE_PREVIEW = true\n'+body.toString())
    res.writeHead(200,{'Content-Type':types[file.split('.').pop()]||'application/octet-stream','Cache-Control':'no-store','Referrer-Policy':'no-referrer'})
    res.end(req.method==='HEAD'?undefined:body)
  }catch{res.writeHead(404).end()}
}).listen(port,'0.0.0.0',()=>console.log('ZBarberPlus Lovable preview on port '+port))