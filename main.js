import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';
import { GLTFLoader } from 'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/loaders/GLTFLoader.js';

const mount=document.querySelector('#game');
const scene=new THREE.Scene();
scene.background=new THREE.Color(0x9dbdce);
scene.fog=new THREE.Fog(0x9dbdce,75,270);
const camera=new THREE.PerspectiveCamera(65,innerWidth/innerHeight,.1,600);
const renderer=new THREE.WebGLRenderer({antialias:false, powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio,1.25));
renderer.setSize(innerWidth,innerHeight);
renderer.shadowMap.enabled=false;
mount.appendChild(renderer.domElement);

scene.add(new THREE.HemisphereLight(0xe5f4ff,0x52634c,2.0));
const sun=new THREE.DirectionalLight(0xfff0d8,2.2);sun.position.set(-45,75,-30);sun.castShadow=true;scene.add(sun);

// Endless-feeling scenic Hokkaido road: gentle procedural bends.
const roadMat=new THREE.MeshStandardMaterial({color:0x30343a,roughness:.96});
const edgeMat=new THREE.MeshStandardMaterial({color:0xe5e2d6});
const dashMat=new THREE.MeshStandardMaterial({color:0xe9e4ce});
function roadX(z){return 9*Math.sin(z*.0028)+3.5*Math.sin(z*.0061)}
function roadSlope(z){return (roadX(z+1)-roadX(z-1))*.5}
const roadPositions=[],roadIndices=[],edgeL=[],edgeR=[];
const roadLength=3600,roadSteps=900;
for(let i=0;i<=roadSteps;i++){
 const z=180-i*(roadLength/roadSteps),x=roadX(z),w=6;
 roadPositions.push(x-w,0,z,x+w,0,z);
 edgeL.push(x-w+.22,.035,z,x-w+.22,.035,z-.04);
 edgeR.push(x+w-.22,.035,z,x+w-.22,.035,z-.04);
 if(i<roadSteps){const n=i*2;roadIndices.push(n,n+1,n+2,n+1,n+3,n+2)}
}
const roadGeo=new THREE.BufferGeometry();
roadGeo.setAttribute('position',new THREE.Float32BufferAttribute(roadPositions,3));roadGeo.setIndex(roadIndices);roadGeo.computeVertexNormals();
const road=new THREE.Mesh(roadGeo,roadMat);road.receiveShadow=true;scene.add(road);
function makeLine(points,material){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(points,3));const m=new THREE.Line(g,material);scene.add(m)}
const leftPts=[],rightPts=[];
for(let z=180;z>-3420;z-=4){const x=roadX(z);leftPts.push(x-5.65,.045,z);rightPts.push(x+5.65,.045,z)}
makeLine(leftPts,edgeMat);makeLine(rightPts,edgeMat);
// Broken centre line follows every bend.
for(let z=170;z>-3420;z-=18){const x=roadX(z);const d=new THREE.Mesh(new THREE.BoxGeometry(.14,.025,7),dashMat);d.position.set(x,.045,z);scene.add(d)}
// Hokkaido atmosphere: layered mountain silhouettes, soft clouds and roadside details.
scene.background=new THREE.Color(0x91b9d0);
scene.fog=new THREE.FogExp2(0x91b9d0,.00165);
renderer.outputColorSpace=THREE.SRGBColorSpace;
renderer.toneMapping=THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure=1.12;
sun.castShadow=false;
const mountainMats=[0x718b91,0x82999a,0x9aaba4].map(color=>new THREE.MeshStandardMaterial({color,roughness:1}));
for(let i=0;i<22;i++){
 const z=-120-i*145;
 for(const side of [-1,1]){
  const h=65+Math.random()*65,w=65+Math.random()*65;
  const mountain=new THREE.Mesh(new THREE.ConeGeometry(w,h,7),mountainMats[i%mountainMats.length]);
  mountain.position.set(roadX(z)+side*(190+Math.random()*100),h*.43,z);
  mountain.rotation.y=Math.random()*1.5;scene.add(mountain);
 }
}
// Puffy distant clouds, kept simple for browser performance.
const cloudMat=new THREE.MeshStandardMaterial({color:0xf2f5f1,roughness:1});
for(let i=0;i<15;i++){
 const cloud=new THREE.Group();
 for(let j=0;j<4;j++){const puff=new THREE.Mesh(new THREE.SphereGeometry(5+Math.random()*3,8,6),cloudMat);puff.position.set(j*6,Math.random()*2,Math.random()*2);cloud.add(puff)}
 cloud.position.set(-260+Math.random()*520,65+Math.random()*45,-250-Math.random()*2700);cloud.scale.setScalar(.8+Math.random()*.8);scene.add(cloud);
}
// Lightweight XZ hitboxes for solid roadside scenery.
const staticHitboxes=[];
function addStaticHitbox(x,z,radius){staticHitboxes.push({x,z,radius});}
// Car footprint: half width and half length, used by every collision check.
const CAR_HALF_W=.95,CAR_HALF_L=2.2;
function overlapsStatic(x,z){
 return staticHitboxes.some(hit=>{
  if(hit.box)return x+CAR_HALF_W>hit.box.min.x&&x-CAR_HALF_W<hit.box.max.x&&z+CAR_HALF_L>hit.box.min.z&&z-CAR_HALF_L<hit.box.max.z;
  return Math.hypot(Math.max(Math.abs(hit.x-x)-CAR_HALF_W,0),Math.max(Math.abs(hit.z-z)-CAR_HALF_L,0))<hit.radius;
 });
}
// True if a box reaches into the drivable part of the road (lane offset is limited to 4.4).
function blocksRoad(box){
 for(let z=box.min.z-CAR_HALF_L;z<=box.max.z+CAR_HALF_L;z+=1){
  if(box.min.x<roadX(z)+4.4+CAR_HALF_W&&box.max.x>roadX(z)-4.4-CAR_HALF_W)return true;
 }
 return false;
}

