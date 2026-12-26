import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { addArtScene } from './art-scene.js';
const $=s=>document.querySelector(s);
const scene=new T.Scene(), camera=new T.PerspectiveCamera(72,innerWidth/innerHeight,.08,90);
scene.background=new T.Color(0x111827); scene.fog=new T.FogExp2(0x111827,.042);
const renderer=new T.WebGLRenderer({antialias:true});
renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(Math.min(devicePixelRatio,1.25));
renderer.outputColorSpace=T.SRGBColorSpace;document.body.prepend(renderer.domElement);
const hemi=new T.HemisphereLight(0xb7d9ff,0x68454a,1.35);scene.add(hemi);
const flashlight=new T.SpotLight(0xffe6b4,55,22,.47,.45,1.4);
scene.add(flashlight,flashlight.target);
const M=new Map();
const villainMotion={time:{value:0},walk:{value:0},turn:{value:0}};
function animateVillainMesh(root){
 root.traverse(o=>{
  if(!o.isMesh||!o.geometry?.attributes.position)return;
  o.geometry.computeBoundingBox();
  let bounds=o.geometry.boundingBox;
  const low=bounds.min.y,height=Math.max(.001,bounds.max.y-low);
  const cx=(bounds.min.x+bounds.max.x)/2,cz=(bounds.min.z+bounds.max.z)/2,wide=Math.max(.001,(bounds.max.z-bounds.min.z)/2);
  const gl=n=>Number(n).toFixed(6);
  function animatedMaterial(original){
   let m=original.clone();
   m.onBeforeCompile=shader=>{
    shader.uniforms.uGait=villainMotion.time;shader.uniforms.uWalk=villainMotion.walk;shader.uniforms.uTurn=villainMotion.turn;
    shader.vertexShader='uniform float uGait; uniform float uWalk; uniform float uTurn;\n'+shader.vertexShader;
    // Deformación de vértices por zonas de cabeza, hombros y caderas.
    let deformation=`
     float h = clamp((position.y - (${gl(low)})) / ${gl(height)}, 0.0, 1.0);
     float lateral = (position.z - (${gl(cz)})) / ${gl(wide)};
     float side = clamp(lateral * 4.0, -1.0, 1.0);
     float wave = sin(uGait) * uWalk;
     float leg = (1.0 - smoothstep(0.36,0.49,h));
     float arm = smoothstep(0.48,0.78,abs(lateral)) * smoothstep(0.29,0.43,h) * (1.0-smoothstep(0.68,0.79,h));
     float swing = (leg * 0.42 - arm * 0.50) * wave * side;
     float pivotY = mix(${gl(low+height*.43)}, ${gl(low+height*.70)}, arm);
     float py = transformed.y - pivotY;
     float px = transformed.x - (${gl(cx)});
     transformed.y = pivotY + cos(swing)*py + sin(swing)*px;
     transformed.x = ${gl(cx)} - sin(swing)*py + cos(swing)*px;
     float turn = uTurn * smoothstep(0.73,0.88,h);
     vec2 headPos = transformed.xz - vec2(${gl(cx)},${gl(cz)});
     transformed.xz = vec2(${gl(cx)},${gl(cz)}) + mat2(cos(turn),-sin(turn),sin(turn),cos(turn))*headPos;
    `;
    shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n'+deformation);
   };
   m.customProgramCacheKey=()=> 'villain-rig-'+[low,height,cx,cz,wide].join('-');
   return m;
  }
  o.material=Array.isArray(o.material)?o.material.map(animatedMaterial):animatedMaterial(o.material);
 });
}

