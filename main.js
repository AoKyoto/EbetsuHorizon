import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';
import { GLTFLoader } from 'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/loaders/GLTFLoader.js';
import * as W from './world.js';

const mount=document.querySelector('#game');
const scene=new THREE.Scene();
scene.background=new THREE.Color(0x9dbdce);
scene.fog=new THREE.Fog(0x9dbdce,75,270);
const camera=new THREE.PerspectiveCamera(65,innerWidth/innerHeight,.3,900);
const renderer=new THREE.WebGLRenderer({antialias:false, powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio,1.25));
renderer.setSize(innerWidth,innerHeight);
renderer.shadowMap.enabled=false;
mount.appendChild(renderer.domElement);

scene.add(new THREE.HemisphereLight(0xe5f4ff,0x52634c,2.0));
const sun=new THREE.DirectionalLight(0xfff0d8,2.2);sun.position.set(-45,75,-30);scene.add(sun);

// ---------- Look ----------
scene.background=new THREE.Color(0x91b9d0);
scene.fog=new THREE.FogExp2(0x91b9d0,.0019);
renderer.outputColorSpace=THREE.SRGBColorSpace;
renderer.toneMapping=THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure=1.12;
const mat=(color,extra={})=>new THREE.MeshStandardMaterial({color,roughness:.95,...extra});
const dummy=new THREE.Object3D();
// One draw call for many copies of the same shape.
function instances(geometry,material,list,place){
 const mesh=new THREE.InstancedMesh(geometry,material,list.length);
 list.forEach((item,i)=>{dummy.position.set(0,0,0);dummy.rotation.set(0,0,0);dummy.scale.set(1,1,1);place(item,dummy,i);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);});
 mesh.frustumCulled=false;scene.add(mesh);return mesh;
}

// ---------- Ground and roads ----------
const ground=new THREE.Mesh(new THREE.PlaneGeometry(1600,1600),mat(0x617d50));
ground.rotation.x=-Math.PI/2;ground.position.set(0,-.05,-130);scene.add(ground);
const unitBox=new THREE.BoxGeometry(1,1,1);
// A flat strip from (ax,az) to (bx,bz).
function strip(d,[ax,az,bx,bz,width,y],extend=0){
 d.position.set((ax+bx)/2,y,(az+bz)/2);d.rotation.y=Math.atan2(bx-ax,bz-az);d.scale.set(width,.01,Math.hypot(bx-ax,bz-az)+extend);
}
instances(unitBox,mat(0x34383e),W.SEGMENTS,(s,d,i)=>strip(d,[...s,W.ROAD_HALF*2,.01+(i%5)*.002],i<8?W.ROAD_HALF*2:2));
const white=[],yellow=[];
const ends=[W.GRID[0],W.GRID[1],W.GRID[2],W.GRID[3]];
for(const v of W.GRID){
 for(let i=0;i<3;i++){
  const a=ends[i]+10,b=ends[i+1]-10;
  // Edge lines, then a dashed centre line, stopping short of each intersection.
  for(const off of [-5.6,5.6]){white.push([v+off,a-3,v+off,b+3,.18,.03]);white.push([a-3,v+off,b+3,v+off,.18,.03]);}
  for(let p=a+4;p<b-6;p+=10){yellow.push([v,p,v,p+5,.18,.03]);yellow.push([p,v,p+5,v,.18,.03]);}
 }
}
for(const x of W.GRID)for(const z of W.GRID){
 // Zebra crossings and stop lines.
 for(let k=-4.5;k<=4.5;k+=1.5){
  if(z>W.GRID[0])white.push([x+k,z-9.5,x+k,z-7,.7,.032]);
  if(z<W.GRID[3])white.push([x+k,z+7,x+k,z+9.5,.7,.032]);
  if(x>W.GRID[0])white.push([x-9.5,z+k,x-7,z+k,.7,.032]);
  if(x<W.GRID[3])white.push([x+7,z+k,x+9.5,z+k,.7,.032]);
 }
 if(x>W.GRID[0])white.push([x-10.6,z-5.6,x-10.6,z,.45,.033]);
 if(x<W.GRID[3])white.push([x+10.6,z,x+10.6,z+5.6,.45,.033]);
}
for(let i=0;i<W.TOUGE.length-1;i+=2)yellow.push([...W.TOUGE[i],...W.TOUGE[i+1],.18,.035]);
instances(unitBox,mat(0xe9e6da),white,(s,d)=>strip(d,s));
instances(unitBox,mat(0xe6bd4a),yellow,(s,d)=>strip(d,s));