// White roadside guide posts make the road feel like a real Hokkaido route.
const postMat=new THREE.MeshStandardMaterial({color:0xf0eee4});
const reflectorMat=new THREE.MeshStandardMaterial({color:0xd84c3c,emissive:0x40100a});
for(let z=150;z>-3350;z-=34){
 for(const side of [-1,1]){
  const postGroup=new THREE.Group();
  const pole=new THREE.Mesh(new THREE.BoxGeometry(.16,1.15,.16),postMat);pole.position.y=.58;postGroup.add(pole);
  const reflector=new THREE.Mesh(new THREE.BoxGeometry(.19,.2,.06),reflectorMat);reflector.position.set(0,.9,side*.09);postGroup.add(reflector);
  postGroup.position.set(roadX(z)+side*7.2,0,z);scene.add(postGroup);addStaticHitbox(postGroup.position.x,z,.15);
 }
}
// A few yellow-green verge patches break up the flat terrain without heavy geometry.
const grassMat=new THREE.MeshStandardMaterial({color:0x78945b,roughness:1});
for(let i=0;i<120;i++){
 const patch=new THREE.Mesh(new THREE.CircleGeometry(2+Math.random()*5,7),grassMat);
 const z=-Math.random()*3300;patch.rotation.x=-Math.PI/2;patch.position.set(roadX(z)+(Math.random()>.5?1:-1)*(15+Math.random()*55),-.16,z);scene.add(patch);
}
// Soft rolling terrain and forest placed relative to the winding road.
const ground=new THREE.Mesh(new THREE.PlaneGeometry(1200,4200),new THREE.MeshStandardMaterial({color:0x617d50,roughness:1}));
ground.rotation.x=-Math.PI/2;ground.position.set(0,-.22,-1650);ground.receiveShadow=true;scene.add(ground);
for(let i=0;i<30;i++){const h=16+Math.random()*34;const hill=new THREE.Mesh(new THREE.ConeGeometry(28+Math.random()*35,h,6),new THREE.MeshStandardMaterial({color:i%2?0x526f58:0x657c60}));const z=-80-Math.random()*2900;hill.position.set(roadX(z)+(i%2?1:-1)*(55+Math.random()*110),h/2-1,z);scene.add(hill)}
const trees=[];
const trunkMat=new THREE.MeshStandardMaterial({color:0x594333});
const leafMats=[0x244b3a,0x315c45,0x3c674b].map(c=>new THREE.MeshStandardMaterial({color:c}));
for(let z=165;z>-3400;z-=26){for(const side of [-1,1]){const x=roadX(z)+side*(10+Math.random()*24);const group=new THREE.Group();const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.16,.24,1.7,6),trunkMat);trunk.position.y=.85;group.add(trunk);const crown=new THREE.Mesh(new THREE.ConeGeometry(1.4+Math.random(),4+Math.random()*3,7),leafMats[Math.floor(Math.random()*3)]);crown.position.y=3.3;group.add(crown);group.position.set(x,0,z);scene.add(group);trees.push(group);addStaticHitbox(x,z,.5)}}
// Simple roadside sign.
const sign=new THREE.Group();const post=new THREE.Mesh(new THREE.BoxGeometry(.14,3,.14),new THREE.MeshStandardMaterial({color:0xddddcf}));post.position.y=1.5;sign.add(post);const board=new THREE.Mesh(new THREE.BoxGeometry(2.8,1.15,.13),new THREE.MeshStandardMaterial({color:0x17633d}));board.position.set(0,3.15,0);sign.add(board);sign.position.set(8,0,-32);scene.add(sign);addStaticHitbox(8,-32,.3);

