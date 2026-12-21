import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {createServer} from 'node:http'
import {pathToFileURL} from 'node:url'
import worker,{cleanup} from './worker.js'
export function localDB(file=':memory:'){
 const db=new DatabaseSync(file)
 db.exec(readFileSync(new URL('./schema.sql',import.meta.url),'utf8'))
 return {prepare(q){const s=db.prepare(q);return {bind(...a){return {first:()=>s.get(...a),run:()=>s.run(...a),all:()=>({results:s.all(...a)})}}}},close:()=>db.close()}
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const port=Number(process.env.PORT||4173)
 const types={js:'text/javascript',css:'text/css',html:'text/html',svg:'image/svg+xml',webp:'image/webp',woff:'font/woff',txt:'text/plain'}
 const env={...process.env,DB:localDB('agenda.sqlite'),ASSETS:{fetch(req){
 let file=new URL(req.url).pathname.slice(1)
 if(!file.includes('.'))file='index.html'
 if(!/^[\w-]+\.\w+$/.test(file))return new Response(null,{status:404})
 try{return new Response(readFileSync('./public/'+file),{headers:{'Content-Type':types[file.split('.').pop()]||'application/octet-stream','Referrer-Policy':'no-referrer'}})}catch{return new Response(null,{status:404})}
 }}}
 await cleanup(env)
 setInterval(()=>cleanup(env),86400000).unref()
 createServer(async(req,res)=>{
 try{
 const parts=[];let len=0
 for await(const chunk of req){len+=chunk.length;if(len>1048576){res.writeHead(413).end();return}parts.push(chunk)}
 const headers=new Headers(req.headers);headers.delete('CF-Connecting-IP')
 const r=await worker.fetch(new Request('http://'+req.headers.host+req.url,{method:req.method,headers,body:parts.length?Buffer.concat(parts):undefined}),env)
 res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()))
 }catch{res.writeHead(400).end()}
 }).listen(port,'127.0.0.1',()=>console.log('http://127.0.0.1:'+port))
}
