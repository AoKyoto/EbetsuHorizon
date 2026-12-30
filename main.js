import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';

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
const ground=new THREE.Mesh(new THREE.PlaneGeometry(700,700),new THREE.MeshStandardMaterial({color:0x617d50}));ground.rotation.x=-Math.PI/2;ground.position.y=-.16;ground.receiveShadow=true;scene.add(ground);

// Broad two-lane mountain road, built in repeating sections for an endless-feeling first test.
const roadMat=new THREE.MeshStandardMaterial({color:0x30343a,roughness:.95});
const road=new THREE.Mesh(new THREE.PlaneGeometry(12,520),roadMat);road.rotation.x=-Math.PI/2;road.position.set(0,0,-175);road.receiveShadow=true;scene.add(road);
const edgeMat=new THREE.MeshStandardMaterial({color:0xe5e2d6});
for(const x of [-5.65,5.65]){const line=new THREE.Mesh(new THREE.BoxGeometry(.13,.025,520),edgeMat);line.position.set(x,.025,-175);scene.add(line)}
const dashMat=new THREE.MeshStandardMaterial({color:0xe9e4ce});
for(let z=75;z>-430;z-=12){const d=new THREE.Mesh(new THREE.BoxGeometry(.14,.025,5),dashMat);d.position.set(0,.03,z);scene.add(d)}
// Distant forested hills.
for(let i=0;i<24;i++){const h=18+Math.random()*32;const hill=new THREE.Mesh(new THREE.ConeGeometry(24+Math.random()*24,h,5),new THREE.MeshStandardMaterial({color:i%2?0x526f58:0x657c60}));hill.position.set((i%2?1:-1)*(35+Math.random()*70),h/2-1,-80-Math.random()*300);scene.add(hill)}
// Roadside conifers.
const trees=[];
const trunkMat=new THREE.MeshStandardMaterial({color:0x594333});
const leafMats=[0x244b3a,0x315c45,0x3c674b].map(c=>new THREE.MeshStandardMaterial({color:c}));
for(let z=95;z>-420;z-=9){for(const side of [-1,1]){const x=side*(10+Math.random()*10);const group=new THREE.Group();const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.16,.24,1.7,6),trunkMat);trunk.position.y=.85;group.add(trunk);const crown=new THREE.Mesh(new THREE.ConeGeometry(1.4+Math.random(),4+Math.random()*3,7),leafMats[Math.floor(Math.random()*3)]);crown.position.y=3.3;group.add(crown);group.position.set(x,0,z);scene.add(group);trees.push(group)}}
// Simple roadside sign.
const sign=new THREE.Group();const post=new THREE.Mesh(new THREE.BoxGeometry(.14,3,.14),new THREE.MeshStandardMaterial({color:0xddddcf}));post.position.y=1.5;sign.add(post);const board=new THREE.Mesh(new THREE.BoxGeometry(2.8,1.15,.13),new THREE.MeshStandardMaterial({color:0x17633d}));board.position.set(0,3.15,0);sign.add(board);sign.position.set(8,0,-32);scene.add(sign);

const car=new THREE.Group();scene.add(car);
const bodyMat=new THREE.MeshStandardMaterial({color:0xd9e3e8,metalness:.65,roughness:.28});
const darkMat=new THREE.MeshStandardMaterial({color:0x17232b,metalness:.35,roughness:.3});
const glassMat=new THREE.MeshStandardMaterial({color:0x29414d,metalness:.25,roughness:.18});
const body=new THREE.Mesh(new THREE.BoxGeometry(2.05,.62,4.25),bodyMat);body.position.y=.85;body.castShadow=true;car.add(body);
const hood=new THREE.Mesh(new THREE.BoxGeometry(1.98,.22,1.15),bodyMat);hood.position.set(0,1.15,-1.38);car.add(hood);
const cabin=new THREE.Mesh(new THREE.BoxGeometry(1.65,.72,1.85),glassMat);cabin.position.set(0,1.48,.05);cabin.castShadow=true;car.add(cabin);
const roof=new THREE.Mesh(new THREE.BoxGeometry(1.58,.12,1.7),bodyMat);roof.position.set(0,1.86,.05);car.add(roof);
for(const x of [-1,1])for(const z of [-1.35,1.35]){const wheel=new THREE.Mesh(new THREE.CylinderGeometry(.42,.42,.24,16),darkMat);wheel.rotation.z=Math.PI/2;wheel.position.set(x, .48,z);car.add(wheel)}
for(const x of [-.68,.68]){const lamp=new THREE.Mesh(new THREE.BoxGeometry(.38,.18,.06),new THREE.MeshStandardMaterial({color:0xfff1c9,emissive:0x554422}));lamp.position.set(x,.91,-2.15);car.add(lamp)}
car.position.set(0,0,8);

let speed=0,steer=0,cameraMode=0;const keys={};
addEventListener('keydown',e=>{keys[e.key.toLowerCase()]=true;if(e.key.toLowerCase()==='c'){cameraMode=1-cameraMode;document.querySelector('#cameraLabel').textContent=cameraMode?'COCKPIT CAMERA':'CHASE CAMERA'}});
addEventListener('keyup',e=>keys[e.key.toLowerCase()]=false);
const speedEl=document.querySelector('#speed');
const target=new THREE.Vector3();
const clock=new THREE.Clock();
function animate(){requestAnimationFrame(animate);const dt=Math.min(clock.getDelta(),.04);
 const forward=keys.w||keys.arrowup,brake=keys.s||keys.arrowdown,left=keys.a||keys.arrowleft,right=keys.d||keys.arrowright;
 if(forward)speed+=34*dt;else speed-=10*dt;if(brake)speed-=48*dt;speed=THREE.MathUtils.clamp(speed,0,190);
 const steerInput=(right?1:0)-(left?1:0);steer=THREE.MathUtils.damp(steer,steerInput,.18,dt);
 car.rotation.y-=steer*(.65+speed/190*.8)*dt;car.position.x+=Math.sin(car.rotation.y)*speed*.12*dt;car.position.x=THREE.MathUtils.clamp(car.position.x,-4.5,4.5);
 // Keep the car in the playable section while the scenery scrolls past.
 const travel=speed*.23*dt;for(const obj of trees){obj.position.z+=travel;if(obj.position.z>100)obj.position.z-=520}
 for(const obj of [road]){} 
 // Dashed center markings move to simulate forward travel.
 scene.children.forEach(o=>{if(o.userData.dash){o.position.z+=travel;if(o.position.z>95)o.position.z-=520}});
 if(cameraMode===0){const behind=new THREE.Vector3(Math.sin(car.rotation.y)*8,5.1,Math.cos(car.rotation.y)*8);camera.position.lerp(car.position.clone().add(new THREE.Vector3(behind.x,behind.y,behind.z)),.09);target.copy(car.position).add(new THREE.Vector3(0,1,-5));}
 else{camera.position.copy(car.position).add(new THREE.Vector3(0,1.55,0));camera.rotation.set(0,car.rotation.y,0);camera.rotateY(Math.PI);}
 if(cameraMode===0)camera.lookAt(target);
 speedEl.textContent=String(Math.round(speed)).padStart(3,'0');renderer.render(scene,camera);
}
animate();
addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight)});
