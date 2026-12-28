// AI가 준 동작을 그대로 쓴 화면과 고친 화면을 나란히 그린다.
// 고친 값은 게임 코드의 것이다: rune-bastion-defence/scripts/entities/character_model.gd, scripts/data/db.gd
import { THREE, Actor, texture, lights, renderer, loop, fit } from './kit.mjs';

const BLUE = '#16389c';
function gridTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#2350c8'; g.fillRect(0, 0, 256, 256);
  g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 3; g.strokeRect(0, 0, 256, 256);
  g.strokeStyle = 'rgba(255,255,255,.16)'; g.lineWidth = 2; g.beginPath();
  for (const k of [64, 128, 192]) { g.moveTo(k, 0); g.lineTo(k, 256); g.moveTo(0, k); g.lineTo(256, k); }
  g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return t;
}
function arrow() {
  const s = new THREE.Shape([[-.9, -.09], [.25, -.09], [.25, -.26], [.8, 0], [.25, .26], [.25, .09], [-.9, .09]].map(p => new THREE.Vector2(...p)));
  const m = new THREE.Mesh(new THREE.ShapeGeometry(s), new THREE.MeshBasicMaterial({ color: '#ffc531', toneMapped: false }));
  m.rotation.x = -Math.PI / 2;
  return m;
}

// 앞발 하나가 땅에 닿아 있는 동안 지나간 자리를 땅에 남긴다. 미끄러지면 길게 끌리고, 제대로 디디면 점이 된다
const FEET = ['f_toeL'];
function tracks({ root: body, mixer }, parent) {
  const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mat = new THREE.MeshBasicMaterial({ color: '#ffc531', toneMapped: false });
  const marks = Array.from({ length: 28 }, () => { const m = new THREE.Mesh(geo, mat); m.visible = false; parent.add(m); return { m, a: 0, b: 0 }; });
  const feet = FEET.map(n => ({ bone: body.getObjectByName(n), low: Infinity, mark: null })), at = new THREE.Vector3();
  let next = 0, gone = 0;
  // 한 바퀴 돌려 발마다 가장 낮은 높이를 먼저 잰다
  for (let i = 0; i < 50; i++) { mixer.update(.02); body.updateWorldMatrix(true, true); for (const f of feet) f.low = Math.min(f.low, f.bone.getWorldPosition(at).y); }
  return {
    clear() { marks.forEach(k => { k.m.visible = false; }); feet.forEach(f => { f.mark = null; }); },
    step(moved) {
      gone += moved; body.updateWorldMatrix(true, true);
      for (const f of feet) {
        f.bone.getWorldPosition(at);
        const down = at.y < f.low + .045, x = at.x + gone;
        if (!down) { f.mark = null; continue; }
        if (!f.mark) { f.mark = marks[next++ % marks.length]; f.mark.a = f.mark.b = x; f.mark.m.position.set(0, .016, at.z + .2); f.mark.m.visible = true; }
        f.mark.a = Math.min(f.mark.a, x); f.mark.b = Math.max(f.mark.b, x);
      }
      for (const k of marks) { k.m.position.x = (k.a + k.b) / 2 - gone; k.m.scale.set(k.b - k.a + .05, 1, .2); }
    },
  };
}

