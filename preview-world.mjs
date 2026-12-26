import {addArtScene} from './art-scene.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
export function createWorld(scene,T){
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

const previewArt=addArtScene(T,scene,{pos,open,S});

return {pos,S,open,map,previewArt};
}
