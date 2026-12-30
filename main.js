import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';
import { GLTFLoader } from 'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/loaders/GLTFLoader.js';

const mount=document.querySelector('#game');
const scene=new THREE.Scene();
scene.background=new THREE.Color(0x9dbdce);
scene.fog=new THREE.Fog(0x9dbdce,75,270);
const camera=new THREE.PerspectiveCamera(65,innerWidth/innerHeight,.1,600);
const renderer=new THREE.WebGLRenderer({antialias:true});
renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));
renderer.setSize(innerWidth,innerHeight);
renderer.shadowMap.enabled=true;
renderer.shadowMap.type=THREE.PCFSoftShadowMap;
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
sun.castShadow=true;
sun.shadow.mapSize.set(1024,1024);
sun.shadow.camera.left=-90;sun.shadow.camera.right=90;sun.shadow.camera.top=90;sun.shadow.camera.bottom=-90;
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
// White roadside guide posts make the road feel like a real Hokkaido route.
const postMat=new THREE.MeshStandardMaterial({color:0xf0eee4});
const reflectorMat=new THREE.MeshStandardMaterial({color:0xd84c3c,emissive:0x40100a});
for(let z=150;z>-3350;z-=34){
 for(const side of [-1,1]){
  const postGroup=new THREE.Group();
  const pole=new THREE.Mesh(new THREE.BoxGeometry(.16,1.15,.16),postMat);pole.position.y=.58;postGroup.add(pole);
  const reflector=new THREE.Mesh(new THREE.BoxGeometry(.19,.2,.06),reflectorMat);reflector.position.set(0,.9,side*.09);postGroup.add(reflector);
  postGroup.position.set(roadX(z)+side*7.2,0,z);scene.add(postGroup);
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
for(let z=165;z>-3400;z-=13){for(const side of [-1,1]){const x=roadX(z)+side*(10+Math.random()*24);const group=new THREE.Group();const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.16,.24,1.7,6),trunkMat);trunk.position.y=.85;group.add(trunk);const crown=new THREE.Mesh(new THREE.ConeGeometry(1.4+Math.random(),4+Math.random()*3,7),leafMats[Math.floor(Math.random()*3)]);crown.position.y=3.3;group.add(crown);group.position.set(x,0,z);scene.add(group);trees.push(group)}}
// Simple roadside sign.
const sign=new THREE.Group();const post=new THREE.Mesh(new THREE.BoxGeometry(.14,3,.14),new THREE.MeshStandardMaterial({color:0xddddcf}));post.position.y=1.5;sign.add(post);const board=new THREE.Mesh(new THREE.BoxGeometry(2.8,1.15,.13),new THREE.MeshStandardMaterial({color:0x17633d}));board.position.set(0,3.15,0);sign.add(board);sign.position.set(8,0,-32);scene.add(sign);

// First garage car: load the user's Honda Integra DC2 GLB.
const car=new THREE.Group();
scene.add(car);
car.position.set(0,0,8);
let integraLoaded=false;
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
 model.traverse((object)=>{
  if(object.isMesh){object.castShadow=true;object.receiveShadow=true;}
 });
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
 const scale=460/longest;
 mountainMap.scale.setScalar(scale);
 mountainMap.position.set(roadX(-1250)-center.x*scale, -bounds.min.y*scale, -1250-center.z*scale);
 mountainMap.traverse(object=>{if(object.isMesh){object.castShadow=true;object.receiveShadow=true;}});
 scene.add(mountainMap);
 console.info('Cherry Mountain map loaded');
},undefined,error=>console.error('Could not load Cherry Mountain map:',error));