// ---------- Scenery (positions come from world.js, so hitboxes match) ----------
const buildingColors=[0xd9d2c4,0xb9715a,0x8fa3ad,0xc9b27c,0x9a9f9b];
const buildings=instances(unitBox,mat(0xffffff),W.BUILDINGS,(b,d)=>{d.position.set(b.x,b.h/2,b.z);d.scale.set(b.w,b.h,b.d);});
W.BUILDINGS.forEach((b,i)=>buildings.setColorAt(i,new THREE.Color(buildingColors[b.color])));
instances(unitBox,mat(0x3f4a57),W.BUILDINGS,(b,d)=>{d.position.set(b.x,b.h+.35,b.z);d.scale.set(b.w+.6,.7,b.d+.6);});
const windows=[];
for(const b of W.BUILDINGS)for(let y=2.2;y<b.h-1;y+=3){windows.push([b.x,y,b.z,b.w+.08,1.2,b.d*.8]);windows.push([b.x,y,b.z,b.w*.8,1.2,b.d+.08]);}
instances(unitBox,mat(0x2d4656,{roughness:.4}),windows,([x,y,z,w,h,depth],d)=>{d.position.set(x,y,z);d.scale.set(w,h,depth);});
const trunkGeo=new THREE.CylinderGeometry(.3,.4,2.4,6),trunkMat=mat(0x594333);
instances(trunkGeo,trunkMat,[...W.TREES,...W.BLOSSOMS],(t,d)=>d.position.set(t.x,1.2,t.z));
[0x244b3a,0x315c45,0x3c674b].forEach((color,k)=>instances(new THREE.ConeGeometry(2,6,7),mat(color),W.TREES.filter((_,i)=>i%3===k),(t,d,i)=>{d.position.set(t.x,4.8,t.z);d.scale.setScalar(.85+(i%5)*.08);}));
instances(new THREE.SphereGeometry(2.5,8,6),mat(0xf3a9bd),W.BLOSSOMS,(t,d)=>d.position.set(t.x,3.9,t.z));
instances(unitBox,mat(0xf0eee4),W.POSTS,(p,d)=>{d.position.set(p.x,.58,p.z);d.scale.set(.18,1.16,.18);});
instances(unitBox,mat(0xd84c3c,{emissive:0x40100a}),W.POSTS,(p,d)=>{d.position.set(p.x,.95,p.z);d.scale.set(.22,.2,.22);});
// Mountains ring the map, outside the drivable area.
const peaks=Array.from({length:30},(_,i)=>{const a=i/30*Math.PI*2;return{x:Math.sin(a)*(640+(i%3)*50),z:-130+Math.cos(a)*(660+(i%4)*40),h:110+(i*37)%90}});
instances(new THREE.ConeGeometry(1,1,7),mat(0x718b91),peaks,(p,d)=>{d.position.set(p.x,p.h/2-2,p.z);d.scale.set(p.h*1.1,p.h,p.h*1.1);});
const cloudMat=mat(0xf2f5f1);
for(let i=0;i<14;i++){
 const cloud=new THREE.Group();
 for(let j=0;j<4;j++){const puff=new THREE.Mesh(new THREE.SphereGeometry(6+(j%2)*3,8,6),cloudMat);puff.position.set(j*7,j%2*2,0);cloud.add(puff)}
 cloud.position.set(-400+(i*173)%800,85+(i*29)%45,-500+(i*241)%800);scene.add(cloud);
}

