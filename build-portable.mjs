import {readdirSync,readFileSync,writeFileSync} from 'node:fs';
// Copias autónomas para demostraciones sin servidor.
const models={};
for(const file of readdirSync('assets'))if(file.endsWith('.glb')){
 models[file]='data:model/gltf-binary;base64,'+readFileSync('assets/'+file).toString('base64');
}
const embedded='<script>window.embeddedModels='+JSON.stringify(models)+';</script>';
for(const [input,output] of [['index.html','portable-game.html'],['preview.html','portable-preview.html']]){
 let html=readFileSync(input,'utf8').replace('</head>',()=>embedded+'</head>');
 writeFileSync(output,html);
}
console.log('Copias autónomas con '+Object.keys(models).length+' modelos.');
