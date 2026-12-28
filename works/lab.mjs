// AI가 준 동작을 그대로 쓴 화면과 고친 화면을 나란히 그린다.
// 고친 값은 게임 코드의 것이다: rune-bastion-defence/scripts/entities/character_model.gd, scripts/data/db.gd
import { THREE, Actor, texture, lights, renderer, loop } from './kit.mjs';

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
    const way = arrow(); way.position.set(.1, .012, 1.02); scene.add(way);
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
    w.play('run', { speed: v.raw ? 1.64 : .47 }); wolf.add(w.root);
    v.sets = { run: { o: run, a: f, pace: 1.4, slow: 1, look: .86, dist: 6.4 }, fall: { o: fall, a: g, pace: 0, slow: 1, look: .62, dist: 6.2, start }, wolf: { o: wolf, a: w, pace: 3.9 * 1.75 / 1.7, slow: .4, look: .6, dist: 6.6 } };
    for (const s of Object.values(v.sets)) { s.o.visible = false; v.scene.add(s.o); }
  }
  await Promise.all(views.map(build));

  const state = { w: 1, h: 1, which: 'run', t: 0 };
  const size = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
    state.w = w; state.h = h; R.setSize(w, h, false);
  };
  new ResizeObserver(size).observe(canvas); size();

  function show(which) {
    state.which = which; state.t = 0;
    for (const v of views) for (const [k, s] of Object.entries(v.sets)) { s.o.visible = k === which; v.way.visible = which !== 'fall'; }
    for (const v of views) v.sets.fall.start();
  }
  show('run');
  function advance(dt) {
    state.t += dt;
    if (state.which === 'fall' && state.t > 4) { state.t = 0; for (const v of views) v.sets.fall.start(); }
    for (const v of views) {
      const s = v.sets[state.which], d = dt * s.slow;
      s.a.mixer.update(d);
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
      const far = s.dist * Math.max(1, .78 / camera.aspect);
      camera.position.set(-.55, 1.15 + far * .18, far); camera.lookAt(0, s.look, 0); camera.updateProjectionMatrix();
      R.setViewport(x, 0, ww, h); R.setScissor(x, 0, ww, h); R.render(v.scene, camera);
    });
  }
  return { state, show, advance, draw, loop: (f, go) => loop(canvas, dt => { advance(dt); f?.(dt); draw(); }, go) };
}