function mat(color,em=0){const key=color+':'+em;if(!M.has(key))M.set(key,new T.MeshStandardMaterial({color,emissive:em}));return M.get(key)}
function mesh(geo,col,x,y,z,parent=scene,em=0){let o=new T.Mesh(geo,mat(col,em));o.position.set(x,y,z);parent.add(o);return o}
const cube=new T.BoxGeometry(1,1,1);
function box(x,y,z,a,b,c,col,parent=scene,em=0){let o=mesh(cube,col,x,y,z,parent,em);o.scale.set(a,b,c);return o}
function ball(x,y,z,r,col,parent=scene,em=0){return mesh(new T.SphereGeometry(r,12,9),col,x,y,z,parent,em)}
function cone(x,y,z,r,h,col,parent=scene){return mesh(new T.ConeGeometry(r,h,12),col,x,y,z,parent)}
// Los GLB son una capa visual. El juego conserva sus figuras de respaldo.
const glbLoader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder),modelCache=new Map();
function loadModel(file,holder,backup,dimensions){
 if(location.protocol==='file:'&&!window.embeddedModels?.[file])return;
 if(!modelCache.has(file))modelCache.set(file,glbLoader.loadAsync(window.embeddedModels?.[file]||'assets/'+file).then(g=>g.scene).catch((error)=>{
  window.dispatchEvent(new CustomEvent('model-status',{detail:{file,loaded:false,reason:String(error)}}));
  console.info('Se mantiene el modelo provisional:',file);return null;
 }));
 modelCache.get(file).then(source=>{
  if(!source)return;
  const model=source.clone(true);
  const bounds=new T.Box3().setFromObject(model),size=bounds.getSize(new T.Vector3());
  if(!Number.isFinite(size.length())||size.length()===0)return;
  const scale=Math.min(...dimensions.map((v,i)=>v/Math.max(size.getComponent(i),.001)));
  model.scale.multiplyScalar(scale);
  const fitted=new T.Box3().setFromObject(model),center=fitted.getCenter(new T.Vector3());
  model.position.x-=center.x;model.position.z-=center.z;model.position.y-=fitted.min.y;
  if(file==='villano.glb'){
   animateVillainMesh(model);
   // Tripo exportó el frente hacia +X. El controlador usa +Z.
   let orientation=new T.Group();orientation.rotation.y=-Math.PI/2;
   orientation.add(model);holder.add(orientation);
  }else holder.add(model);
  backup.visible=false;
  window.dispatchEvent(new CustomEvent('model-status',{detail:{file,loaded:true}}));
 }).catch(()=>console.info('Se mantiene el modelo provisional:',file));
}
// Una celda mide 2,8 metros. Los puntos transitables forman oficinas y pasillos.
const map=[
'#####################',
'#.....#.......#.....#',
'#.....#.......#.....#',
'#.....#.......#.....#',
'#.........#.........#',
'###.#####.#.#####.###',
'#.........#.........#',
'#...................#',
'#.........#.........#',
'###.#####.#.#####.###',
'#.....#.......#.....#',
'#.....#.......#.....#',
'#.....#.......#.....#',
'#...........#.......#',
'#.....#.....#.......#',
'#####################'];
const S=2.8, rows=map.length,cols=map[0].length;
function open(x,z){return z>=0&&z<rows&&x>=0&&x<cols&&map[z][x]==='.'}
function pos(x,z){return new T.Vector3((x-cols/2+.5)*S,0,(z-rows/2+.5)*S)}
function cell(p){return [Math.floor(p.x/S+cols/2),Math.floor(p.z/S+rows/2)]}
const roomPoints={recepcion:[9,11],archivo:[3,2],tesoreria:[17,2],deposito:[17,11],pasillo:[9,7]};
function roomAt(p){
 let [x,z]=cell(p);
 if(!open(x,z))return null;
 if(x>=7&&x<=11&&z>=10&&z<=14)return 'recepcion';
 if(x>=1&&x<=5&&z>=1&&z<=4)return 'archivo';
 if(x>=15&&x<=19&&z>=1&&z<=4)return 'tesoreria';
 if(x>=15&&x<=19&&z>=10&&z<=14)return 'deposito';
 return 'pasillo';
}
// Conservamos las luminarias visibles y limitamos las luces que iluminan la escena.
const ceilingCandidates=[];
for(let z=0;z<rows;z++)for(let x=0;x<cols;x++)if(open(x,z)&&(x*7+z*3)%13===0)ceilingCandidates.push(x+','+z);
const ceilingLightCells=new Set(Array.from({length:Math.min(5,ceilingCandidates.length)},(_,i)=>ceilingCandidates[Math.floor(i*ceilingCandidates.length/Math.min(5,ceilingCandidates.length))]));
const wall=0x34505b,trim=0xb89b63,dark=0x202d39,wood=0x624035;
box(0,-.18,0,cols*S,.3,rows*S,0x384652);
box(0,3.5,0,cols*S,.12,rows*S,0x202c38);
for(let z=0;z<rows;z++)for(let x=0;x<cols;x++){
 let p=pos(x,z);
 if(!open(x,z)){
  box(p.x,1.65,p.z,S,3.3,S,wall);
  for(let [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]])if(open(x+dx,z+dz)){
   box(p.x+dx*(S/2+.015),.22,p.z+dz*(S/2+.015),dx?.045:S,.36,dz?.045:S,wood);
   box(p.x+dx*(S/2+.02),2.7,p.z+dz*(S/2+.02),dx?.05:S,.055,dz?.05:S,trim);
  }
 }else{
  box(p.x,-.015,p.z,S-.035,.025,S-.035,(x+z)%2?0x405260:0x445766);
  if((x*7+z*3)%13===0){
   box(p.x,3.35,p.z,1.3,.08,.45,0xffc471,scene,0x9b581d);
   if(ceilingLightCells.has(x+','+z)){let light=new T.PointLight(0xffbb75,9,8,2);light.position.set(p.x,2.9,p.z);scene.add(light)}
  }
 }
}
function gift(p,col=0xb92e3e,parent=scene){
 box(p.x,p.y+.28,p.z,.57,.56,.57,col,parent);
 box(p.x,p.y+.29,p.z,.12,.58,.59,trim,parent);
 box(p.x,p.y+.29,p.z,.59,.58,.1,trim,parent);
 ball(p.x,p.y+.62,p.z,.12,trim,parent);
}
function tree(p){
 box(p.x,.15,p.z,.95,.3,.95,wood);
 for(let i=0;i<3;i++)cone(p.x,.85+i*.59,p.z,1.05-i*.22,1.35,0x146e50);
 ball(p.x,2.55,p.z,.18,0xffd46c,scene,0x9d5c13);
 for(let i=0;i<14;i++){let a=i*2.4,y=.7+i*.115,r=.82-(y-.7)*.32;
 ball(p.x+Math.cos(a)*r,y,p.z+Math.sin(a)*r,.075,i%2?0xffca64:0xd83839,scene,i%2?0x805116:0x501010)}
}
tree(pos(10,11));
const giftHolder=new T.Group(),giftBackup=new T.Group();
giftHolder.position.copy(pos(10,12));scene.add(giftHolder);giftHolder.add(giftBackup);
gift(new T.Vector3(),0xb92e3e,giftBackup);loadModel('regalo.glb',giftHolder,giftBackup,[.75,.8,.75]);
gift(pos(8,12),0x2e9270);
// Escritorios pegados a los bordes de las oficinas.
for(let [x,z] of [[2,2],[4,2],[16,2],[18,2],[2,11],[4,11],[16,11],[18,11]]){
 let holder=new T.Group(),backup=new T.Group();holder.position.copy(pos(x,z));scene.add(holder);holder.add(backup);
 box(0,.82,0,1.65,.14,.83,wood,backup);
 for(let d of [-.62,.62])box(d,.4,0,.12,.8,.65,dark,backup);
 box(0,.99,0,.65,.12,.4,0xa28c71,backup);
 box(.35,1.2,-.15,.37,.35,.08,dark,backup);
 loadModel('escritorio.glb',holder,backup,[1.65,1.55,.95]);
}
const receptionHolder=new T.Group(),receptionBackup=new T.Group();
receptionHolder.position.copy(pos(8,11));scene.add(receptionHolder);receptionHolder.add(receptionBackup);
box(0,.55,0,1.75,1.1,.72,wood,receptionBackup);
box(0,1.13,0,1.9,.12,.82,trim,receptionBackup);
loadModel('modulo-recepcion.glb',receptionHolder,receptionBackup,[2.3,2.7,2.3]);
const updateArt=addArtScene(T,scene,{pos,open,S});
// Señales propias para distinguir los sectores.
for(let [cx,cz,title,color] of [[3,2,'ARCHIVO',0xe6ad62],[17,2,'TESORERÍA',0x6eb9ab],[17,11,'DEPÓSITO',0xc77d6e],[9,11,'RECEPCIÓN',0x8baed5]]){
 let foundFace=null;
 for(let r=0;r<4&&!foundFace;r++)for(let z=cz-r;z<=cz+r&&!foundFace;z++)for(let x=cx-r;x<=cx+r&&!foundFace;x++){
  if(!open(x,z))continue;
  let wall=[[1,0],[-1,0],[0,1],[0,-1]].find(([dx,dz])=>!open(x+dx,z+dz));
  if(wall)foundFace={x,z,wall};
 }
 if(!foundFace)continue;
 let {x,z,wall:[dx,dz]}=foundFace,p=pos(x,z);
 sign(title,new T.Vector3(p.x+dx*(S/2-.09),2.1,p.z+dz*(S/2-.09)),Math.atan2(-dx,-dz));
 
}

// Armarios de escondite junto a paredes. El punto de interacción queda en el pasillo.
const hidingSpots=[];
const lockerCells=[[3,3],[17,3],[3,12],[17,12],[9,4],[9,10]];
for(let [ex,ez] of [[2,1],[18,1],[18,12]]){
 let options=[];
 for(let z=1;z<rows-1;z++)for(let x=1;x<cols-1;x++){
  let d=Math.abs(x-ex)+Math.abs(z-ez);
  if(d<1||d>3||!open(x,z)||lockerCells.some(([a,b])=>a===x&&b===z))continue;
  if([[1,0],[-1,0],[0,1],[0,-1]].some(([dx,dz])=>!open(x+dx,z+dz)))options.push([x,z,d]);
 }
 options.sort((a,b)=>a[2]-b[2]);if(options.length)lockerCells.push(options[0].slice(0,2));
}
for(let [x,z] of lockerCells){
 if(!open(x,z))continue;
 let wall=[[0,-1],[1,0],[0,1],[-1,0]].find(([dx,dz])=>!open(x+dx,z+dz));
 if(!wall)continue;
 let p=pos(x,z),[dx,dz]=wall,g=new T.Group();
 g.position.set(p.x+dx*.83,0,p.z+dz*.83);
 g.rotation.y=Math.atan2(-dx,-dz);scene.add(g);
 box(0,.96,0,.9,1.92,.46,0x265a54,g);
 let hinge=new T.Group();hinge.position.set(-.39,0,.24);g.add(hinge);
 box(.39,.98,0,.78,1.72,.035,0x39776b,hinge);
 box(.66,1,.04,.055,.21,.06,trim,hinge);
 for(let i=0;i<3;i++)box(.32,1.55+i*.09,.03,.42,.025,.03,dark,hinge);
 box(0,1.89,.25,.78,.06,.045,0xffcf6b,g,0x72501d);
 hidingSpots.push({p:p.clone().add(new T.Vector3(-dx*.25,0,-dz*.25)),yaw:Math.atan2(dx,dz),hinge});
}
let pursuitGrace=0;
let hiddenSpot=null,captureRisk=0,wasSeen=false,heardUntil=0,lightUntil=0,lightScan=0,watchedLocker=null,lockerCheck=0;

