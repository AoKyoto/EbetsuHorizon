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

// First garage car: a stylized first-generation Integra Type R (DC2).
const car=new THREE.Group();scene.add(car);
const bodyMat=new THREE.MeshStandardMaterial({color:0xf0f0e9,metalness:.48,roughness:.3});
const trimMat=new THREE.MeshStandardMaterial({color:0x171b20,metalness:.35,roughness:.35});
const glassMat=new THREE.MeshStandardMaterial({color:0x263b49,metalness:.25,roughness:.2});
const redMat=new THREE.MeshStandardMaterial({color:0xc51f2b,metalness:.35,roughness:.3});
const lampMat=new THREE.MeshStandardMaterial({color:0xf7f0d8,emissive:0x554b30});
const tailMat=new THREE.MeshStandardMaterial({color:0xb51e25,emissive:0x351014});
function part(geometry,material,x,y,z){const m=new THREE.Mesh(geometry,material);m.position.set(x,y,z);m.castShadow=true;car.add(m);return m}
// Low coupe body, front is the negative Z direction.
part(new THREE.BoxGeometry(1.92,.55,4.15),bodyMat,0,.78,0);
part(new THREE.BoxGeometry(1.9,.2,1.15),bodyMat,0,1.04,-1.42);
part(new THREE.BoxGeometry(1.88,.2,.85),bodyMat,0,1.02,1.55);
// Sloped cabin and roof.
part(new THREE.BoxGeometry(1.58,.62,1.9),glassMat,0,1.36,.05);
part(new THREE.BoxGeometry(1.55,.12,1.72),bodyMat,0,1.7,.05);
// Window frames and subtle side window divisions.
for(const x of [-.81,.81]){
 part(new THREE.BoxGeometry(.055,.58,1.92),bodyMat,x,1.36,.05);
 part(new THREE.BoxGeometry(.06,.55,.07),trimMat,x,1.36,-.43);
 // Side mirrors.
 part(new THREE.BoxGeometry(.23,.13,.28),trimMat,x*1.17,1.35,-.72);
 // Side skirts.
 part(new THREE.BoxGeometry(.1,.18,2.8),trimMat,x*1.01,.55,0);
}
// Front and rear bumpers, grille and lower intake.
part(new THREE.BoxGeometry(1.98,.2,.22),trimMat,0,.57,-2.08);
part(new THREE.BoxGeometry(1.12,.16,.05),trimMat,0,.78,-2.205);
part(new THREE.BoxGeometry(1.96,.2,.22),trimMat,0,.58,2.08);
for(const x of [-.7,.7]){
 part(new THREE.BoxGeometry(.38,.2,.07),lampMat,x,.91,-2.12);
 part(new THREE.BoxGeometry(.36,.2,.07),tailMat,x,.91,2.12);
 // Five-spoke-looking dark wheels with bright hubs.
 const wheel=part(new THREE.CylinderGeometry(.39,.39,.23,20),trimMat,x*1.02,.48,-1.32);wheel.rotation.z=Math.PI/2;
 const wheel2=part(new THREE.CylinderGeometry(.39,.39,.23,20),trimMat,x*1.02,.48,1.32);wheel2.rotation.z=Math.PI/2;
 const hub=part(new THREE.CylinderGeometry(.13,.13,.245,16),new THREE.MeshStandardMaterial({color:0xb8bdc0,metalness:.8,roughness:.25}),x*1.02,.48,-1.32);hub.rotation.z=Math.PI/2;
 const hub2=part(new THREE.CylinderGeometry(.13,.13,.245,16),new THREE.MeshStandardMaterial({color:0xb8bdc0,metalness:.8,roughness:.25}),x*1.02,.48,1.32);hub2.rotation.z=Math.PI/2;
}
// Signature Type R rear wing.
part(new THREE.BoxGeometry(1.65,.09,.38),trimMat,0,1.62,1.82);
for(const x of [-.57,.57])part(new THREE.BoxGeometry(.07,.32,.12),trimMat,x,1.47,1.82);
// Small red badge and understated Type R side marking.
part(new THREE.BoxGeometry(.18,.12,.035),redMat,0,.91,-2.25);
for(const x of [-.965,.965])part(new THREE.BoxGeometry(.42,.12,.025),redMat,x,.83,.35);
car.position.set(0,0,8);

let speed=0,steer=0,cameraMode=0,laneOffset=0;const keys={};
addEventListener('keydown',e=>{keys[e.key.toLowerCase()]=true;if(e.key.toLowerCase()==='c'){cameraMode=1-cameraMode;document.querySelector('#cameraLabel').textContent=cameraMode?'COCKPIT CAMERA':'CHASE CAMERA'}});
addEventListener('keyup',e=>keys[e.key.toLowerCase()]=false);
const speedEl=document.querySelector('#speed');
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
 const yaw=car.rotation.y;
 if(cameraMode===0){const behind=new THREE.Vector3(Math.sin(yaw)*8,5.1,Math.cos(yaw)*8);camera.position.lerp(car.position.clone().add(new THREE.Vector3(behind.x,behind.y,behind.z)),.08);target.copy(car.position).add(new THREE.Vector3(Math.sin(yaw)*-1,1,-5));camera.lookAt(target);}
 else{camera.position.copy(car.position).add(new THREE.Vector3(0,1.55,0));camera.rotation.set(0,yaw,0);}
 speedEl.textContent=String(Math.round(speed)).padStart(3,'0');renderer.render(scene,camera);
}
animate();
addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight)});
