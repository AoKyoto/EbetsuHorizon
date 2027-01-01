// Lighting, time of day, post-processing and quality settings.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

export const QUALITY = {
  potato: { ratio: .6, shadows: 0, post: false, ao: false, mirror: false, detail: .4, bare: true, fog: 2.2 },
  low: { ratio: .9, shadows: 0, post: false, ao: false, mirror: false, detail: .65 },
  medium: { ratio: 1.15, shadows: 2048, post: true, ao: false, mirror: false, detail: 1 },
  high: { ratio: 1.5, shadows: 4096, post: true, ao: true, mirror: true, detail: 1.25 }
};
export const TIMES = {
  day: { top: 0x4f8fd6, elevation: 34, azimuth: 125, sun: 0xfff1da, power: 2.7, hemi: .75, sky: 0xcfe4ff, soil: 0x55603f, fog: 0xaac6dc, density: .00145, exposure: .82, env: .75, bloom: .18, lamps: 0, rays: .16, cloud: 0xffffff },
  evening: { top: 0x4d5f9e, elevation: 11, azimuth: 250, sun: 0xffb271, power: 2.5, hemi: 1.15, sky: 0xffc9a0, soil: 0x4a4336, fog: 0xc9a08f, density: .0019, exposure: 1.05, env: .9, bloom: .32, lamps: .45, rays: .42, cloud: 0xffc3a0 },
  night: { top: 0x050b1c, elevation: 38, azimuth: 300, sun: 0x9db8ff, power: 1.1, hemi: 1.1, sky: 0x40588a, soil: 0x141a18, fog: 0x0c1626, density: .0022, exposure: 1.25, env: .4, bloom: .55, lamps: 1, rays: 0, cloud: 0x1b2438 }
};

// Soft sun shafts toward the sun, then a gentle grade and vignette. Runs on linear HDR colour.
const Grade = {
  uniforms: { tDiffuse: { value: null }, sunPos: { value: new THREE.Vector2(.5, .8) }, rays: { value: 0 }, rayColor: { value: new THREE.Color() } },
  vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
  fragmentShader: `uniform sampler2D tDiffuse;uniform vec2 sunPos;uniform float rays;uniform vec3 rayColor;varying vec2 vUv;
  void main(){
    vec3 c=texture2D(tDiffuse,vUv).rgb;
    if(rays>0.001){
      vec2 step=(sunPos-vUv)/24.0;vec2 p=vUv;float light=0.0;float w=1.0;
      for(int i=0;i<24;i++){p+=step;vec3 s=texture2D(tDiffuse,clamp(p,0.0,1.0)).rgb;
        light+=smoothstep(0.75,1.6,dot(s,vec3(0.299,0.587,0.114)))*w*smoothstep(0.55,0.0,distance(p,sunPos));w*=0.95;}
      c+=rayColor*light/24.0*rays;
    }
    float l=dot(c,vec3(0.2126,0.7152,0.0722));
    c=mix(vec3(l),c,1.06);
    c*=mix(vec3(0.97,1.0,1.04),vec3(1.03,1.0,0.97),smoothstep(0.05,0.7,l));
    vec2 d=vUv-0.5;c*=1.0-dot(d,d)*0.28;
    gl_FragColor=vec4(c,1.0);
  }`
};