// Decoración de diciembre, colocada en paredes para mantener libres los pasillos.
const wreathRing=new T.TorusGeometry(.32,.085,6,18);
for(let z=1;z<rows-1;z++)for(let x=1;x<cols-1;x++){
 if(!open(x,z)||(x*11+z*7)%9!==0)continue;
 let wall=[[1,0],[-1,0],[0,1],[0,-1]].find(([dx,dz])=>!open(x+dx,z+dz));
 if(!wall)continue;
 let [dx,dz]=wall,p=pos(x,z),decor=new T.Group();
 decor.position.set(p.x+dx*(S/2-.10),1.65,p.z+dz*(S/2-.10));
 decor.rotation.y=Math.atan2(-dx,-dz);scene.add(decor);
 let ring=new T.Mesh(wreathRing,mat(0x23754c));decor.add(ring);
 for(let i=0;i<4;i++){
  let a=i*Math.PI/2;ball(Math.cos(a)*.32,Math.sin(a)*.32,.07,.065,i%2?0xd83639:0xffce65,decor);
 }
 box(0,-.31,.08,.18,.13,.1,0xb92e3e,decor);
}
for(let [x,z] of [[2,3],[17,3],[3,12],[17,12],[8,10]]){
 let p=pos(x,z);
 gift(new T.Vector3(p.x-.38,0,p.z+.15),0xb92e3e);
 gift(new T.Vector3(p.x+.27,0,p.z-.18),0x2e9270);
}


// Luces de colores y reflejos suaves sobre el suelo.
const glowGeo=new T.CircleGeometry(1,24);
const glowMats=[0xffb953,0x55d9ae,0xff625a].map(color=>new T.MeshBasicMaterial({color,transparent:true,opacity:.12,depthWrite:false,blending:T.AdditiveBlending}));
for(let [x,z] of [[3,2],[17,2],[3,11],[17,11],[9,3],[9,11]]){
 let p=pos(x,z);
 if(x===9){let light=new T.PointLight(0xffc077,8,5,2);light.position.set(p.x,2.8,p.z);scene.add(light)}
 for(let j=0;j<3;j++){
  let o=new T.Mesh(glowGeo,glowMats[j]);o.rotation.x=-Math.PI/2;
  o.scale.set(.65,.65,1);o.position.set(p.x+(j-1)*.8,.012,p.z);scene.add(o);
  ball(p.x+(j-1)*.8,2.75,p.z,.12,[0xffc05b,0x50e89e,0xff5f4c][j],scene,[0x805516,0x12703c,0x852218][j]);
 }
}
// Guirnaldas y luces de Navidad en los pasillos.
for(let x=2;x<20;x++){
 let p=pos(x,7);ball(p.x,2.87,p.z-S*.43,.095,[0xff5449,0x62e99a,0xffd36b][x%3],scene,[0x8c1710,0x176b39,0x815010][x%3]);
}
function sign(text,p,angle=0){
 let cv=document.createElement('canvas');cv.width=512;cv.height=128;let ctx=cv.getContext('2d');
 ctx.fillStyle='#152835';ctx.fillRect(0,0,512,128);ctx.strokeStyle='#d9b873';ctx.lineWidth=8;ctx.strokeRect(4,4,504,120);
 ctx.fillStyle='#ffe7a5';ctx.font='bold 36px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(text,256,64);
 let tex=new T.CanvasTexture(cv);tex.colorSpace=T.SRGBColorSpace;
 let o=new T.Mesh(new T.PlaneGeometry(2.25,.56),new T.MeshBasicMaterial({map:tex,side:T.DoubleSide}));
 o.position.copy(p);o.rotation.y=angle;scene.add(o);
}
// Portal de evacuación sobre el muro norte de la salida.
let exit=pos(9,14),lockdown=false;
const portal=new T.Group();portal.position.set(exit.x,0,exit.z+.82);portal.rotation.y=Math.PI;scene.add(portal);
const portalMetal=0x263b43,brass=0xd9a753;
const exitGlow=new T.MeshStandardMaterial({color:0xffb74d,emissive:0xa95512,emissiveIntensity:1.8});
box(0,1.35,-.06,1.65,2.7,.22,portalMetal,portal);
for(let side of [-1,1]){
 box(side*.39,1.3,.075,.73,2.49,.12,0x285b53,portal);
 box(side*.39,1.31,.15,.60,1.96,.035,0x337469,portal);
 box(side*.15,1.18,.21,.08,.40,.10,brass,portal);
 box(side*.93,1.4,.02,.20,2.8,.32,brass,portal);
 let strip=new T.Mesh(new T.BoxGeometry(.055,2.48,.055),exitGlow);
 strip.position.set(side*.93,1.4,.20);portal.add(strip);
 for(let i=0;i<5;i++)box(side*.93,.32+i*.45,.205,.12,.045,.06,portalMetal,portal);
}
box(0,2.78,.02,2.1,.20,.34,brass,portal);
box(0,2.97,.04,2.25,.13,.35,portalMetal,portal);
sign('SALIDA · EVACUACIÓN',new T.Vector3(exit.x,2.92,exit.z+.59),Math.PI);
const exitLight=new T.PointLight(0xffb44a,6,6,2);exitLight.position.set(exit.x,2.35,exit.z-.2);scene.add(exitLight);
for(let i=0;i<4;i++){
 let z=exit.z-.3-i*.48;
 for(let side of [-1,1])box(exit.x+side*.78,.035,z,.10,.035,.27,0xffbd57,scene,0x6e390e);
}
box(exit.x,.025,exit.z+.48,1.8,.04,.30,brass);
const exitLamp=ball(exit.x,2.65,exit.z+.53,.11,0xffad48,scene,0x874710);
function setLockdown(active){
 lockdown=active;
 exitGlow.color.setHex(active?0x55efb0:0xffb74d);
 exitGlow.emissive.setHex(active?0x168354:0xa95512);
 exitLight.color.setHex(active?0x55efb0:0xffb44a);
 exitLamp.material=mat(active?0x55efb0:0xffad48,active?0x168354:0x874710);
}
function beacon(group,color,label){
 const ring=new T.Mesh(new T.TorusGeometry(.52,.045,8,32),new T.MeshBasicMaterial({color}));
 ring.rotation.x=Math.PI/2;ring.position.y=.08;group.add(ring);
 const shaft=new T.Mesh(new T.CylinderGeometry(.10,.38,2.5,16,1,true),new T.MeshBasicMaterial({color,transparent:true,opacity:.16,depthWrite:false,side:T.DoubleSide}));
 shaft.position.y=1.4;group.add(shaft);
 const canvas=document.createElement('canvas');canvas.width=512;canvas.height=128;
 const ctx=canvas.getContext('2d');ctx.fillStyle='#14232c';ctx.fillRect(4,8,504,112);
 ctx.strokeStyle='#'+color.toString(16).padStart(6,'0');ctx.lineWidth=7;ctx.strokeRect(5,9,502,110);
 ctx.font='bold 39px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#fff3ce';ctx.fillText(label,256,64,475);
 const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;
 const sprite=new T.Sprite(new T.SpriteMaterial({map:texture,transparent:true,depthWrite:false}));
 sprite.scale.set(2.15,.54,1);sprite.position.y=2.25;group.add(sprite);
}
const evidence=[];
for(let [x,z,label] of [[2,1,'Factura de regalos'],[18,1,'Lista de entregas'],[18,12,'Recibo irregular']]){
 let p=pos(x,z),group=new T.Group();scene.add(group);group.position.copy(p);
 box(0,.53,0,.7,.1,.48,0xffe7ab,group,0x3d2c12);
 box(0,.23,0,.5,.46,.34,wood,group);
 let marker=ball(0,1.65,0,.14,0xffcf59,group,0x996018);
 beacon(group,0xffcf59,'● PRUEBA');
 let l=new T.PointLight(0xffc05c,4,4);l.position.set(p.x,1.5,p.z);scene.add(l);
 evidence.push({p,group,marker,label,light:l,taken:false});
}
// Villano ficticio de bajo coste, con silueta legible.
const foe=new T.Group(),foeBackup=new T.Group();scene.add(foe);foe.add(foeBackup);
box(0,1.03,0,.67,.83,.37,0x7a2635,foeBackup);
box(0,1.08,.21,.13,.64,.06,trim,foeBackup);
ball(0,1.68,0,.29,0xd7a17d,foeBackup);
cone(0,2.02,0,.28,.52,0xa72c38,foeBackup);ball(0,2.29,0,.105,0xffeac9,foeBackup);
for(let s of [-1,1]){
 box(s*.18,.38,0,.22,.74,.27,dark,foeBackup);
 box(s*.46,1.02,0,.2,.67,.25,0x7a2635,foeBackup);
 ball(s*.46,.68,0,.12,0xd7a17d,foeBackup);
 ball(s*.105,1.72,.25,.055,0xff483c,foeBackup,0x9b1309);
}
loadModel('villano.glb',foe,foeBackup,[1.2,2.4,1.2]);
const foeLight=new T.PointLight(0xff3728,3,4);foeLight.position.set(0,1.6,.3);foe.add(foeLight);
const alertLight=new T.PointLight(0xff251c,0,18);scene.add(alertLight);
// Campo visual sobre el suelo, recortado por los muros.
const sightRays=32,sightGeo=new T.BufferGeometry();
const sightPositions=new Float32Array((sightRays+2)*3),sightIndices=[];
for(let i=0;i<sightRays;i++)sightIndices.push(0,i+1,i+2);
sightGeo.setIndex(sightIndices);
sightGeo.setAttribute('position',new T.BufferAttribute(sightPositions,3).setUsage(T.DynamicDrawUsage));
const sightMat=new T.MeshBasicMaterial({color:0xffb75b,transparent:true,opacity:.16,depthWrite:false,side:T.DoubleSide});
const sightCone=new T.Mesh(sightGeo,sightMat);sightCone.frustumCulled=false;scene.add(sightCone);
let showSight=false,sightTimer=0;
function updateSight(dt,range){
 sightCone.visible=showSight&&state==='playing';
 if(!sightCone.visible)return;
 sightMat.color.setHex(mode==='chase'?0xff5142:mode==='search'?0xffce65:0xffb75b);
 sightTimer-=dt;if(sightTimer>0)return;sightTimer=.14;
 let heading=foe.rotation.y+villainMotion.turn.value;
 sightPositions[0]=enemy.x;sightPositions[1]=.055;sightPositions[2]=enemy.z;
 let half=Math.acos(.35);
 for(let i=0;i<=sightRays;i++){
  let a=heading-half+2*half*i/sightRays,dx=Math.sin(a),dz=Math.cos(a),d=.2;
  while(d<range&&walkable(enemy.x+dx*d,enemy.z+dz*d,.10))d+=.4;
  let k=(i+1)*3;sightPositions[k]=enemy.x+dx*Math.max(0,d-.4);
  sightPositions[k+1]=.055;sightPositions[k+2]=enemy.z+dz*Math.max(0,d-.4);
 }
 sightGeo.attributes.position.needsUpdate=true;
}