// First garage car: load the user's Honda Integra DC2 GLB.
const car=new THREE.Group();
const playerFallback=new THREE.Group();
const playerBody=new THREE.Mesh(new THREE.BoxGeometry(2.05,.72,4.05),new THREE.MeshStandardMaterial({color:0xe8e8e4,roughness:.7}));
playerBody.position.y=.72;playerFallback.add(playerBody);
const playerCabin=new THREE.Mesh(new THREE.BoxGeometry(1.55,.66,1.85),new THREE.MeshStandardMaterial({color:0x263b49,roughness:.45}));
playerCabin.position.set(0,1.36,-.12);playerFallback.add(playerCabin);
const playerWheelMat=new THREE.MeshStandardMaterial({color:0x17191c});
const playerWheelMeshes=[];
for(const x of [-.94,.94])for(const z of [-1.25,1.25]){
 const wheel=new THREE.Mesh(new THREE.CylinderGeometry(.36,.36,.18,10),playerWheelMat);
 wheel.rotation.z=Math.PI/2;wheel.position.set(x,.43,z);playerFallback.add(wheel);playerWheelMeshes.push(wheel);
}
car.add(playerFallback);
scene.add(car);
car.position.set(0,0,8);
let integraLoaded=false;
let modelWheelMeshes=[];
const gltfLoader=new GLTFLoader();
gltfLoader.load('./honda_integra_dc2_type-r_1995.glb',(gltf)=>{
 const model=gltf.scene;
 model.updateMatrixWorld(true);
 const bounds=new THREE.Box3().setFromObject(model);
 const size=bounds.getSize(new THREE.Vector3());
 const center=bounds.getCenter(new THREE.Vector3());
 const longest=Math.max(size.x,size.y,size.z);
 const scale=4.5/longest;
 model.scale.setScalar(scale);
 model.position.set(-center.x*scale,-bounds.min.y*scale,-center.z*scale);
 // The source model faces the opposite direction from the game's -Z road direction.
 model.rotation.y=Math.PI;
 model.traverse((object)=>{
  if(object.isMesh){
   object.castShadow=false;object.receiveShadow=false;
   if(/wheel|tire|tyre|rim/i.test(object.name))modelWheelMeshes.push(object);
  }
 });
 car.remove(playerFallback);
 car.add(model);
 integraLoaded=true;
},undefined,(error)=>{
 console.error('Could not load the Integra GLB:',error);
});

// Cherry Mountain map landmark (the uploaded GLB).
gltfLoader.load('./cherry_mountain_-_super_drift_3d.glb',(gltf)=>{
 const mountainMap=gltf.scene;
 mountainMap.updateMatrixWorld(true);
 const bounds=new THREE.Box3().setFromObject(mountainMap);
 const size=bounds.getSize(new THREE.Vector3());
 const center=bounds.getCenter(new THREE.Vector3());
 const longest=Math.max(size.x,size.y,size.z);
 // Bring the supplied landmark close enough to read as the destination, and sit its lowest point on the terrain.
 const scale=360/longest;
 mountainMap.scale.setScalar(scale);
 mountainMap.position.set(roadX(-760)+32-center.x*scale, -bounds.min.y*scale, -760-center.z*scale);
 mountainMap.traverse(object=>{if(object.isMesh){object.castShadow=false;object.receiveShadow=false;}});
 scene.add(mountainMap);
 // Mesh-level XZ boxes. A box around a large terrain mesh would wall off the road, so skip any that reach it.
 mountainMap.updateMatrixWorld(true);
 mountainMap.traverse(object=>{
  if(object.isMesh){
   const box=new THREE.Box3().setFromObject(object);
   const sx=box.max.x-box.min.x, sz=box.max.z-box.min.z;
   if(sx>0.8 && sz>0.8 && !blocksRoad(box)){
    staticHitboxes.push({box});
   }
  }
 });
 console.info('Cherry Mountain map loaded');
},undefined,error=>console.error('Could not load Cherry Mountain map:',error));