// Ambient traffic: lightweight cars that cruise in the same direction as the player.
const traffic=[];
const trafficFiles=[
 './toon_japan__nissan_silvia_s13.glb',
 './toon_japan__toyota_corolla_ae86.glb',
 './japanese_police_car_low_poly.glb'
];
function addTrafficModel(url,index){
 gltfLoader.load(url,(gltf)=>{
  const model=gltf.scene;
  model.updateMatrixWorld(true);
  const bounds=new THREE.Box3().setFromObject(model);
  const size=bounds.getSize(new THREE.Vector3());
  const center=bounds.getCenter(new THREE.Vector3());
  const scale=3.9/Math.max(size.x,size.y,size.z);
  model.scale.setScalar(scale);
  model.position.set(-center.x*scale,-bounds.min.y*scale,-center.z*scale);
  model.traverse(object=>{if(object.isMesh){object.castShadow=true;object.receiveShadow=true;}});
  const vehicle=new THREE.Group();
  vehicle.add(model);
  vehicle.position.set(roadX(-65-index*95)+(index%2===0?-2.1:2.1),0,-65-index*95);
  vehicle.userData.cruiseSpeed=17+index*2;
  vehicle.userData.lane=index%2===0?-2.1:2.1;
  scene.add(vehicle);
  traffic.push(vehicle);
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
 machine.traverse(object=>{if(object.isMesh){object.castShadow=true;object.receiveShadow=true;}});
 const stop=new THREE.Group();stop.add(machine);
 stop.position.set(roadX(-235)+10,0,-235);scene.add(stop);
},undefined,error=>console.warn('Vending machine unavailable:',error));

// Load the user's Japanese road-sign collection and distribute its individual
// top-level sign models along Route 230. The source GLB is loaded only once.
gltfLoader.load('./japanese_road_signs_28_road_signs_and_more.glb',(gltf)=>{
 const signModels=gltf.scene.children.filter(child=>child.isObject3D);
 const count=Math.min(signModels.length,28);
 for(let i=0;i<count;i++){
  const signModel=signModels[i].clone(true);
  signModel.updateMatrixWorld(true);
  const bounds=new THREE.Box3().setFromObject(signModel);
  const size=bounds.getSize(new THREE.Vector3());
  const center=bounds.getCenter(new THREE.Vector3());
  if(!Number.isFinite(size.y)||size.y<.01)continue;
  const scale=3.2/size.y;
  signModel.scale.multiplyScalar(scale);
  signModel.position.set(-center.x*scale,-bounds.min.y*scale,-center.z*scale);
  signModel.traverse(object=>{
   if(object.isMesh){object.castShadow=true;object.receiveShadow=true;}
  });
  const z=-90-i*112;
  const side=i%2===0?1:-1;
  const holder=new THREE.Group();
  holder.add(signModel);
  holder.position.set(roadX(z)+side*9.5,0,z);
  holder.rotation.y=side===1?-Math.PI/2:Math.PI/2;
  scene.add(holder);
 }
 console.info('Japanese road signs loaded:',count);
},undefined,(error)=>{
 console.error('Could not load the Japanese road-sign GLB:',error);
});


let speed=0,steer=0,cameraMode=0,laneOffset=0;const keys={};
addEventListener('keydown',e=>{keys[e.key.toLowerCase()]=true;if(e.key.toLowerCase()==='c'){cameraMode=1-cameraMode;document.querySelector('#cameraLabel').textContent=language==='ja'?(cameraMode?'車内視点':'追従カメラ'):(cameraMode?'COCKPIT CAMERA':'CHASE CAMERA')}});
addEventListener('keyup',e=>keys[e.key.toLowerCase()]=false);
const speedEl=document.querySelector('#speed');
let language='en';
const languageToggle=document.querySelector('#languageToggle');
function updateLanguage(){
 const japanese=language==='ja';
 document.documentElement.lang=language;
 document.querySelector('#locationMain').textContent=japanese?'北海道・国道230号':'HOKKAIDO · ROUTE 230';
 document.querySelector('#locationSub').textContent=japanese?'定山渓エリア · インテグラ タイプR':'JOZANKEI AREA · INTEGRA TYPE R';
 document.querySelector('#helpText').textContent=japanese?'W / ↑ アクセル　 S / ↓ ブレーキ　 A D / ← → 操舵　 C カメラ':'W / ↑ ACCELERATE　 S / ↓ BRAKE　 A D / ← → STEER　 C CAMERA';
 document.querySelector('#cameraLabel').textContent=japanese?(cameraMode?'車内視点':'追従カメラ'):(cameraMode?'COCKPIT CAMERA':'CHASE CAMERA');
 languageToggle.textContent=japanese?'English':'日本語';
}
languageToggle.addEventListener('click',()=>{language=language==='en'?'ja':'en';updateLanguage();});
updateLanguage();
const target=new THREE.Vector3();
const clock=new THREE.Clock();
function animate(){requestAnimationFrame(animate);const dt=Math.min(clock.getDelta(),.04);
 const forward=keys.w||keys.arrowup,brake=keys.s||keys.arrowdown,left=keys.a||keys.arrowleft,right=keys.d||keys.arrowright;
 if(forward)speed+=22*dt;else speed-=5*dt;if(brake)speed-=34*dt;speed=THREE.MathUtils.clamp(speed,0,125);
 const steerInput=(right?1:0)-(left?1:0);steer=THREE.MathUtils.damp(steer,steerInput,.12,dt);
 laneOffset=THREE.MathUtils.clamp(laneOffset+steer*speed*.34*dt,-4.4,4.4);
 car.position.z-=speed*.34*dt;
 if(car.position.z < -3200)car.position.z=170;
 const baseX=roadX(car.position.z),slope=roadSlope(car.position.z);
 car.position.x=baseX+laneOffset;
 car.rotation.y=Math.atan(slope)+steer*.12;
 // Keep ambient traffic moving and recycle it behind the player.
 for(const vehicle of traffic){
  vehicle.position.z-=vehicle.userData.cruiseSpeed*dt;
  if(vehicle.position.z<car.position.z-150)vehicle.position.z=car.position.z+520+Math.random()*180;
  vehicle.position.x=roadX(vehicle.position.z)+vehicle.userData.lane;
  vehicle.rotation.y=Math.atan(roadSlope(vehicle.position.z));
 }
 const yaw=car.rotation.y;
 if(cameraMode===0){const behind=new THREE.Vector3(Math.sin(yaw)*8,5.1,Math.cos(yaw)*8);camera.position.lerp(car.position.clone().add(new THREE.Vector3(behind.x,behind.y,behind.z)),.08);target.copy(car.position).add(new THREE.Vector3(Math.sin(yaw)*-1,1,-5));camera.lookAt(target);}
 else{camera.position.copy(car.position).add(new THREE.Vector3(0,1.55,0));camera.rotation.set(0,yaw,0);}
 speedEl.textContent=String(Math.round(speed)).padStart(3,'0');renderer.render(scene,camera);
}
animate();
addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight)});