const CLOAK_DURATION=2.5,CLOAK_COOLDOWN=22;
let aimYaw=0,aimPitch=0,cloakUntil=0,cloakReady=0;
let player=pos(9,13),yaw=0,pitch=0,enemy=pos(9,7),state='menu',mode='patrol',lastSeen=null,route=[],pathTimer=0,patrolIndex=0;
const difficulties={
 tranquilo:{patrol:1.65,search:2.55,chase:3.55,vision:10,hearing:11,memory:5},
 intenso:{patrol:2.2,search:3.3,chase:4.65,vision:13,hearing:15,memory:8},
 extremo:{patrol:2.65,search:4.0,chase:5.35,vision:15,hearing:18,memory:11}
};
let difficulty=difficulties.intenso;
const patrol=[[9,7],[3,7],[15,7],[9,3],[9,11]];
let seenTimer=3,elapsed=0,crouch=false,flash=true,found=0,lastRequests={},aiLine='',lineTimer=0,aiStatus='LOCAL';
let lastSeenRoom=null,observedCounts={},observationRoom=null,searchTarget=null,soundPulse=null,roundId=0,modeVersion=0;
const keys={};
let sprintToggle=false,hadPointerLock=false;
const movementKeys={w:'KeyW',a:'KeyA',s:'KeyS',d:'KeyD'};
function inputCode(event){
 let key=event.key?.toLowerCase();
 return movementKeys[key]||event.code||'';
}
let audioCtx=null,stepTimer=0,master=null,ambience=null,musicBus=null,musicNext=0,musicBar=0,enemyStep=0,heartbeat=0,bellTimer=9;
function audioOutput(){return master||audioCtx.destination}
function initSound(){
 if(!audioCtx||master)return;
 master=audioCtx.createGain();master.gain.value=Number($('#volume').value)/100;master.connect(audioCtx.destination);
 // Zumbido eléctrico continuo con dos frecuencias y ruido filtrado.
 ambience=audioCtx.createGain();ambience.gain.value=0;ambience.connect(master);
 musicBus=audioCtx.createGain();musicBus.gain.value=0;musicBus.connect(master);
 for(let freq of [60,120,180]){
  let osc=audioCtx.createOscillator(),g=audioCtx.createGain();osc.type='sine';osc.frequency.value=freq;
  g.gain.value=freq===60?.018:.005;osc.connect(g);g.connect(ambience);osc.start();
 }
 let b=audioCtx.createBuffer(1,audioCtx.sampleRate*3,audioCtx.sampleRate),a=b.getChannelData(0);
 for(let i=0;i<a.length;i++)a[i]=(Math.random()*2-1)*.04;
 let noise=audioCtx.createBufferSource(),filter=audioCtx.createBiquadFilter();
 noise.buffer=b;noise.loop=true;filter.type='lowpass';filter.frequency.value=180;noise.connect(filter);filter.connect(ambience);noise.start();
}
// Música ambiental original, generada con Web Audio.
const chords=[[146.83,220,261.63],[116.54,174.61,233.08],[98,146.83,207.65],[110,164.81,220]];
function musicNote(freq,start,duration,volume,type='sine'){
 let o=audioCtx.createOscillator(),g=audioCtx.createGain();
 o.type=type;o.frequency.value=freq;
 g.gain.setValueAtTime(.0001,start);g.gain.exponentialRampToValueAtTime(volume,start+Math.min(1.8,duration*.28));
 g.gain.exponentialRampToValueAtTime(.0001,start+duration);
 o.connect(g);g.connect(musicBus);o.start(start);o.stop(start+duration+.03);
}
function musicTick(){
 if(!musicBus)return;
 let t=audioCtx.currentTime,enabled=$('#music').checked;
 musicBus.gain.setTargetAtTime(enabled?(hiddenSpot?.22:mode==='chase'?.65:.38):0,t,.4);
 if(!enabled)return;
 if(musicNext<t||musicNext>t+9)musicNext=t+.1;
 if(musicNext<t+.25){
  let chord=chords[musicBar%chords.length];
  chord.forEach((f,i)=>musicNote(f,musicNext+i*.12,7,.018));
  musicNote(chord[(musicBar*2+1)%3]*4,musicNext+2.1,2.8,.012,'sine');
  musicBar++;musicNext=t+7.5;
 }
}
function spatialKnock(distance,pan){
 if(!audioCtx||!master)return;
 let t=audioCtx.currentTime,o=audioCtx.createOscillator(),g=audioCtx.createGain(),p=audioCtx.createStereoPanner();
 o.type='triangle';o.frequency.setValueAtTime(100,t);o.frequency.exponentialRampToValueAtTime(36,t+.19);
 g.gain.setValueAtTime(Math.max(.001,.19/(1+distance*.3)),t);g.gain.exponentialRampToValueAtTime(.001,t+.22);
 p.pan.value=Math.max(-1,Math.min(1,pan));o.connect(g);g.connect(p);p.connect(master);o.start(t);o.stop(t+.22);
}
function soundscape(dt,dist,moving){
 if(!audioCtx||!master)return;
 let t=audioCtx.currentTime;
 ambience.gain.setTargetAtTime(state==='playing'&&!hiddenSpot?1:state==='playing'?.3:0,t,.3);
 master.gain.setTargetAtTime(Number($('#volume').value)/100,t,.08);
 if(state!=='playing')return;
 musicTick();
 if(moving){
  enemyStep-=dt;
  if(enemyStep<=0){
   let relative=Math.atan2(enemy.x-player.x,enemy.z-player.z)+yaw;
   if(dist<20)spatialKnock(dist,-Math.sin(relative)*Math.min(1,dist/3));
   enemyStep=mode==='chase'?.23:mode==='search'?.35:.48;
  }
 }
 heartbeat-=dt;
 if((mode==='chase'||captureRisk>0)&&heartbeat<=0){
  tone(63,.12,.065,'sine');
  setTimeout(()=>{if(state==='playing')tone(55,.1,.045,'sine')},150);
  heartbeat=Math.max(.4,.9-captureRisk*.45);
 }
 bellTimer-=dt;
 if(bellTimer<=0){
  if(mode!=='chase'){tone(659,.65,.013);tone(988,.8,.006)}
  bellTimer=12+Math.random()*12;
 }
}

