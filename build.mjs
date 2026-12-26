import { build } from 'esbuild';
import { readFileSync,writeFileSync } from 'node:fs';
let result=await build({entryPoints:['game.js'],bundle:true,write:false,format:'iife',minify:true,legalComments:'eof'});
let js=result.outputFiles[0].text.replace(/<\/script/gi,'<\\/script');
let html=readFileSync('template.html','utf8').replace('/* GAME_BUNDLE */',()=>js);
writeFileSync('index.html',html);
