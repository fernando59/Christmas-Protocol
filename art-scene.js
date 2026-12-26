/**
 * Decorative wall-mounted art for Christmas Protocol.
 * addArtScene(THREE, scene, {pos, open, S}) => updateArt(elapsed, mode).
 * pos(x,z) gives a Vector3 at floor level, open(x,z) tests the base grid.
 * No floor geometry, colliders, navigation or external assets are required.
 */
export function addArtScene(T, scene, {pos,open,S}) {
  const group=new T.Group();
  group.name='Christmas municipal wall art';
  scene.add(group);
  const palette={green:'#174c43',petrol:'#203543',gold:'#e2b45d',red:'#bd3831',wood:'#654638'};
  const faces=[];
  for(let z=0;z<16;z++)for(let x=0;x<21;x++)if(open(x,z)){
    for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]])if(!open(x+dx,z+dz)){
      let center=pos(x,z);center.add(new T.Vector3(dx,0,dz).multiplyScalar(S/2-.045));
      const angle=Math.atan2(-dx,-dz);
      faces.push({x,z,dx,dz,center,angle,key:[x,z,dx,dz].join(',')});
    }
  }
  function canvasTexture(draw) {
    const c=document.createElement('canvas');c.width=512;c.height=256;
    draw(c.getContext('2d'),c.width,c.height);
    const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;return t;
  }
  function base(ctx,w,h) {
    ctx.fillStyle=palette.petrol;ctx.fillRect(0,0,w,h);
    ctx.strokeStyle=palette.gold;ctx.lineWidth=7;ctx.strokeRect(7,7,w-14,h-14);
  }
  function signTexture(title,sub) {
    return canvasTexture((c,w,h)=>{
      base(c,w,h);c.textAlign='center';c.textBaseline='middle';
      c.fillStyle='#f5d489';c.font='bold 42px system-ui';c.fillText(title,w/2,101,w-42);
      c.fillStyle='#a9d2bd';c.font='bold 21px system-ui';c.fillText(sub,w/2,165,w-52);
      c.fillStyle=palette.red;c.fillRect(185,204,142,5);
    });
  }
  const flag=canvasTexture((c,w,h)=>{
    c.fillStyle=palette.green;c.fillRect(0,0,w,h);
    c.fillStyle='#f4eedb';c.fillRect(0,h/3,w,h/3);
    c.strokeStyle=palette.gold;c.lineWidth=9;c.strokeRect(5,5,w-10,h-10);
  });
  const vista=canvasTexture((c,w,h)=>{
    // Vista ilustrada de la Catedral y palmeras, con cielo de diciembre.
    const sky=c.createLinearGradient(0,0,0,h);sky.addColorStop(0,'#12243d');sky.addColorStop(1,'#55717b');
    c.fillStyle=sky;c.fillRect(0,0,w,h);
    c.fillStyle='#f4d283';c.beginPath();c.arc(395,44,19,0,Math.PI*2);c.fill();
    for(let i=0;i<34;i++){c.fillStyle='#f2dba4';c.fillRect((i*67+19)%w,(i*23+7)%105,2,2)}
    c.fillStyle='#20373e';c.fillRect(0,199,w,57);
    c.fillStyle='#d4af72';c.fillRect(142,128,228,70);
    for(let x of [142,328]){
      c.fillRect(x,87,42,111);c.beginPath();c.moveTo(x-5,87);c.lineTo(x+21,56);c.lineTo(x+47,87);c.fill();
      c.fillStyle='#43515b';c.fillRect(x+13,99,16,25);c.fillStyle='#d4af72';
    }
    c.beginPath();c.moveTo(180,128);c.lineTo(256,88);c.lineTo(332,128);c.fill();
    c.fillStyle='#564a42';c.fillRect(241,159,30,39);
    for(let x of [195,215,288,310]){c.fillStyle='#f4cc73';c.fillRect(x,143,9,15)}
    for(let x of [54,91,411,466]){
      let y=124+(x%4)*9;c.strokeStyle='#243a39';c.lineWidth=7;
      c.beginPath();c.moveTo(x-6,204);c.quadraticCurveTo(x+8,166,x,y);c.stroke();
      c.lineWidth=5;for(let a of [-2.9,-2.35,-1.6,-.8,-.2]){
        c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(x+Math.cos(a)*18,y+Math.sin(a)*15,x+Math.cos(a)*29,y+Math.sin(a)*8+9);c.stroke();
      }
    }
    c.strokeStyle=palette.gold;c.lineWidth=10;c.strokeRect(5,5,w-10,h-10);
    c.fillStyle='#344b51';c.fillRect(w/2-3,8,6,h-16);
  });
  const materials=new Map();
  function artMat(tex){
    if(!materials.has(tex))materials.set(tex,new T.MeshBasicMaterial({map:tex,side:T.FrontSide}));
    return materials.get(tex);
  }
  const frameMat=new T.MeshStandardMaterial({color:0x654638,roughness:.85});
  const frameGeo=new T.BoxGeometry(1,1,1);
  const used=new Set();
  function nearest(x,z){
    let best=null,score=Infinity;
    for(const f of faces){
      if(used.has(f.key))continue;
      let d=(f.x-x)**2+(f.z-z)**2;
      if(d<score){score=d;best=f}
    }
    if(best)used.add(best.key);return best;
  }
  function panel(f,tex,y,width,height){
    if(!f)return;
    const mount=new T.Group();mount.position.copy(f.center);mount.position.y=y;mount.rotation.y=f.angle;
    const frame=new T.Mesh(frameGeo,frameMat);frame.scale.set(width+.07,height+.07,.04);mount.add(frame);
    const face=new T.Mesh(new T.PlaneGeometry(width,height),artMat(tex));face.position.z=.025;mount.add(face);
    group.add(mount);
  }
  panel(nearest(9,13),signTexture('ALCALDÍA','SANTA CRUZ · RECEPCIÓN'),2.03,2.04,.78);
  panel(nearest(9,12),flag,1.94,1.55,.77);
  panel(nearest(8,11),vista,1.75,1.96,1.08);
  panel(nearest(3,3),signTexture('ARCHIVO','DOCUMENTOS · 24'),2.05,1.98,.72);
  panel(nearest(17,3),signTexture('NAVIDAD','EN LOS BARRIOS'),1.86,1.95,.8);
  panel(nearest(17,11),signTexture('DEPÓSITO','REGALOS · 24'),2.05,1.98,.72);
  panel(nearest(9,3),vista,1.7,1.96,1.08);
  panel(nearest(3,11),flag,1.8,1.55,.77);
  // Guirnaldas sobre caras de pared. Instancias para mantener pocos draw calls.
  const leaves=[],bulbs=[[],[],[]];
  const garlands=faces.filter(f=>((f.x*13+f.z*7+f.dx*3+f.dz*5)%5===0));
  for(const f of garlands){
    const right=new T.Vector3(Math.cos(f.angle),0,-Math.sin(f.angle));
    const front=new T.Vector3(-f.dx,0,-f.dz);
    for(let i=0;i<=16;i++){
      let u=i/16,pt=f.center.clone().addScaledVector(right,(u-.5)*(S-.22)).addScaledVector(front,.045);
      pt.y=3.13-Math.sin(u*Math.PI)*.17;
      leaves.push(pt);
      if(i%4===0){let b=pt.clone();b.y-=.105;bulbs[(i/4+f.x+f.z)%3].push(b)}
    }
  }
  const sphere=new T.SphereGeometry(1,6,5),dummy=new T.Object3D();
  function instances(points,r,material){
    if(!points.length)return;
    const m=new T.InstancedMesh(sphere,material,points.length);
    points.forEach((p,i)=>{dummy.position.copy(p);dummy.scale.setScalar(r);dummy.updateMatrix();m.setMatrixAt(i,dummy.matrix)});
    m.instanceMatrix.needsUpdate=true;group.add(m);
  }
  instances(leaves,.075,new T.MeshStandardMaterial({color:0x236747,roughness:1}));
  const bulbMats=[0xe2b45d,0xbd3831,0x57ae83].map(c=>new T.MeshStandardMaterial({color:c,emissive:c,emissiveIntensity:.65}));
  bulbs.forEach((points,i)=>instances(points,.061,bulbMats[i]));
  return function updateArt(elapsed,mode){
    const alarm=mode==='chase';
    bulbMats.forEach((m,i)=>{m.emissiveIntensity=alarm?.35:.65+Math.sin(elapsed*1.7+i*2)*.13});
  };
}