// ---------- Models ----------
const gltfLoader=new GLTFLoader();
// Scale a model to a given length and put its wheels on the ground, centred.
function fit(model,length){
 model.updateMatrixWorld(true);
 const bounds=new THREE.Box3().setFromObject(model),size=bounds.getSize(new THREE.Vector3()),center=bounds.getCenter(new THREE.Vector3());
 const inner=new THREE.Group();inner.add(model);inner.position.set(-center.x,-bounds.min.y,-center.z);
 const holder=new THREE.Group();holder.add(inner);holder.scale.setScalar(length/Math.max(size.x,size.y,size.z));
 return holder;
}
// Car models keep all wheels of one material in a single mesh. Split them into four
// wheels, each with its own pivot, so they can spin and the front pair can steer.
function rigWheels(model,pattern,frontSign){
 model.updateMatrixWorld(true);
 const parts=[];model.traverse(o=>{if(o.isMesh&&pattern.test(o.material.name))parts.push(o)});
 if(!parts.length)return[];
 const all=new THREE.Box3();parts.forEach(p=>all.expandByObject(p));const mid=all.getCenter(new THREE.Vector3());
 const quads=[[],[],[],[]];
 for(const part of parts){
  const geo=part.geometry.index?part.geometry.toNonIndexed():part.geometry.clone();
  geo.applyMatrix4(part.matrixWorld);
  const pos=geo.attributes.position,buckets=[[],[],[],[]];
  for(let i=0;i<pos.count;i+=3){
   const x=(pos.getX(i)+pos.getX(i+1)+pos.getX(i+2))/3,z=(pos.getZ(i)+pos.getZ(i+1)+pos.getZ(i+2))/3;
   buckets[(x>mid.x?1:0)+(z>mid.z?2:0)].push(i,i+1,i+2);
  }
  buckets.forEach((ids,q)=>{
   if(!ids.length)return;
   const piece=new THREE.BufferGeometry();
   for(const [name,attr] of Object.entries(geo.attributes)){
    const data=[];for(const i of ids)for(let c=0;c<attr.itemSize;c++)data.push(attr[['getX','getY','getZ','getW'][c]](i));
    piece.setAttribute(name,new THREE.Float32BufferAttribute(data,attr.itemSize));
   }
   quads[q].push(new THREE.Mesh(piece,part.material));
  });
  part.removeFromParent();
 }
 return quads.map((meshes,q)=>{
  if(!meshes.length)return null;
  const box=new THREE.Box3();meshes.forEach(m=>{m.geometry.computeBoundingBox();box.union(m.geometry.boundingBox)});
  const center=box.getCenter(new THREE.Vector3()),pivot=new THREE.Group(),spin=new THREE.Group();
  pivot.position.copy(center);pivot.add(spin);
  for(const m of meshes){m.geometry.translate(-center.x,-center.y,-center.z);spin.add(m)}
  model.add(pivot);
  return{pivot,spin,radius:(box.max.y-box.min.y)/2,front:(q>=2?1:-1)===frontSign};
 }).filter(Boolean);
}
// frontSign is the model's own forward axis; direction flips the spin to match it.
function turnWheels(wheels,scale,frontSign,speed,angle,dt){
 for(const w of wheels){
  w.spin.rotation.x+=frontSign*speed*dt/(w.radius*scale);
  if(w.front)w.pivot.rotation.y=-angle;
 }
}
function boxCar(color){
 const g=new THREE.Group();
 const body=new THREE.Mesh(new THREE.BoxGeometry(2,.7,4.3),mat(color));body.position.y=.75;g.add(body);
 const cabin=new THREE.Mesh(new THREE.BoxGeometry(1.6,.65,2),mat(0x263b49));cabin.position.set(0,1.4,.1);g.add(cabin);
 return g;
}

// Player: Honda Integra DC2. The source model faces +Z, so it is turned around.
const car=new THREE.Group();car.add(boxCar(0xe8e8e4));scene.add(car);
let playerWheels=[],playerScale=1;
gltfLoader.load('./honda_integra_dc2_type-r_1995.glb',(gltf)=>{
 const model=gltf.scene;
 playerWheels=rigWheels(model,/rubber|wheel_metal|brake_disc/i,1);
 const holder=fit(model,4.5);holder.rotation.y=Math.PI;playerScale=holder.scale.x;
 car.clear();car.add(holder);
},undefined,(error)=>console.error('Could not load the Integra GLB:',error));

