const fs=require('fs'),vm=require('vm');
for(const file of ['index.html','menko-immo.html']){
 const html=fs.readFileSync(file,'utf8'); const re=/<script\b([^>]*)>([\s\S]*?)<\/script>/gi; let m,n=0;
 while((m=re.exec(html))){ if(/\bsrc\s*=/.test(m[1])||!m[2].trim()) continue; n++; try{new vm.Script(m[2],{filename:file+':inline-'+n});}catch(e){console.error(file,'inline script',n,'offset',m.index,'error',e.message,'stack',e.stack); const line=m[2].slice(0,e.pos||0).split('\n').length; console.error('near:',m[2].slice(Math.max(0,(e.pos||0)-180),(e.pos||0)+180)); process.exitCode=1;} }
}
