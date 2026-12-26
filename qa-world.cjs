const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync('game.js','utf8');
const match=source.match(/const\s+map\s*=\s*(\[[\s\S]*?\])\s*;/);
assert.ok(match,'No se encontró el mapa del juego');
const map=vm.runInNewContext(match[1],Object.create(null),{timeout:100});
const width=map[0].length;
assert.ok(map.every(row=>row.length===width),'Filas de diferente longitud');
const open=(x,z)=>map[z]?.[x]==='.';
const start=[9,13],targets=[[2,1],[18,1],[18,12],[9,14],[9,11],[3,2],[17,2],[17,11],[9,7]];
assert.ok(open(...start),'Entrada bloqueada');
const queue=[start],visited=new Set([start.join(',')]);
for(let i=0;i<queue.length;i++){
 const [x,z]=queue[i];
 for(const [nx,nz] of [[x+1,z],[x-1,z],[x,z+1],[x,z-1]]){
  const key=nx+','+nz;
  if(open(nx,nz)&&!visited.has(key)){visited.add(key);queue.push([nx,nz])}
 }
}
for(const target of targets)assert.ok(visited.has(target.join(',')),'Destino inaccesible: '+target);
console.log('OK: mapa '+width+'×'+map.length+', '+visited.size+' celdas accesibles, pruebas, salida y anclas conectadas.');