// Cherry Mountain approach: a small blossom grove around the landmark.
const blossomMat=new THREE.MeshStandardMaterial({color:0xf3a9bd,roughness:1});
const blossomLightMat=new THREE.MeshStandardMaterial({color:0xffc7d4,roughness:1});
for(let i=0;i<34;i++){
 const z=-1050-Math.random()*620;
 const side=i%2===0?-1:1;
 const x=roadX(z)+side*(19+Math.random()*38);
 const tree=new THREE.Group();
 const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.22,.32,2.8,6),trunkMat);
 trunk.position.y=1.4;tree.add(trunk);
 const crown=new THREE.Mesh(new THREE.SphereGeometry(2.1+Math.random()*.8,8,6),i%3?blossomMat:blossomLightMat);
 crown.position.y=3.7;tree.add(crown);
 tree.position.set(x,0,z);scene.add(tree);
 addStaticHitbox(x,z,.5);
}
const viewpointSign=new THREE.Group();
const viewPost=new THREE.Mesh(new THREE.BoxGeometry(.16,2.6,.16),postMat);
viewPost.position.y=1.3;viewpointSign.add(viewPost);
const viewBoard=new THREE.Mesh(new THREE.BoxGeometry(3.8,1.15,.16),new THREE.MeshStandardMaterial({color:0x17633d}));
viewBoard.position.y=2.65;viewpointSign.add(viewBoard);
viewpointSign.position.set(roadX(-1110)+10,0,-1110);
scene.add(viewpointSign);addStaticHitbox(viewpointSign.position.x,-1110,.3);

// Ambient traffic: visible low-poly fallback cars appear immediately, then GLBs replace them when ready.
const traffic=[];
function makeTrafficFallback(color,accent){
 const g=new THREE.Group();g.userData.wheels=[];
 const body=new THREE.Mesh(new THREE.BoxGeometry(2.05,.72,4.05),new THREE.MeshStandardMaterial({color,roughness:.8}));
 body.position.y=.72;g.add(body);
 const cabin=new THREE.Mesh(new THREE.BoxGeometry(1.55,.66,1.85),new THREE.MeshStandardMaterial({color:0x9bb9c5,roughness:.45,metalness:.1}));
 cabin.position.set(0,1.36,-.12);g.add(cabin);
 const bumper=new THREE.Mesh(new THREE.BoxGeometry(2.08,.2,.16),new THREE.MeshStandardMaterial({color:accent}));
 bumper.position.set(0,.52,-2.02);g.add(bumper);
 const wheelMat=new THREE.MeshStandardMaterial({color:0x17191c});
 for(const x of [-.94,.94])for(const z of [-1.25,1.25]){
  const wheel=new THREE.Mesh(new THREE.CylinderGeometry(.36,.36,.18,10),wheelMat);
  wheel.rotation.z=Math.PI/2;wheel.position.set(x,.43,z);g.add(wheel);g.userData.wheels.push(wheel);
 }
 return g;
}
const trafficFiles=[
 './toon_japan__nissan_silvia_s13.glb',
 './toon_japan__toyota_corolla_ae86.glb',
 './japanese_police_car_low_poly.glb'
];
function addTrafficModel(url,index){
 const z=-38-index*28;
 const vehicle=new THREE.Group();
 const fallback=makeTrafficFallback([0x294d77,0xf0f0e8,0xffffff][index],[0xeeeeee,0xd43d35,0xd43d35][index]);
 vehicle.add(fallback);
 vehicle.userData.fallbackWheels=fallback.userData.wheels;
 vehicle.userData.modelWheels=[];
 vehicle.position.set(roadX(z)+(index===0?-2.1:2.1),0,z);
 vehicle.userData.cruiseSpeed=17+index*2;
 vehicle.userData.lane=index===0?-2.1:2.1;
 scene.add(vehicle);traffic.push(vehicle);
 gltfLoader.load(url,(gltf)=>{
  const model=gltf.scene;
  model.updateMatrixWorld(true);
  const bounds=new THREE.Box3().setFromObject(model);
  const size=bounds.getSize(new THREE.Vector3());
  const center=bounds.getCenter(new THREE.Vector3());
  const scale=3.9/Math.max(size.x,size.y,size.z);
  model.scale.setScalar(scale);
  model.position.set(-center.x*scale,-bounds.min.y*scale,-center.z*scale);
  model.traverse(object=>{if(object.isMesh){object.castShadow=false;object.receiveShadow=false;if(/wheel|tire|tyre|rim/i.test(object.name))vehicle.userData.modelWheels.push(object);}});
  vehicle.remove(fallback);
  vehicle.add(model);
 },undefined,error=>console.warn('Traffic model unavailable:',url,error));
}
trafficFiles.forEach(addTrafficModel);

