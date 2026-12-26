import {readFileSync,writeFileSync} from 'node:fs';
import {build} from 'esbuild';
// Reutilizar el escenario del juego mantiene la vista conceptual sincronizada.
const game=readFileSync('game.js','utf8');
const start=game.indexOf('const M=new Map()'),end=game.indexOf('const evidence=[]');
if(start<0||end<start)throw Error('No se encontró el bloque de escenario del juego');
let world=game.slice(start,end).replace(/box\(0,3\.5,0,cols\*S,\.12,rows\*S,0x202c38\);/,'');
world=world.replace(/^.*addArtScene\(T,\s*scene,\s*\{\s*pos,\s*open,\s*S\s*\}\).*$/gm,'');
world+='\nconst previewArt=addArtScene(T,scene,{pos,open,S});\n';
writeFileSync('preview-world.mjs',`import {addArtScene} from './art-scene.js';\nimport {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';\nimport {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';\nexport function createWorld(scene,T){\n${world}\nreturn {pos,S,open,map,previewArt};\n}\n`);
const bundle=await build({entryPoints:['preview-entry.js'],bundle:true,write:false,format:'iife',minify:true});
const js=bundle.outputFiles[0].text.replace(/<\/script/gi,'<\\/script');
writeFileSync('preview.html',readFileSync('preview-template.html','utf8').replace('/* PREVIEW_BUNDLE */',()=>js));