function tone(freq=440,d=.1,vol=.035,type='sine'){
 if(!audioCtx)return;let o=audioCtx.createOscillator(),v=audioCtx.createGain();
 o.type=type;o.frequency.value=freq;v.gain.setValueAtTime(vol,audioCtx.currentTime);v.gain.exponentialRampToValueAtTime(.001,audioCtx.currentTime+d);
 o.connect(v);v.connect(audioOutput());o.start();o.stop(audioCtx.currentTime+d);
}
// Golpe grave y roce de suela sintetizados en tiempo real.
function footstep(running){
 if(!audioCtx)return;
 const t=audioCtx.currentTime,d=running?.19:.14;
 let osc=audioCtx.createOscillator(),gain=audioCtx.createGain();
 osc.type='sine';osc.frequency.setValueAtTime(running?125:95,t);
 osc.frequency.exponentialRampToValueAtTime(38,t+d);
 gain.gain.setValueAtTime(running?.23:.075,t);gain.gain.exponentialRampToValueAtTime(.001,t+d);
 osc.connect(gain);gain.connect(audioOutput());osc.start(t);osc.stop(t+d);
 let length=Math.floor(audioCtx.sampleRate*d),buffer=audioCtx.createBuffer(1,length,audioCtx.sampleRate),data=buffer.getChannelData(0);
 for(let i=0;i<length;i++)data[i]=(Math.random()*2-1)*(1-i/length);
 let noise=audioCtx.createBufferSource(),filter=audioCtx.createBiquadFilter(),volume=audioCtx.createGain();
 noise.buffer=buffer;filter.type='lowpass';filter.frequency.value=running?850:480;
 volume.gain.value=running?.10:.035;noise.connect(filter);filter.connect(volume);volume.connect(audioOutput());noise.start(t);
}
function walkable(x,z,r=.24){
 for(let dx of [-r,r])for(let dz of [-r,r]){let [cx,cz]=cell({x:x+dx,z:z+dz});if(!open(cx,cz))return false}return true
}
function visible(a,b){
 let d=a.distanceTo(b),n=Math.ceil(d/.3);
 for(let i=1;i<n;i++){let t=i/n;if(!walkable(a.x+(b.x-a.x)*t,a.z+(b.z-a.z)*t,.08))return false}return true
}
function pathTo(a,b){
 let [sx,sz]=cell(a),[tx,tz]=cell(b);
 if(!open(sx,sz)||!open(tx,tz))return [];
 let q=[[sx,sz]],prev=new Map([[sx+','+sz,null]]),end=tx+','+tz;
 for(let i=0;i<q.length;i++){let [x,z]=q[i];if(x===tx&&z===tz)break;
  for(let [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){
   let nx=x+dx,nz=z+dz,k=nx+','+nz;
   if(open(nx,nz)&&!prev.has(k)){prev.set(k,[x,z]);q.push([nx,nz])}
  }
 }
 if(!prev.has(end))return [];
 let result=[],cur=[tx,tz];while(cur){result.push(pos(...cur));cur=prev.get(cur.join(','))}return result.reverse().slice(1)
}
function say(s){aiLine=s;lineTimer=4}
async function director(event){
 if(elapsed-(lastRequests[event]??-99)<(event==='lost'?2:8)||location.protocol==='file:'||window.staticGame||location.hostname.endsWith('.github.io'))return;
 lastRequests[event]=elapsed;
 let round=roundId,version=modeVersion;
 try{
  let res=await fetch('/api/director',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({event,proofs:found,seconds:Math.round(elapsed),lastSeenRoom,observedCounts:{...observedCounts}}),signal:AbortSignal.timeout(15000)});
  if(!res.ok)throw Error();let data=await res.json();
  if(round!==roundId||version!==modeVersion)return;
  if(data.source==='openai')aiStatus='OPENAI';
  if(data.source==='openai'&&typeof data.dialogue==='string'&&state==='playing')say(data.dialogue.slice(0,120));
  if(event==='win'&&state==='won'&&data.source==='openai'&&typeof data.dialogue==='string')$('#endText').textContent='Titular ficticio · '+data.dialogue.slice(0,120);
  if(event==='lost'&&state==='playing'&&mode==='search'&&!watchedLocker){
   if(data.action==='patrol')setMode('patrol');
   else if(data.action==='search_room'&&Object.hasOwn(roomPoints,data.room)&&(observedCounts[data.room]>0||data.room===lastSeenRoom)){
    let destination=pos(...roomPoints[data.room]);
    if(pathTo(enemy,destination).length||visible(enemy,destination)){searchTarget=destination;pathTimer=0}
   }
  }
 }catch{if(round===roundId)aiStatus='LOCAL'}
}
function setMode(next){if(mode!==next){mode=next;modeVersion++;pathTimer=0}}
function pauseGame(){
 if(state!=='playing')return;
 state='paused';sprintToggle=false;for(let k in keys)keys[k]=false;
 $('#pause').style.display='grid';$('#lockHint').style.display='none';
 if(master)master.gain.setTargetAtTime(0,audioCtx.currentTime,.08);
 if(document.pointerLockElement)document.exitPointerLock?.();
}
function resumeGame(){
 if(state!=='paused')return;
 $('#pause').style.display='none';state='playing';
 renderer.domElement.requestPointerLock?.();
}
function mainMenu(){
 state='menu';sprintToggle=false;for(let k in keys)keys[k]=false;document.body.classList.remove('inLocker','ended');$('#pause').style.display='none';$('#screen').style.display='flex';$('#end').style.display='none';
 if(master)master.gain.setTargetAtTime(0,audioCtx.currentTime,.08);
}
function reset(){
 difficulty=difficulties[$('#difficulty').value]||difficulties.intenso;
 sprintToggle=false;for(let k in keys)keys[k]=false;document.body.classList.remove('inLocker','ended');$('#pause').style.display='none';setLockdown(false);hiddenSpot=null;pursuitGrace=0;captureRisk=0;wasSeen=false;heardUntil=0;lightUntil=0;lightScan=0;watchedLocker=null;lockerCheck=0;enemyStep=0;heartbeat=0;bellTimer=9;musicNext=0;musicBar=0;roundId++;modeVersion=0;lastSeenRoom=null;observedCounts={};observationRoom=null;searchTarget=null;soundPulse=null;stepTimer=0;crouch=false;
 player.copy(pos(9,13));enemy.copy(pos(9,7));foe.rotation.y=0;yaw=0;pitch=0;aimYaw=0;aimPitch=0;cloakUntil=0;cloakReady=0;elapsed=0;found=0;mode='patrol';lastSeen=null;route=[];pathTimer=0;patrolIndex=0;seenTimer=0;flash=true;aiLine='';lineTimer=0;lastRequests={};aiStatus='LOCAL';
 evidence.forEach(e=>{e.taken=false;e.group.visible=true;e.light.intensity=4});state='playing';$('#screen').style.display='none';$('#end').style.display='none';
 try{audioCtx=audioCtx||new (window.AudioContext||window.webkitAudioContext)();audioCtx.resume();initSound()}catch{}
 renderer.domElement.requestPointerLock?.();
 director('start');
}
function finish(win){
 if(state!=='playing')return;
 state=win?'won':'lost';hiddenSpot=null;document.body.classList.remove('inLocker');document.body.classList.add('ended');
 if(ambience)ambience.gain.setTargetAtTime(0,audioCtx.currentTime,.2);
 if(musicBus)musicBus.gain.setTargetAtTime(0,audioCtx.currentTime,.3);
 document.exitPointerLock?.();$('#end').style.display='grid';
 $('#endTitle').textContent=win?'¡ATRAPADOS!':'¡TE DESCUBRIERON!';
 $('#endText').textContent=win?'Titular ficticio · ¡Los regalos de Navidad vuelven al barrio!':'El villano administrativo te encontró. Intenta otra vez y usa las oficinas para perderlo.';
 if(win)director('win');tone(win?740:110,.4,.05,win?'sine':'triangle');
}
$('#start').onclick=reset;$('#retry').onclick=reset;
$('#resume').onclick=resumeGame;$('#restart').onclick=reset;$('#mainMenu').onclick=mainMenu;
document.addEventListener('keydown',e=>{
 if(e.code==='Escape'&&state==='playing'){pauseGame();return}
 let code=inputCode(e);if(code)keys[code]=true;
 if(state==='playing'&&['KeyW','KeyA','KeyS','KeyD','ShiftLeft','ShiftRight','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Tab'].includes(code)&&!e.ctrlKey&&!e.metaKey&&!e.altKey)e.preventDefault();
 if(state!=='playing'||e.repeat)return;
 if(e.code==='KeyR'){sprintToggle=!sprintToggle;say(sprintToggle?'Carrera activada':'Carrera desactivada')}
 if(e.code==='KeyF'){flash=!flash;lightScan=0;tone(flash?550:330,.06);say(flash?'Linterna encendida':'Linterna apagada')}
 if(e.code==='KeyQ'&&elapsed>=cloakReady){
  cloakUntil=elapsed+CLOAK_DURATION;cloakReady=elapsed+CLOAK_COOLDOWN;
  if(mode==='chase'){searchTarget=lastSeen?.clone()||player.clone();setMode('search');seenTimer=difficulty.memory}
  say('Camuflaje navideño activado');tone(420,.16);
 }
 if(e.code==='KeyE'){
  if(hiddenSpot){hiddenSpot=null;document.body.classList.remove('inLocker');say('Saliste del armario');return}
  let shelter=hidingSpots.find(h=>h.p.distanceTo(player)<1.15);
  if(shelter&&enemy.distanceTo(player)>3){
   let toPlayer=player.clone().sub(enemy),distance=toPlayer.length();
   toPlayer.normalize();
   let viewAngle=foe.rotation.y+villainMotion.turn.value;
   let viewDir=new T.Vector3(Math.sin(viewAngle),0,Math.cos(viewAngle));
   let witnessed=elapsed>=cloakUntil&&distance<difficulty.vision+(lockdown?5:0)&&visible(enemy,player)&&(flash||distance<5)&&toPlayer.dot(viewDir)>.35;
   hiddenSpot=shelter;player.copy(shelter.p);soundPulse=null;
   if(witnessed){
    watchedLocker=shelter;lockerCheck=0;searchTarget=shelter.p.clone();
    setMode('search');seenTimer=Math.max(12,difficulty.memory);say('¡Te vio entrar! Está revisando el armario.');
   }
   aimYaw=shelter.yaw;yaw=aimYaw;aimPitch=0;pitch=0;document.body.classList.add('inLocker');
   if(mode==='chase'){searchTarget=lastSeen?.clone()||player.clone();setMode('search');seenTimer=difficulty.memory}
   say(witnessed?'¡Te vio entrar!':'Escondido · E para salir');return
  }
  let near=evidence.find(v=>!v.taken&&v.p.distanceTo(player)<2.2);
  if(near){near.taken=true;near.group.visible=false;near.light.intensity=0;found++;
   if(found===3){
    setLockdown(true);say('¡Archivo bloqueado! El villano está en alerta. Corre a la salida verde.');
    tone(330,.4,.07,'triangle');pathTimer=0;
    watchedLocker=null;
    if(mode!=='chase')setMode('patrol');
   }
   soundPulse=found<3?{position:player.clone(),radius:difficulty.hearing+3,expires:elapsed+1}:null;if(found<3)say('Prueba registrada: '+near.label);tone(780,.13);$('#record').classList.add('captured');$('#record').textContent='✓ PRUEBA GRABADA';clearTimeout(window.recordTimer);window.recordTimer=setTimeout(()=>{$('#record').classList.remove('captured');$('#record').textContent='● CÁMARA LISTA'},1400);director('proof')}
  else if(found===3&&exit.distanceTo(player)<2.3)finish(true);
 }
});
document.addEventListener('keyup',e=>{let code=inputCode(e);if(code)keys[code]=false});
document.addEventListener('mousemove',e=>{if(state==='playing'&&(document.pointerLockElement===renderer.domElement||(e.buttons===1&&e.target===renderer.domElement))){let sensitivity=Number($('#sensitivity').value)*.001;aimYaw-=Math.max(-80,Math.min(80,e.movementX))*sensitivity;aimPitch=Math.max(-1.35,Math.min(1.35,aimPitch-Math.max(-80,Math.min(80,e.movementY))*sensitivity));
 if(hiddenSpot){let delta=Math.atan2(Math.sin(aimYaw-hiddenSpot.yaw),Math.cos(aimYaw-hiddenSpot.yaw));aimYaw=hiddenSpot.yaw+Math.max(-.7,Math.min(.7,delta));aimPitch=Math.max(-.25,Math.min(.25,aimPitch))}}});