export async function lab(canvas, { small = false } = {}) {
  const R = renderer(canvas, { max: small ? 1.5 : 1.75 }), camera = new THREE.PerspectiveCamera(26, 1, .1, 60);
  const [dirt, grass] = await Promise.all([texture('dirt.webp'), texture('grass.webp')]);
  const views = ['raw', 'fixed'].map(kind => {
    const scene = new THREE.Scene(), raw = kind === 'raw';
    scene.background = new THREE.Color(raw ? BLUE : '#a5d3f7');
    scene.fog = new THREE.Fog(raw ? BLUE : '#a5d3f7', 8, 21);
    lights(scene, { size: 5, shadow: 1024 });
    const lane = raw ? gridTexture() : dirt.clone(), field = raw ? null : grass.clone();
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, raw ? 40 : 2.6), new THREE.MeshStandardMaterial({ map: lane, roughness: 1 }));
    lane.repeat.set(raw ? 40 : 14, raw ? 40 : .9);
    floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
    if (field) {
      field.repeat.set(14, 14);
      const g = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshStandardMaterial({ map: field, roughness: 1, color: '#e8f2c8' }));
      g.rotation.x = -Math.PI / 2; g.position.y = -.012; g.receiveShadow = true; scene.add(g);
    }
    const way = arrow(); way.position.set(0, .012, .98); way.scale.setScalar(.8); scene.add(way);
    return { scene, raw, lane, field, way, sets: {} };
  });

  const half = Math.PI / 2;
  async function build(v) {
    const run = new THREE.Group(), fall = new THREE.Group(), wolf = new THREE.Group();
    const f = await Actor.make('footman', { scale: 1.75, turn: half, sword: .37, shield: .42 });
    f.play('run', { speed: 1.5 }); f.body.rotation.y = v.raw ? 0 : half; run.add(f.root);
    const g = await Actor.make('goblin', { scale: 1.75, turn: .35 });
    const start = () => g.play('death', { loop: false, end: v.raw ? undefined : 1.7 });
    start(); fall.add(g.root);
    const w = await Actor.make('wolf', { scale: 1.75, turn: half });
    w.play('run', { speed: v.raw ? 1.64 : .5 }); wolf.add(w.root);
    v.sets = { run: { o: run, a: f, pace: 1.4, slow: 1, look: .8, dist: 4.5, wide: .8 }, fall: { o: fall, a: g, pace: 0, slow: 1, look: .52, dist: 4.3, wide: .95, start }, wolf: { o: wolf, a: w, pace: 3.9 * 1.75 / 1.7, slow: .4, look: .42, dist: 3.7, wide: 1.25, side: .55, ahead: .12, up: .16, tracks: tracks(w, wolf) } };
    for (const s of Object.values(v.sets)) { s.o.visible = false; v.scene.add(s.o); }
  }
  await Promise.all(views.map(build));

  const state = { w: 1, h: 1, which: 'run', t: 0 };
  const size = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
    state.w = w; state.h = h; fit(R, w, h);
  };
  new ResizeObserver(size).observe(canvas); size();

  function show(which) {
    state.which = which; state.t = 0;
    for (const v of views) for (const [k, s] of Object.entries(v.sets)) { s.o.visible = k === which; v.way.visible = which === 'run'; }
    for (const v of views) { v.sets.fall.start(); v.sets.wolf.tracks.clear(); }
  }
  show('run');
  function advance(dt) {
    state.t += dt;
    if (state.which === 'fall' && state.t > 4) { state.t = 0; for (const v of views) v.sets.fall.start(); }
    for (const v of views) {
      const s = v.sets[state.which], d = dt * s.slow;
      s.a.mixer.update(d); s.tracks?.step(d * s.pace);
      v.lane.offset.x += d * s.pace * v.lane.repeat.x / 40;
      if (v.field) v.field.offset.x += d * s.pace * v.field.repeat.x / 40;
    }
  }
  function draw() {
    const { w, h } = state, m = Math.round(w / 2);
    R.setScissorTest(true);
    views.forEach((v, i) => {
      const s = v.sets[state.which], x = i ? m : 0, ww = i ? w - m : m;
      camera.aspect = ww / h; camera.fov = 26;
      const far = s.dist * Math.max(1, s.wide / camera.aspect) * (state.which === 'run' && camera.aspect > .7 ? 1.25 : 1);
      camera.position.set(s.side ?? -.45, s.look + far * (s.up ?? .2), far); camera.lookAt(s.ahead ?? 0, s.look, 0); camera.updateProjectionMatrix();
      R.setViewport(x, 0, ww, h); R.setScissor(x, 0, ww, h); R.render(v.scene, camera);
    });
  }
  return { state, show, advance, draw, loop: (f, go, fail) => loop(canvas, dt => { advance(dt); f?.(dt); draw(); }, go, { size, fail: () => { R.dispose(); R.forceContextLoss(); fail(); } }) };
}