// Traffic follows fixed loops in the left lane and waits for cars ahead.
const trafficFiles=['./toon_japan__nissan_silvia_s13.glb','./toon_japan__toyota_corolla_ae86.glb','./japanese_police_car_low_poly.glb'];
const traffic=trafficFiles.map((url,i)=>{
 const state=W.createTraffic(i,11+i*1.5);
 const view=new THREE.Group();view.add(boxCar([0x294d77,0xf0f0e8,0x22252a][i]));scene.add(view);
 const vehicle={state,view,wheels:[],scale:1};
 gltfLoader.load(url,(gltf)=>{
  const model=gltf.scene;
  if(url.includes('police')){
   // This file holds two cars side by side; keep one.
   model.updateMatrixWorld(true);
   const extra=[];model.traverse(o=>{if(o.isMesh&&new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3()).x>0)extra.push(o)});
   extra.forEach(o=>o.removeFromParent());
  }
  vehicle.wheels=rigWheels(model,/^(tire|disk|rims)$/i,-1);
  const holder=fit(model,4.3);vehicle.scale=holder.scale.x;
  view.clear();view.add(holder);
 },undefined,error=>console.warn('Traffic model unavailable:',url,error));
 return vehicle;
});

// Road signs from the sign pack. Plain posts stand in until the large file arrives.
const signViews=W.SIGNS.map(sign=>{
 const g=new THREE.Group();g.position.set(sign.x,0,sign.z);g.rotation.y=sign.yaw;
 const post=new THREE.Mesh(unitBox,mat(0xc9ccc8));post.scale.set(.1,3,.1);post.position.y=1.5;g.add(post);
 scene.add(g);return g;
});
gltfLoader.load('./japanese_road_signs_28_road_signs_and_more.glb',(gltf)=>{
 gltf.scene.updateMatrixWorld(true);
 const templates={};
 W.SIGNS.forEach((sign,i)=>{
  if(!(sign.type in templates)){
   const source=gltf.scene.getObjectByName(sign.type);
   if(!source){console.warn('Sign not found in pack:',sign.type);templates[sign.type]=null;return;}
   const copy=source.clone(true);
   source.matrixWorld.decompose(copy.position,copy.quaternion,copy.scale);
   const small=[];copy.traverse(o=>{if(o.isMesh&&/fix/i.test(o.material.name))small.push(o)});
   small.forEach(o=>o.removeFromParent());   // skip tiny bolts and clamps to save draw calls
   copy.updateMatrixWorld(true);
   const box=new THREE.Box3().setFromObject(copy),center=box.getCenter(new THREE.Vector3());
   copy.position.sub(new THREE.Vector3(center.x,box.min.y,center.z));
   const template=new THREE.Group();template.add(copy);template.scale.setScalar(1.4);templates[sign.type]=template;
  }
  if(templates[sign.type]){signViews[i].clear();signViews[i].add(templates[sign.type].clone(true));}
 });
},undefined,error=>console.warn('Sign pack unavailable:',error));

// Cherry Mountain stands beyond the eastern edge as a landmark.
gltfLoader.load('./cherry_mountain_-_super_drift_3d.glb',(gltf)=>{
 const holder=fit(gltf.scene,220);holder.position.set(470,-1,-200);scene.add(holder);
},undefined,error=>console.warn('Cherry Mountain unavailable:',error));
gltfLoader.load('./vending_machine2k_retro-futuristic.glb',(gltf)=>{
 const holder=fit(gltf.scene,2.5);holder.position.set(W.VENDING.x,0,W.VENDING.z);holder.rotation.y=Math.PI/2;scene.add(holder);
},undefined,error=>console.warn('Vending machine unavailable:',error));

// ---------- Minimap ----------
const map=document.createElement('canvas');map.width=map.height=180;
map.style.cssText='position:fixed;right:18px;top:110px;width:150px;height:150px;border-radius:10px;background:#0b1a22b0;pointer-events:none';
document.body.appendChild(map);
const mapCtx=map.getContext('2d');
const mapX=x=>90+x*.19,mapY=z=>90+(z+130)*.19;
function drawMap(){
 mapCtx.clearRect(0,0,180,180);mapCtx.strokeStyle='#cfd8dc';mapCtx.lineWidth=2;mapCtx.beginPath();
 for(const [ax,az,bx,bz] of W.SEGMENTS){mapCtx.moveTo(mapX(ax),mapY(az));mapCtx.lineTo(mapX(bx),mapY(bz));}
 mapCtx.stroke();
 mapCtx.fillStyle='#7ec8ff';for(const {state} of traffic)mapCtx.fillRect(mapX(state.x)-2,mapY(state.z)-2,4,4);
 mapCtx.save();mapCtx.translate(mapX(player.x),mapY(player.z));mapCtx.rotate(-player.heading);mapCtx.fillStyle='#ff5545';
 mapCtx.beginPath();mapCtx.moveTo(0,-7);mapCtx.lineTo(5,5);mapCtx.lineTo(-5,5);mapCtx.fill();mapCtx.restore();
}

