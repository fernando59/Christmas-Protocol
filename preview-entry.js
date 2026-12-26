import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {createWorld} from './preview-world.mjs';
const scene=new T.Scene();
scene.background=new T.Color(0x26384a);scene.fog=new T.FogExp2(0x26384a,.007);
const renderer=new T.WebGLRenderer({antialias:true});
renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));renderer.setSize(innerWidth,innerHeight);
renderer.outputColorSpace=T.SRGBColorSpace;renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
document.body.prepend(renderer.domElement);
const loadedModels=new Set();
window.addEventListener('model-status',e=>{
 if(e.detail.loaded)loadedModels.add(e.detail.file);
 const badge=document.querySelector('#assetStatus');
 if(badge){
  badge.textContent=loadedModels.size?'GLB cargados · '+[...loadedModels].join(', '):'Geometría provisional';
  if(!e.detail.loaded&&e.detail.file==='modulo-recepcion.glb')badge.title=e.detail.reason||'';
  if(!loadedModels.size&&!e.detail.loaded&&e.detail.file==='modulo-recepcion.glb')badge.textContent='Recepción GLB no disponible · '+String(e.detail.reason).slice(0,100);
 }
});
scene.add(new T.HemisphereLight(0xcce6ff,0x95705a,2.5));
let key=new T.DirectionalLight(0xffe3b0,2.8);key.position.set(12,24,15);key.castShadow=true;
key.shadow.mapSize.set(1024,1024);Object.assign(key.shadow.camera,{left:-40,right:40,top:35,bottom:-35,near:1,far:100});key.shadow.camera.updateProjectionMatrix();key.shadow.bias=-.0005;scene.add(key);
const beforeWorld=scene.children.length;
const world=createWorld(scene,T);
const worldNodes=scene.children.slice(beforeWorld);
const gallery=new T.Group();scene.add(gallery);gallery.visible=false;
const platform=new T.Mesh(new T.CylinderGeometry(1.65,1.8,.22,48),new T.MeshStandardMaterial({color:0x203543,roughness:.65}));
platform.position.y=-.11;platform.receiveShadow=true;gallery.add(platform);
const rim=new T.Mesh(new T.TorusGeometry(1.61,.025,8,64),new T.MeshStandardMaterial({color:0xe2b45d,emissive:0x392306}));
rim.rotation.x=Math.PI/2;rim.position.y=.005;gallery.add(rim);
let galleryModel=null,galleryRequest=0;
const galleryLoader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
async function showModel(file){
 const token=++galleryRequest,badge=document.querySelector('#assetStatus');
 if(galleryModel){gallery.remove(galleryModel);galleryModel=null}
 badge.textContent='Cargando modelo…';
 const url=window.embeddedModels?.[file]||(location.protocol==='file:'?null:'assets/'+file);
 if(!url){badge.textContent='Modelo pendiente';return}
 try{
  let gltf=await galleryLoader.loadAsync(url);
  if(token!==galleryRequest)return;
  let model=gltf.scene,box=new T.Box3().setFromObject(model),size=box.getSize(new T.Vector3());
  if(!size.length())throw Error('Modelo vacío');
  let scale=Math.min(2.5/Math.max(size.x,.001),2.6/Math.max(size.y,.001),2.5/Math.max(size.z,.001));
  model.scale.multiplyScalar(scale);box.setFromObject(model);let center=box.getCenter(new T.Vector3());
  model.position.x-=center.x;model.position.z-=center.z;model.position.y-=box.min.y;
  model.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true}});
  gallery.add(model);galleryModel=model;badge.textContent='GLB cargado · '+file;
 }catch{if(token===galleryRequest)badge.textContent='Modelo pendiente o no disponible'}
}
const wallMeshes=[];
scene.traverse(o=>{
 if(o.isMesh){
  let s=o.scale;
  if(Math.abs(s.x-world.S)<.01&&Math.abs(s.z-world.S)<.01&&Math.abs(s.y-3.3)<.01)wallMeshes.push({o,y:o.position.y,sy:s.y});
  if(o.geometry?.type==='BoxGeometry'&&s.x*s.y*s.z>.12){o.castShadow=true;o.receiveShadow=true}
 }
});
let baseLights=[];scene.traverse(o=>{if(o.isPointLight||o.isSpotLight)baseLights.push([o,o.intensity,o.color.clone()])});
const alarm=new T.PointLight(0xff3225,0,25,1.5);scene.add(alarm);
const camera=new T.PerspectiveCamera(58,innerWidth/innerHeight,.08,180);
const controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true;controls.dampingFactor=.08;controls.maxPolarAngle=Math.PI*.49;
let current='reception',alert=false,anim=null;
const presets={
 overview:{cell:[10,7],offset:[35,31,40],title:'Plano general',desc:'Alcaldía ficticia en Nochebuena. Explorá el recorrido y las oficinas desde arriba.'},
 reception:{cell:[9,11],camera:[9,14],title:'Recepción navideña',desc:'Madera, verde botella y detalles dorados. La decoración guía el recorrido hacia el árbol.'},
 hall:{cell:[7,7],camera:[3,7],title:'Pasillo central',desc:'Luz cálida de Navidad y sombras azuladas. En alerta, el rojo anuncia la persecución.'},
 archive:{cell:[3,2],camera:[3,4],title:'Archivo municipal',desc:'Oficina de investigación con escritorios, documentos y pruebas navideñas.'}
};
function selectView(id,instant=false){
 const models=id==='models';
 for(let o of worldNodes)o.visible=!models;
 gallery.visible=models;
 document.querySelector('#galleryMenu').style.display=models?'block':'none';
 if(models){
  current=id;document.querySelectorAll('[data-view]').forEach(b=>b.classList.toggle('active',b.dataset.view===id));
  document.querySelector('#caption strong').textContent='Galería de modelos';
  document.querySelector('#caption span').textContent='Elegí un modelo y arrastrá para girarlo.';
  controls.minDistance=2;controls.maxDistance=12;
  camera.position.set(3,2.3,4.6);controls.target.set(0,1.15,0);controls.update();anim=null;
  showModel(document.querySelector('#modelSelect').value);return;
 }
 current=id;let p=presets[id],target=world.pos(...p.cell);target.y=id==='overview'?.2:1.15;
 let position=p.camera?world.pos(...p.camera):target.clone().add(new T.Vector3(...p.offset));
 if(p.camera){position.y=1.65;target.y=1.35}
 for(let w of wallMeshes){w.o.scale.y=id==='overview'?1.12:w.sy;w.o.position.y=id==='overview'?.56:w.y}
 controls.minDistance=id==='overview'?12:1.4;controls.maxDistance=id==='overview'?85:12;
 document.querySelectorAll('[data-view]').forEach(b=>b.classList.toggle('active',b.dataset.view===id));
 document.querySelector('#caption strong').textContent=p.title;document.querySelector('#caption span').textContent=p.desc;
 alarm.position.copy(target).add(new T.Vector3(0,2,0));
 if(instant){camera.position.copy(position);controls.target.copy(target);controls.update();anim=null}
 else anim={start:performance.now(),from:camera.position.clone(),to:position,fromTarget:controls.target.clone(),toTarget:target};
}
function lighting(on){
 alert=on;document.querySelector('#night').classList.toggle('active',!on);document.querySelector('#alert').classList.toggle('active',on);
 for(let [l,i,col] of baseLights){l.intensity=on?i*.52:i;l.color.copy(col)}
 alarm.intensity=on?32:0;scene.background.set(on?0x342027:0x26384a);scene.fog.color.copy(scene.background);
 key.intensity=on?1.2:2.8;
}
controls.addEventListener('start',()=>anim=null);
document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>selectView(b.dataset.view));
document.querySelector('#reset').onclick=()=>selectView(current);
document.querySelector('#modelSelect').onchange=e=>showModel(e.target.value);
document.querySelector('#night').onclick=()=>lighting(false);document.querySelector('#alert').onclick=()=>lighting(true);
selectView('reception',true);
window.addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight)});
function frame(t){
 world.previewArt?.(t/1000,alert?'chase':'patrol');
 if(anim){let f=Math.min(1,(t-anim.start)/650);f=f*f*(3-2*f);camera.position.lerpVectors(anim.from,anim.to,f);controls.target.lerpVectors(anim.fromTarget,anim.toTarget,f);if(f>=1)anim=null}
 if(alert)alarm.intensity=28+Math.sin(t*.006)*5;
 controls.update();renderer.render(scene,camera);requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