// Roadside vending machine.
gltfLoader.load('./vending_machine2k_retro-futuristic.glb',(gltf)=>{
 const machine=gltf.scene;
 machine.updateMatrixWorld(true);
 const bounds=new THREE.Box3().setFromObject(machine);
 const size=bounds.getSize(new THREE.Vector3());
 const center=bounds.getCenter(new THREE.Vector3());
 const scale=2.5/Math.max(size.x,size.y,size.z);
 machine.scale.setScalar(scale);
 machine.position.set(-center.x*scale,-bounds.min.y*scale,-center.z*scale);
 machine.traverse(object=>{if(object.isMesh){object.castShadow=false;object.receiveShadow=false;}});
 const stop=new THREE.Group();stop.add(machine);
 stop.position.set(roadX(-235)+10,0,-235);scene.add(stop);addStaticHitbox(stop.position.x,-235,.9);
},undefined,error=>console.warn('Vending machine unavailable:',error));

// The 25 MB sign collection is skipped in V1; the lightweight built-in sign keeps startup fast.



let speed=0,steer=0,cameraMode=0,laneOffset=0;const keys={};
addEventListener('keydown',e=>{const key=e.key.toLowerCase();if(['arrowup','arrowdown','arrowleft','arrowright',' '].includes(key))e.preventDefault();keys[key]=true;if(key==='c'){cameraMode=1-cameraMode;document.querySelector('#cameraLabel').textContent=language==='ja'?(cameraMode?'車内視点':'追従カメラ'):(cameraMode?'COCKPIT CAMERA':'CHASE CAMERA')}});
addEventListener('keyup',e=>keys[e.key.toLowerCase()]=false);
const speedEl=document.querySelector('#speed');
let language='en';
const languageToggle=document.querySelector('#languageToggle');
function updateLanguage(){
 const japanese=language==='ja';
 document.documentElement.lang=language;
 document.querySelector('#locationMain').textContent=japanese?'北海道・国道230号':'HOKKAIDO · ROUTE 230';
 document.querySelector('#locationSub').textContent=japanese?'定山渓エリア · インテグラ タイプR':'JOZANKEI AREA · INTEGRA TYPE R';
 document.querySelector('#helpText').textContent=japanese?'W / ↑ 前進　 S / ↓ 後退　 A D / ← → 操舵　 C カメラ':'W / ↑ DRIVE　 S / ↓ REVERSE　 A D / ← → STEER　 C CAMERA';
 document.querySelector('#cameraLabel').textContent=japanese?(cameraMode?'車内視点':'追従カメラ'):(cameraMode?'COCKPIT CAMERA':'CHASE CAMERA');
 languageToggle.textContent=japanese?'English':'日本語';
}
languageToggle.addEventListener('click',()=>{language=language==='en'?'ja':'en';updateLanguage();});
updateLanguage();
const target=new THREE.Vector3();
const clock=new THREE.Clock();
function animate(){requestAnimationFrame(animate);const dt=Math.min(clock.getDelta(),.04);
 const forward=keys.w||keys.arrowup,brake=keys.s||keys.arrowdown,left=keys.a||keys.arrowleft,right=keys.d||keys.arrowright;
 // Signed speed: W drives forward, S reverses. Releasing either input gently slows the car.
 if(forward && !brake)speed=Math.min(125,speed+24*dt);
 else if(brake && !forward)speed=Math.max(-42,speed-20*dt);
 else speed=THREE.MathUtils.damp(speed,0,1.8,dt);
 const steerInput=(right?1:0)-(left?1:0);steer=THREE.MathUtils.damp(steer,steerInput,9,dt);
 const previousCarZ=car.position.z,previousLaneOffset=laneOffset;
 // The car moves where its nose points: less steering angle at higher speed, none when stopped.
 const steerAngle=steer*THREE.MathUtils.lerp(.3,.16,Math.min(Math.abs(speed)/125,1));
 laneOffset=THREE.MathUtils.clamp(laneOffset+speed*.34*Math.sin(steerAngle)*dt,-4.4,4.4);
 const atEdge=Math.abs(laneOffset)>=4.4&&Math.sign(steer*speed)===Math.sign(laneOffset);
 car.position.z-=speed*.34*dt;
 if(car.position.z < -3200)car.position.z=170;
 const baseX=roadX(car.position.z),slope=roadSlope(car.position.z);
 car.position.x=baseX+laneOffset;
 car.rotation.y=Math.atan(slope)-(atEdge?0:steerAngle);
 // Spin the visible player wheels; steer the front pair on the simple fallback car.
 const wheelTurn=speed*dt/0.36;
 for(let i=0;i<playerWheelMeshes.length;i++){
  playerWheelMeshes[i].rotation.y+=wheelTurn;
  if(i<2)playerWheelMeshes[i].rotation.x=steer*.28;
 }
 for(const wheel of modelWheelMeshes)wheel.rotation.x+=wheelTurn;
 // Keep ambient traffic moving, rotate their wheels, and recycle them behind the player.
 for(const vehicle of traffic){
  for(const wheel of vehicle.userData.fallbackWheels||[])wheel.rotation.y+=vehicle.userData.cruiseSpeed*dt/0.36;
  for(const wheel of vehicle.userData.modelWheels||[])wheel.rotation.x+=vehicle.userData.cruiseSpeed*dt/0.36;
  const wasBehind=vehicle.position.z>car.position.z;
  vehicle.position.z-=vehicle.userData.cruiseSpeed*dt;
  if(wasBehind&&Math.abs(vehicle.userData.lane-laneOffset)<CAR_HALF_W*2)vehicle.position.z=Math.max(vehicle.position.z,car.position.z+CAR_HALF_L*2);
  if(vehicle.position.z<car.position.z-150)vehicle.position.z=car.position.z+520+Math.random()*180;
  vehicle.position.x=roadX(vehicle.position.z)+vehicle.userData.lane;
  vehicle.rotation.y=Math.atan(roadSlope(vehicle.position.z));
 }
 // Collision checks: rectangular car footprint against scenery and traffic.
 const playerX=car.position.x,playerZ=car.position.z;
 let crashed=overlapsStatic(playerX,playerZ);
 // Traffic only blocks movement toward it, so you can always back away.
 if(!crashed)crashed=traffic.some(vehicle=>Math.abs(playerX-vehicle.position.x)<CAR_HALF_W*2&&Math.abs(playerZ-vehicle.position.z)<CAR_HALF_L*2&&(vehicle.position.z-playerZ)*speed<0);
 if(crashed){
  car.position.z=previousCarZ;
  laneOffset=previousLaneOffset;
  car.position.x=roadX(previousCarZ)+laneOffset;
  speed=0;
 }
 const yaw=car.rotation.y;
 if(cameraMode===0){
  // Locked chase camera: fixed distance, aligned with the road rather than the steering.
  const heading=Math.atan(roadSlope(car.position.z)),sin=Math.sin(heading),cos=Math.cos(heading);
  camera.position.set(car.position.x+sin*9,4.2,car.position.z+cos*9);
  target.set(car.position.x-sin*5,1,car.position.z-cos*5);
  camera.lookAt(target);
 }else{camera.position.copy(car.position).add(new THREE.Vector3(0,1.55,0));camera.rotation.set(0,yaw,0);}
 speedEl.textContent=String(Math.round(Math.abs(speed))).padStart(3,'0');document.querySelector('#gear').textContent=speed<-.5?'R':speed>.5?'D':'N';renderer.render(scene,camera);
}
animate();
addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight)});