// ---------- Controls and HUD ----------
const player={...W.START,speed:0,wheelAngle:0,isPlayer:true};
let cameraMode=0;const keys={};
let language='en';
const text=(id,value)=>document.querySelector(id).textContent=value;
function updateLanguage(){
 const ja=language==='ja';
 document.documentElement.lang=language;
 text('#locationMain',ja?'北海道・国道230号':'HOKKAIDO · ROUTE 230');
 text('#locationSub',ja?'定山渓エリア · インテグラ タイプR':'JOZANKEI AREA · INTEGRA TYPE R');
 text('#helpText',ja?'W / ↑ 前進　 S / ↓ ブレーキ・後退　 A D / ← → 操舵　 C カメラ　 R リセット':'W / ↑ DRIVE　 S / ↓ BRAKE · REVERSE　 A D / ← → STEER　 C CAMERA　 R RESET');
 text('#cameraLabel',ja?(cameraMode?'車内視点':'追従カメラ'):(cameraMode?'COCKPIT CAMERA':'CHASE CAMERA'));
 text('#languageToggle',ja?'English':'日本語');
}
document.querySelector('#languageToggle').addEventListener('click',()=>{language=language==='en'?'ja':'en';updateLanguage();});
addEventListener('keydown',e=>{
 const key=e.key.toLowerCase();if(['arrowup','arrowdown','arrowleft','arrowright',' '].includes(key))e.preventDefault();keys[key]=true;
 if(key==='c'&&!e.repeat){cameraMode=1-cameraMode;updateLanguage();}
 if(key==='r')Object.assign(player,W.START,{speed:0,wheelAngle:0});
});
addEventListener('keyup',e=>keys[e.key.toLowerCase()]=false);
addEventListener('blur',()=>{for(const key in keys)keys[key]=false});
updateLanguage();

// ---------- Loop ----------
const clock=new THREE.Clock();
function animate(){requestAnimationFrame(animate);const dt=Math.min(clock.getDelta(),.04);
 const states=[player,...traffic.map(t=>t.state)];
 for(const vehicle of traffic){
  const s=vehicle.state;
  W.stepTraffic(s,dt,states);
  vehicle.view.position.set(s.x,0,s.z);vehicle.view.rotation.y=s.heading;
  turnWheels(vehicle.wheels,vehicle.scale,-1,s.speed,0,dt);
 }
 const input={
  throttle:keys.w||keys.arrowup,brake:keys.s||keys.arrowdown,
  steer:(keys.d||keys.arrowright?1:0)-(keys.a||keys.arrowleft?1:0)
 };
 W.stepCar(player,input,dt,traffic.map(t=>t.state));
 car.position.set(player.x,0,player.z);car.rotation.y=player.heading;
 turnWheels(playerWheels,playerScale,1,player.speed,player.wheelAngle,dt);
 const sin=Math.sin(player.heading),cos=Math.cos(player.heading);
 if(cameraMode===0){
  // Locked chase camera: always the same distance behind the car.
  camera.position.set(player.x+sin*8.5,3.8,player.z+cos*8.5);
  camera.lookAt(player.x-sin*4,1,player.z-cos*4);
 }else{camera.position.set(player.x,1.55,player.z);camera.rotation.set(0,player.heading,0);}
 text('#speed',String(Math.round(Math.abs(player.speed)*3.6)).padStart(3,'0'));
 text('#gear',player.speed<-.3?'R':player.speed>.3?'D':'N');
 drawMap();renderer.render(scene,camera);
}
animate();
addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight)});
