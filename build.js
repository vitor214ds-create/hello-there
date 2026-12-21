import {cpSync,copyFileSync} from 'node:fs'
cpSync('public','dist',{recursive:true})
for(const route of ['404','exemplo','criar','entrar','painel','cancelar'])copyFileSync('public/index.html','dist/'+route+'.html')