export function createGraphics(renderer, scene, camera, env) {
  const hemi = new THREE.HemisphereLight(); scene.add(hemi);
  const sun = new THREE.DirectionalLight(); scene.add(sun, sun.target);
  Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 10, far: 400 });
  sun.shadow.bias = -.0004; sun.shadow.normalBias = .05; sun.shadow.radius = 3;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  scene.fog = new THREE.FogExp2(0x9fbdd0, .0015);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const sunDirection = new THREE.Vector3();
  let envTarget = null, composer = null, bloom = null, grade = null, quality = QUALITY.medium, time = TIMES.day;

  function setTime(name) {
    time = TIMES[name];
    sunDirection.setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - time.elevation), THREE.MathUtils.degToRad(time.azimuth));
    sun.color.set(time.sun); sun.intensity = time.power;
    hemi.color.set(time.sky); hemi.groundColor.set(time.soil); hemi.intensity = time.hemi;
    scene.fog.color.set(time.fog); scene.fog.density = time.density * (quality.fog || 1);
    renderer.toneMappingExposure = time.exposure;
    const u = env.sky.material.uniforms;
    u.top.value.set(time.top); u.horizon.value.set(time.fog); u.ground.value.set(time.soil);
    u.sunDir.value.copy(sunDirection); u.sunColor.value.set(time.sun).multiplyScalar(name === 'night' ? .4 : 1);
    scene.background = null;
    env.starField.visible = name === 'night';
    env.cloudMaterial.color.set(time.cloud);
    for (const [material, strength] of env.night) material.emissiveIntensity = strength * time.lamps;
    env.mirror.material.uniforms.sunDirection.value.copy(sunDirection);
    env.mirror.material.uniforms.sunColor.value.set(time.sun).multiplyScalar(name === 'night' ? .25 : 1);
    // Reflections and indirect light come from a small copy of the sky.
    const probe = new THREE.Scene();
    const dome = env.sky.clone(); dome.scale.setScalar(.05); probe.add(dome);
    envTarget?.dispose();
    envTarget = pmrem.fromScene(probe);
    scene.environment = envTarget.texture;
    scene.traverse(o => { for (const m of [o.material].flat()) if (m && 'envMapIntensity' in m) m.envMapIntensity = time.env; });
    if (bloom) bloom.strength = time.bloom;
  }

  function setQuality(name) {
    quality = QUALITY[name];
    renderer.setPixelRatio(Math.min(devicePixelRatio, quality.ratio));
    renderer.setSize(innerWidth, innerHeight);
    renderer.shadowMap.enabled = !!quality.shadows;
    sun.castShadow = !!quality.shadows;
    if (quality.shadows) { sun.shadow.mapSize.setScalar(quality.shadows); sun.shadow.map?.dispose(); sun.shadow.map = null; }
    scene.traverse(o => { for (const m of [o.material].flat()) if (m) m.needsUpdate = true; });
    env.mirror.visible = quality.mirror; env.calm.visible = !quality.mirror;
    composer?.passes.forEach(p => p.dispose?.()); composer?.dispose(); composer = bloom = grade = null;
    if (!quality.post) return;
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4 }));
    composer.addPass(new RenderPass(scene, camera));
    if (quality.ao) {
      const ao = new GTAOPass(scene, camera, size.x, size.y);
      // Cut-out grass, sky and water would leave dark boxes in the occlusion buffer.
      const hide = ao.overrideVisibility.bind(ao);
      ao.overrideVisibility = () => { hide(); scene.traverse(o => { if (o.userData.noAO || o.isSprite) o.visible = false; }); };
      ao.updateGtaoMaterial({ radius: 1.6, distanceExponent: 1.5, thickness: 1.5, scale: 1 });
      ao.blendIntensity = .85;
      composer.addPass(ao);
    }
    bloom = new UnrealBloomPass(size.clone(), time.bloom, .35, 1.05); composer.addPass(bloom);
    grade = new ShaderPass(Grade); composer.addPass(grade);
    composer.addPass(new OutputPass());
  }

  const screen = new THREE.Vector3(), forward = new THREE.Vector3();
  function render(focus, elapsed) {
    // The shadow box follows the car.
    sun.target.position.copy(focus); sun.position.copy(focus).addScaledVector(sunDirection, 180);
    env.clouds.rotation.y = elapsed * .0025;
    env.mirror.material.uniforms.time.value = elapsed * .35;
    env.calmNormals.offset.set(elapsed * .012, elapsed * .008);
    // Show or hide map chunks by distance. In "auto" the radius follows the frame rate, grows with
    // speed, and is shorter for everything behind the camera.
    camera.getWorldDirection(forward);
    const auto = view === 'auto';
    const range = quality.detail * (auto ? adaptive : view === 'near' ? .6 : 1.6);
    const ahead = auto ? 1 + Math.min(speed / 35, 1) * .2 : 1;
    for (const c of env.chunks) {
      const dx = c.x - camera.position.x, dz = c.z - camera.position.z, d = Math.hypot(dx, dz);
      const behind = auto && d > c.radius + 40 && (dx * forward.x + dz * forward.z) / d < -.25;
      const reach = range * (behind ? .45 : ahead);
      // Near and far versions of a tree cell share one centre, so exactly one shows.
      const lodRange = quality.detail * (view === 'near' ? .8 : view === 'far' ? 1.4 : Math.min(1.15, adaptive));
      if (c.lod) c.mesh.visible = d < c.far * lodRange;
      else if (c.near) c.mesh.visible = d >= c.near * lodRange && d - c.radius < c.far * reach;
      else c.mesh.visible = d - c.radius < c.far * reach;
      if (quality.bare && !c.near && c.far <= 170 && !c.lod) c.mesh.visible = false;   // no grass or rice plants
      if (quality.bare) env.clouds.visible = false; else env.clouds.visible = true;
    }
    if (!composer) return renderer.render(scene, camera);
    screen.copy(camera.position).addScaledVector(sunDirection, 500).project(camera);
    grade.uniforms.sunPos.value.set(screen.x * .5 + .5, screen.y * .5 + .5);
    grade.uniforms.rays.value = time.rays * THREE.MathUtils.smoothstep(forward.dot(sunDirection), .25, .8);
    grade.uniforms.rayColor.value.set(time.sun);
    composer.render();
  }

  function resize() {
    renderer.setSize(innerWidth, innerHeight);
    composer?.setSize(innerWidth, innerHeight);
  }
  let view = 'auto', adaptive = 1, speed = 0;
  const setView = name => { view = name; adaptive = 1; };
  // Called about once a second while driving with the measured frame rate.
  const adapt = fps => { adaptive = THREE.MathUtils.clamp(adaptive + (fps > 55 ? .08 : fps < 45 ? -.12 : 0), .55, 1.45); };
  const moving = value => { speed = value; };
  return { setTime, setQuality, render, resize, setView, adapt, moving, get lamps() { return time.lamps; }, get viewScale() { return adaptive; } };
}
