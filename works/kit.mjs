// 룬 바스티온의 실제 모델을 불러와 세우는 공통 부품
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';

const base = new URL('models/', import.meta.url);
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const cache = new Map();
export const load = name => {
  if (!cache.has(name)) cache.set(name, loader.loadAsync(new URL(`${name}.glb`, base).href).then(gltf => {
    gltf.scene.traverse(o => {
      if (!o.isMesh) return;
      o.castShadow = o.receiveShadow = true;
      o.frustumCulled = !o.isSkinnedMesh;
      const m = o.material;
      if (m.map) m.map.anisotropy = 4;
      m.envMapIntensity = .9;
    });
    return gltf;
  }));
  return cache.get(name);
};
const images = new THREE.TextureLoader();
export const texture = async name => {
  const map = await images.loadAsync(new URL(name, base).href);
  await map.image.decode?.().catch(() => {});
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
};

export async function prop(name, { at = [0, 0, 0], scale = 1, turn = 0 } = {}) {
  const o = (await load(name)).scene.clone();
  o.position.set(...at);
  o.scale.setScalar(scale);
  o.rotation.y = turn;
  return o;
}

// 게임 코드(character_model.gd)의 GRIPS 값: 주먹 중심, 엄지 방향, 자루 기울기
const GRIPS = {
  hero: [[.0009, .0518, -.022], [-1, 0, 0], 15],
  footman: [[-.0025, .0603, -.0305], [-1, 0, 0], 40],
  goblin: [[-.0041, .0662, -.0273], [-1, 0, 0], 40],
};
export function grip(weapon, who, size) {
  const [at, thumb, slant] = GRIPS[who], a = THREE.MathUtils.degToRad(slant), y = new THREE.Vector3(0, 1, 0);
  const up = new THREE.Vector3(...thumb).multiplyScalar(Math.cos(a)).addScaledVector(y, Math.sin(a)).normalize();
  const edge = y.clone().addScaledVector(up, -up.y).normalize();
  weapon.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(edge, up, edge.clone().cross(up)));
  weapon.scale.setScalar(size);
  weapon.position.set(...at).addScaledVector(up, -.035 * size);
}

export class Actor {
  static async make(name, { file = name, at = [0, 0, 0], scale = 1, turn = 0, sword = 0, shield = 0 } = {}) {
    const a = new Actor(), gltf = await load(file);
    a.name = name;
    a.root = new THREE.Group();
    a.body = clone(gltf.scene);
    a.root.add(a.body);
    a.root.position.set(...at);
    a.root.scale.setScalar(scale);
    a.root.rotation.y = turn;
    a.mixer = new THREE.AnimationMixer(a.body);
    a.clips = Object.fromEntries(gltf.animations.map(c => [c.name, c]));
    if (sword) {
      a.sword = await prop('sword');
      a.body.getObjectByName('RightHand').add(a.sword);
      grip(a.sword, name, sword);
    }
    if (shield) {
      a.shield = await prop('shield', { at: [0, .1, .095], scale: shield });
      a.body.getObjectByName('LeftForeArm').add(a.shield);
    }
    return a;
  }
  play(name, { from = 0, speed = 1, loop = true, end, fade = 0 } = {}) {
    let clip = this.clips[name];
    if (end) { clip = clip.clone(); clip.duration = end; }
    const old = this.action;
    this.action = this.mixer.clipAction(clip);
    this.action.reset();
    this.action.time = from;
    this.action.timeScale = speed;
    this.action.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity);
    this.action.clampWhenFinished = !loop;
    if (old && old !== this.action) { if (fade) this.action.crossFadeFrom(old, fade); else old.stop(); }
    this.action.play();
    return this;
  }
}

export function lights(scene, { size = 16, shadow = 1024 } = {}) {
  scene.add(new THREE.HemisphereLight('#dff0ff', '#7da24a', 1.9));
  const sun = new THREE.DirectionalLight('#fff0cf', 3.4);
  sun.position.set(-9, 15, 11);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(shadow);
  Object.assign(sun.shadow.camera, { left: -size, right: size, top: size, bottom: -size, near: 1, far: 60 });
  sun.shadow.normalBias = .03;
  sun.shadow.bias = -.0004;
  scene.add(sun);
  return sun;
}

/* 느린 기기에서는 해상도를 낮춰 그린다. 가장 낮춰도 느리면 그리기를 그만두고 그림으로 바꾼다.
   주소에 ?3d를 붙이면 화질을 낮추지 않고(시험과 촬영용), ?3d=auto는 자동 조절까지 켠 채로 3D를 켠다 */
const STEPS = [1, .7, .5], PIXELS = 3e6, FULL = /[?&]3d(&|$)/.test(location.search);
let level = 0;
export function fit(r, w, h) {
  const k = Math.min(devicePixelRatio, r.maxRatio, Math.sqrt(PIXELS / (w * h))) * STEPS[level];
  if (Math.abs(k - r.getPixelRatio()) > .001) r.setPixelRatio(k);
  r.setSize(w, h, false);
}
function governor({ size, fail }) {
  let gaps = [], skip = 4, done = FULL, before = 0;
  return {
    rest() { gaps = []; skip = 4; },
    add(gap) {
      if (done || skip-- > 0) return;
      gaps.push(gap);
      if (gaps.length < 4 || gaps.length < 40 && gaps.reduce((a, b) => a + b) < 1500) return;
      const mid = gaps.sort((a, b) => a - b)[gaps.length >> 1]; gaps = []; skip = 4;
      if (mid > 250 || level === STEPS.length - 1 && mid > 80) { done = true; fail(); return; }
      if (mid < 24) { before = 0; return; }
      // 낮춰도 간격이 그대로면 화면이 원래 초당 30번만 바뀌는 것이므로 화질을 되돌린다
      if (before && mid < 45 && mid > before * .9) { done = true; level = 0; size(); return; }
      if (level < STEPS.length - 1) { before = mid; level++; size(); }
    },
  };
}

export function renderer(canvas, { alpha = false, max = 1.75 } = {}) {
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha, powerPreference: 'high-performance' });
  r.outputColorSpace = THREE.SRGBColorSpace;
  r.toneMapping = THREE.ACESFilmicToneMapping;
  r.toneMappingExposure = 1.05;
  r.shadowMap.enabled = true;
  r.shadowMap.type = THREE.PCFSoftShadowMap;
  r.maxRatio = max;
  return r;
}

// 보일 때만 그린다. go()가 거짓이거나 게임 창이 열려 있으면 쉰다
export function loop(element, draw, go = () => true, tune) {
  let on = false, last = 0, id = 0;
  const pace = governor(tune);
  const tick = t => {
    id = 0;
    if (!on || document.hidden) return;
    id = requestAnimationFrame(tick);
    // 120Hz 화면에서도 초당 60번 남짓만 그린다
    const gap = t - last; if (gap < 10) return;
    last = t;
    if (go() && !document.body.classList.contains('in-game')) { draw(Math.min(.05, gap / 1000)); pace.add(gap); } else pace.rest();
  };
  const wake = () => { if (on && !document.hidden && !id) { last = performance.now(); pace.rest(); id = requestAnimationFrame(tick); } };
  // 거의 다 지나간 장면은 그리지 않는다
  new IntersectionObserver(([e]) => { on = e.intersectionRatio > .12; wake(); }, { threshold: [0, .12, .2] }).observe(element);
  document.addEventListener('visibilitychange', wake);
}
export { THREE };