function captureMouse(event){
 if(event?.shiftKey){event.preventDefault();return}
 if(state!=='playing'||document.pointerLockElement)return;
 try{
  let request=renderer.domElement.requestPointerLock?.();
  if(request?.catch)request.catch(()=>{$('#lockHint').style.display='block'});
 }catch{$('#lockHint').style.display='block'}
}
renderer.domElement.addEventListener('click',captureMouse);
for(let event of ['mousedown','dblclick','contextmenu']){
 renderer.domElement.addEventListener(event,e=>{
  if(state==='playing'){e.preventDefault();e.stopPropagation()}
 });
}
window.addEventListener('blur',()=>{for(let k in keys)keys[k]=false;sprintToggle=false});
document.addEventListener('pointerlockerror',()=>{if(state==='playing')$('#lockHint').style.display='block'});
document.addEventListener('pointerlockchange',()=>{
 let locked=document.pointerLockElement===renderer.domElement;
 if(state==='playing'&&hadPointerLock&&!locked){hadPointerLock=false;pauseGame();return}
 hadPointerLock=locked;
 $('#lockHint').style.display=state==='playing'&&!locked?'block':'none';
});
function update(dt){
 elapsed+=dt;
 let smoothing=1-Math.exp(-dt*24);
 yaw+=(aimYaw-yaw)*smoothing;pitch+=(aimPitch-pitch)*smoothing;
 let cloaked=elapsed<cloakUntil;
 let hunt={vision:difficulty.vision+1.5+(lockdown?5:0),hearing:difficulty.hearing+3+(lockdown?7:0),
  chase:difficulty.chase+(lockdown?.85:0),search:difficulty.search+(lockdown?.7:0),
  patrol:difficulty.patrol+(lockdown?.4:0)};
 crouch=!!(keys.KeyC||keys.ControlLeft);
 let sprint=!!(keys.ShiftLeft||keys.ShiftRight||sprintToggle)&&!crouch,forward=+(keys.KeyW||keys.ArrowUp||false)- +(keys.KeyS||keys.ArrowDown||false);
 let side=Number(!!keys.KeyD)-Number(!!keys.KeyA);
 if(keys.ArrowLeft)aimYaw+=dt*1.8;if(keys.ArrowRight)aimYaw-=dt*1.8;
 let len=Math.hypot(forward,side)||1,speed=crouch?1.25:sprint?4.9:2.55;
 let dx=(-Math.sin(yaw)*forward+Math.cos(yaw)*side)/len*speed*dt;
 let dz=(-Math.cos(yaw)*forward-Math.sin(yaw)*side)/len*speed*dt;
 let oldX=player.x,oldZ=player.z;
 if(!hiddenSpot&&walkable(player.x+dx,player.z))player.x+=dx;
 if(!hiddenSpot&&walkable(player.x,player.z+dz))player.z+=dz;
 let blocked=!hiddenSpot&&(forward||side)&&Math.hypot(player.x-oldX,player.z-oldZ)<speed*dt*.15;
 $('#movementHint').textContent=hiddenSpot?'Presioná E para salir del armario':blocked?'Paso bloqueado · probá otra dirección':'';
 for(let code of ['KeyW','KeyA','KeyS','KeyD']){
  let keyEl=$('#'+code);if(keyEl)keyEl.classList.toggle('pressed',!!keys[code]);
 }
 if(!hiddenSpot&&(forward||side)&&Math.hypot(dx,dz)>0&&!crouch&&!cloaked){
  stepTimer-=dt;
  if(stepTimer<=0){
   footstep(sprint);
   soundPulse={position:player.clone(),radius:sprint?hunt.hearing:3.5,expires:elapsed+.4};
   stepTimer=sprint?.25:.48;
  }
 }
 let dist=enemy.distanceTo(player),toward=player.clone().sub(enemy).normalize();
 let lookYaw=foe.rotation.y+villainMotion.turn.value;
 let facing=new T.Vector3(Math.sin(lookYaw),0,Math.cos(lookYaw));
 let canSee=!hiddenSpot&&!cloaked&&dist<hunt.vision&&visible(enemy,player)&&(flash||dist<7)&&toward.dot(facing)>.35;
 if(canSee){
  pursuitGrace=3.5;
  if(!hiddenSpot){watchedLocker=null;lockerCheck=0}
  heardUntil=0;lightUntil=0;
  lastSeen=player.clone();lastSeenRoom=roomAt(player);seenTimer=3;
  if(lastSeenRoom!==observationRoom&&lastSeenRoom){observedCounts[lastSeenRoom]=(observedCounts[lastSeenRoom]||0)+1;observationRoom=lastSeenRoom}
  if(mode!=='chase'){setMode('chase');say('¡Te vieron! ¡Corre!');tone(185,.25,.055,'sawtooth');director('seen')}
 }else{
  observationRoom=null;
  if(mode==='chase'){
   pursuitGrace-=dt;
   if(pursuitGrace<=0||hiddenSpot||cloaked){searchTarget=lastSeen?.clone()||null;setMode('search');seenTimer=difficulty.memory;director('lost')}
  }
 }
 // El villano puede ver el punto iluminado aunque no vea al jugador.
 lightScan-=dt;
 if(flash&&!cloaked&&!hiddenSpot&&!canSee&&!watchedLocker&&mode!=='chase'&&lightScan<=0){
  lightScan=.9;
  let ray=new T.Vector3(-Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch));
  let spot=player.clone(),hit=false;
  for(let d=.4;d<=18;d+=.4){
   let x=player.x+ray.x*d,z=player.z+ray.z*d,y=1.62+ray.y*d;
   if(y<.08||y>3.25||!walkable(x,z,.08)){hit=true;break}
   spot.set(x,0,z);
  }
  let towardSpot=spot.clone().sub(enemy),spotDist=towardSpot.length();
  let inView=spotDist>1&&spotDist<hunt.vision+4&&towardSpot.normalize().dot(facing)>.15&&visible(enemy,spot);
  if(hit&&inView&&enemy.distanceTo(spot)>1.5){
   searchTarget=spot.clone();setMode('search');seenTimer=difficulty.memory+2;
   lightUntil=elapsed+difficulty.memory+2;heardUntil=0;
   if(mode!=='chase'&&elapsed>1)say('El villano vio la luz. Está investigando.');
  }
 }
 if(soundPulse&&elapsed<=soundPulse.expires&&enemy.distanceTo(soundPulse.position)<soundPulse.radius&&mode!=='chase'){
  searchTarget=soundPulse.position.clone();setMode('search');seenTimer=difficulty.memory;
  heardUntil=elapsed+difficulty.memory+2;seenTimer=difficulty.memory+2;soundPulse=null;
 }
 if(mode==='search'){seenTimer-=dt;if(seenTimer<=0&&!watchedLocker)setMode('patrol')}
 if(watchedLocker){
  searchTarget=watchedLocker.p.clone();if(mode!=='search'){setMode('search');seenTimer=12}
  if(enemy.distanceTo(watchedLocker.p)<1.35&&visible(enemy,watchedLocker.p)){
   lockerCheck+=dt;
   if(lockerCheck>=1.2){
    let caught=hiddenSpot===watchedLocker;watchedLocker=null;lockerCheck=0;
    if(caught){finish(false);$('#endText').textContent='El villano te vio entrar y revisó el armario.'}
    else{setMode('patrol')}
   }
  }else lockerCheck=0;
 }
 for(let spot of hidingSpots){
  let target=spot===watchedLocker&&lockerCheck>0?-1.2*Math.min(1,lockerCheck/.65):0;
  spot.hinge.rotation.y+=(target-spot.hinge.rotation.y)*Math.min(1,dt*10);
 }
 // Con la alarma activa, el villano camina hasta el acceso y lo custodia.
 let guardPost=pos(9,13);
 let target=mode==='chase'?(canSee?player:(lastSeen||player)):mode==='search'&&searchTarget?searchTarget:lockdown?guardPost:pos(...patrol[patrolIndex]);
 if(mode==='patrol'&&!lockdown&&enemy.distanceTo(target)<.55){patrolIndex=(patrolIndex+1)%patrol.length;target=pos(...patrol[patrolIndex]);pathTimer=0}
 pathTimer-=dt;if(pathTimer<=0){route=pathTo(enemy,target);pathTimer=mode==='patrol'?.5:.32}
 let oldEnemy=enemy.clone();
 let goal=visible(enemy,target)?target:route[0];
 if(goal){let v=goal.clone().sub(enemy);v.y=0;let d=v.length();if(d<.22&&route.length)route.shift();
  if(d>.08){
   v.normalize();
   let desired=Math.atan2(v.x,v.z);
   let turn=Math.atan2(Math.sin(desired-foe.rotation.y),Math.cos(desired-foe.rotation.y));
   let rate=mode==='chase'?5:3.6;
   foe.rotation.y+=Math.sign(turn)*Math.min(Math.abs(turn),rate*dt);
   let remaining=Math.atan2(Math.sin(desired-foe.rotation.y),Math.cos(desired-foe.rotation.y));
   let alignment=Math.max(0,Math.cos(remaining));
   let step=Math.min(d,dt*(mode==='chase'?hunt.chase:mode==='search'?hunt.search:hunt.patrol)*alignment);
   if(walkable(enemy.x+v.x*step,enemy.z+v.z*step))enemy.addScaledVector(v,step);
  }}
 if(lockdown&&mode==='patrol'&&enemy.distanceTo(guardPost)<.65){
  let scan= Math.PI+Math.sin(elapsed*1.4)*.95;
  let delta=Math.atan2(Math.sin(scan-foe.rotation.y),Math.cos(scan-foe.rotation.y));
  foe.rotation.y+=Math.max(-dt*2.5,Math.min(dt*2.5,delta));
 }
 let movingEnemy=enemy.distanceToSquared(oldEnemy)>.000001;
 villainMotion.time.value+=dt*(mode==='chase'?13:8);
 villainMotion.walk.value+=(Number(movingEnemy)-villainMotion.walk.value)*Math.min(1,dt*8);
 let lookAngle=Math.atan2(player.x-enemy.x,player.z-enemy.z)-foe.rotation.y;
 let headTarget=canSee?Math.max(-.7,Math.min(.7,Math.atan2(Math.sin(lookAngle),Math.cos(lookAngle)))):
  Math.sin(elapsed*(mode==='search'?1.9:1.1))*(mode==='search'?.65:.38);
 villainMotion.turn.value+=(headTarget-villainMotion.turn.value)*Math.min(1,dt*4);
 foe.position.copy(enemy);foe.position.y=movingEnemy?Math.abs(Math.sin(villainMotion.time.value))*.065:0;
 foe.rotation.z=movingEnemy?Math.sin(villainMotion.time.value*.5)*.045:0;
 foe.rotation.x=movingEnemy&&mode==='chase'?.08:0;
 soundscape(dt,dist,movingEnemy);
 updateSight(dt,flash?hunt.vision:5);
 let closeDanger=!hiddenSpot&&dist<1.4&&visible(enemy,player);
 captureRisk=Math.max(0,Math.min(1,captureRisk+(closeDanger?dt/1.6:-dt/2.2)));
 if(captureRisk>=1){finish(false)}
 if(canSee&&!wasSeen)tone(240,.18,.05,'triangle');
 wasSeen=canSee;
 let awareness=hiddenSpot?'ESCONDIDO':canSee?'¡TE ESTÁ VIENDO!':mode==='chase'?'SIGUE TU ÚLTIMA POSICIÓN':mode==='search'?(elapsed<lightUntil?'VIO LA LUZ · INVESTIGANDO':elapsed<heardUntil?'TE ESCUCHÓ · BUSCANDO':'TE ESTÁ BUSCANDO'):'SIN DETECTAR';
 $('#awareness').textContent=awareness;
 $('#awareness').className=canSee||captureRisk>0?'seen':mode==='search'?'searching':'';
 $('#riskBar').style.width=(1-captureRisk)*100+'%';
 $('#riskLabel').textContent=captureRisk>0?'Margen para escapar · '+Math.ceil((1-captureRisk)*100)+'%':'Margen para escapar · 100%';
 $('#lockerWarning').textContent=watchedLocker&&hiddenSpot?'Te vio entrar · '+(lockerCheck>0?'revisando el armario':'se acerca al armario'):'';
 $('#vignette').style.setProperty('--risk',String(captureRisk*.75));
 $('#remaining').textContent=(3-found)+' pruebas restantes';
 exitLight.intensity=lockdown?10+Math.sin(elapsed*2.5)*2:5;
 alertLight.position.set(player.x,2.5,player.z);alertLight.intensity=mode==='chase'?12+Math.sin(elapsed*9)*5:0;
 lineTimer=Math.max(0,lineTimer-dt);
 evidence.forEach(e=>{e.marker.position.y=1.65+Math.sin(elapsed*2)*.1});
 let near=evidence.find(e=>!e.taken&&e.p.distanceTo(player)<2.2);
 let shelter=hidingSpots.find(h=>h.p.distanceTo(player)<1.15);
 $('#prompt').textContent=hiddenSpot?'[ E ] SALIR DEL ESCONDITE':shelter&&enemy.distanceTo(player)>3?'[ E ] ESCONDERSE':near?'[ E ] GRABAR · '+near.label:found===3&&exit.distanceTo(player)<2.3?'E · Escapar':'';
 let waypointTarget=evidence.filter(e=>!e.taken).sort((a,b)=>a.p.distanceToSquared(player)-b.p.distanceToSquared(player))[0]?.p||exit;
 let dxTarget=waypointTarget.x-player.x,dzTarget=waypointTarget.z-player.z;
 let bearing=Math.atan2(-dxTarget,-dzTarget)-yaw;
 let direction=Math.atan2(Math.sin(bearing),Math.cos(bearing));
 let arrows=['↑','↖','←','↙','↓','↘','→','↗'];
 let sector=(Math.round(direction/(Math.PI/4))+8)%8;
 $('#waypoint').textContent=arrows[sector]+' · '+(found===3?'Salida':'Prueba cercana')+' · '+Math.round(waypointTarget.distanceTo(player))+' m';
 $('#progress').textContent=found+' / 3';
 $('#finalAlert').textContent=lockdown?'⚠ ALERTA FINAL · VILLANO EN ALERTA':'';
 $('#objective').textContent=found===3?'Llega a la salida verde':'Graba las pruebas de la oficina';
 $('#status').textContent=hiddenSpot?'ESCONDIDO':mode==='chase'?'PERSECUCIÓN':mode==='search'?'BUSCANDO':'SIGILO';
 $('#status').className=mode==='chase'?'danger':'';
 $('#dialogue').textContent=lineTimer>0?'“'+aiLine+'”':'';
 $('#ai').textContent='DIRECTOR · '+aiStatus;
 $('#flash').textContent=flash&&!cloaked?'F · LINTERNA ON':'F · LINTERNA OFF';
 let remaining=Math.max(0,cloakUntil-elapsed),cooldown=Math.max(0,cloakReady-elapsed);
 $('#cloak').textContent=remaining>0?'CAMUFLAJE · '+Math.ceil(remaining)+' s':cooldown>0?'RECARGA · '+Math.ceil(cooldown)+' s':'Q · CAMUFLAJE LISTO';
 $('#cloak').className=remaining>0?'active':'';
 $('#cloakBar').style.width=(remaining>0?remaining/CLOAK_DURATION:1-cooldown/CLOAK_COOLDOWN)*100+'%';
 $('#vignette').className=hiddenSpot?'':mode==='chase'?'alarm':'';
 drawMap();
}
function batchStaticBoxes(){
 const groups=new Map();
 for(let o of [...scene.children]){
  if(!o.isMesh||o.geometry!==cube||Array.isArray(o.material))continue;
  if(!groups.has(o.material))groups.set(o.material,[]);
  groups.get(o.material).push(o);
 }
 for(let [material,objects] of groups){
  if(objects.length<2)continue;
  let batch=new T.InstancedMesh(cube,material,objects.length);
  objects.forEach((o,i)=>{o.updateMatrix();batch.setMatrixAt(i,o.matrix);scene.remove(o)});
  batch.instanceMatrix.needsUpdate=true;scene.add(batch);
 }
}
batchStaticBoxes();
const minimap=$('#minimap'),mg=minimap.getContext('2d');
const mapBase=document.createElement('canvas');
mapBase.width=minimap.width;mapBase.height=minimap.height;
const baseCtx=mapBase.getContext('2d'),mapW=minimap.width/cols,mapH=minimap.height/rows;
baseCtx.fillStyle='#12232c';baseCtx.fillRect(0,0,mapBase.width,mapBase.height);
baseCtx.fillStyle='#41606a';
for(let z=0;z<rows;z++)for(let x=0;x<cols;x++)if(open(x,z))baseCtx.fillRect(x*mapW,z*mapH,mapW-1,mapH-1);
let lastMapDraw=-Infinity;
function drawMap(){
 let now=performance.now();if(now-lastMapDraw<150)return;lastMapDraw=now;
 let w=mapW,h=mapH;
 mg.drawImage(mapBase,0,0);
 function dot(p,col,r){let [x,z]=cell(p);mg.fillStyle=col;mg.beginPath();mg.arc((x+.5)*w,(z+.5)*h,r,0,Math.PI*2);mg.fill()}
 evidence.filter(e=>!e.taken).forEach(e=>dot(e.p,'#ffd16c',2.6));dot(exit,lockdown?'#62e49d':'#c8944e',3);
 dot(player,'#f4f7e9',3.5);if(mode==='chase'||lockdown)dot(enemy,'#ff5549',3);
}
let prev=performance.now();
const cameraDirection=new T.Vector3();
function frame(now){
 let dt=Math.min(.05,(now-prev)/1000);prev=now;
 if(state==='playing')update(dt);
 else sightCone.visible=false;
 camera.rotation.order='YXZ';camera.rotation.y=yaw;camera.rotation.x=pitch;
 camera.position.set(player.x,crouch?1.03:1.62,player.z);
 flashlight.visible=flash&&elapsed>=cloakUntil;flashlight.position.copy(camera.position);
 cameraDirection.set(0,0,-1).applyEuler(camera.rotation);flashlight.target.position.copy(camera.position).addScaledVector(cameraDirection,10);
 updateArt?.(elapsed,mode);renderer.render(scene,camera);requestAnimationFrame(frame);
}
window.addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight)});
drawMap();requestAnimationFrame(frame);
