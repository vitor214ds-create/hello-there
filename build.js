import {cpSync,copyFileSync} from 'node:fs'
cpSync('public','dist',{recursive:true})
for(const route of ['privacidade','404','simular','exemplo','criar','entrar','painel','cancelar'])copyFileSync('public/index.html','dist/'+route+'.html')
