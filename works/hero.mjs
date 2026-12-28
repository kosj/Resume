// 첫 화면: 같은 장면을 두 번 그린다. 왼쪽은 메시, 오른쪽은 완성된 게임 화면.
import { THREE, Actor, prop, texture, lights, renderer, loop, load, fit } from './kit.mjs';

const BLUE = '#1b45bd';
const smooth = THREE.MathUtils.smoothstep;
const hill = (x, z) => {
  const side = smooth(Math.abs(x - 3), 13, 34), back = smooth(-z, 17, 44);
  return (side * 5.5 + back * 7) * (.75 + .25 * Math.sin(x * .21 + z * .13)) + Math.sin(x * .5) * Math.cos(z * .43) * .12 * smooth(-z, 4, 12);
};
// 길의 가운데 선: 앞을 가로질러 성문으로 올라간다
const road = new THREE.CatmullRomCurve3([[-26, 1.2], [-14, .5], [-6, -.2], [1, -.6], [7, -1.8], [9.4, -5.4], [7.4, -9.6], [6.2, -14.5]].map(([x, z]) => new THREE.Vector3(x, 0, z)));

function ground(grass, dirt) {
  const S = 110, N = 150, geo = new THREE.PlaneGeometry(S, S, N, N).rotateX(-Math.PI / 2).translate(0, 0, -30);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, hill(p.getX(i), p.getZ(i)));
  geo.computeVertexNormals();
  const c = document.createElement('canvas'), W = 1024, m = 48;
  c.width = c.height = W;
  const g = c.getContext('2d');
  g.fillRect(0, 0, W, W);
  g.strokeStyle = '#fff'; g.lineWidth = 2.7 / m * W; g.lineCap = 'round'; g.filter = 'blur(9px)';
  g.beginPath();
  road.getSpacedPoints(80).forEach(v => g.lineTo((v.x + m / 2) / m * W, (v.z + m / 2 + 4) / m * W));
  g.stroke();
  const mask = new THREE.CanvasTexture(c);
  mask.flipY = false;
  const mat = new THREE.MeshStandardMaterial({ map: grass, roughness: 1, envMapIntensity: 0 });
  mat.onBeforeCompile = s => {
    s.uniforms.dirt = { value: dirt }; s.uniforms.mask = { value: mask };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;uniform sampler2D dirt;uniform sampler2D mask;')
      .replace('#include <map_fragment>', `vec3 a=texture2D(map,vW.xz*.16).rgb,a2=texture2D(map,vW.xz*.037+.3).rgb,b=texture2D(dirt,vW.xz*.2).rgb;
        vec3 g=mix(a,a2,.45)*vec3(1.02,1.08,.86);float n=dot(a,vec3(.33))-.35;vec2 q=(vW.xz+vec2(24.,28.))/48.;
        float r=(q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.)?texture2D(mask,q).r:0.;r=smoothstep(.34,.6,r+n*.7);
        diffuseColor.rgb*=mix(g,b*1.12,r);`);
  };
  const o = new THREE.Mesh(geo, mat);
  o.receiveShadow = true; o.layers.set(1);
  // 메시 화면에는 성긴 격자를 보여 준다
  const grid = new THREE.PlaneGeometry(S, S, 74, 74).rotateX(-Math.PI / 2).translate(0, 0, -30), q = grid.attributes.position;
  for (let i = 0; i < q.count; i++) q.setY(i, hill(q.getX(i), q.getZ(i)));
  const wire = new THREE.Mesh(grid);
  wire.layers.set(2);
  return [o, wire];
}

function tufts(count) {
  const geo = new THREE.BufferGeometry(), v = [], k = [];
  for (let i = 0; i < 5; i++) {
    const a = i * 1.256, x = Math.cos(a) * .07, z = Math.sin(a) * .07, w = .022, h = .2 + (i % 3) * .06;
    v.push(x - w, 0, z, x + w, 0, z, x * 2.3, h, z * 2.3);
    k.push(.2, .42, .07, .2, .42, .07, .62, .86, .25);
  }
  geo.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(k, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(v.map((_, i) => i % 3 === 1 ? 1 : 0), 3));
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 1 });
  const time = { value: 0 };
  mat.onBeforeCompile = s => {
    s.uniforms.time = time;
    s.vertexShader = 'uniform float time;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat w=sin(time*1.7+instanceMatrix[3].x*.7+instanceMatrix[3].z)*.05;transformed.x+=w*position.y*4.;');
  };
  const mesh = new THREE.InstancedMesh(geo, mat, count), o = new THREE.Object3D(), pts = road.getSpacedPoints(160);
  let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < count;) {
    const near = rnd() < .6, x = (rnd() - .5) * (near ? 22 : 46) + 2, z = near ? 6 - rnd() * 12 : 4 - rnd() * 32;
    if (pts.some(p => Math.hypot(p.x - x, p.z - z) < 1.3)) { if (rnd() < .9) continue; }
    o.position.set(x, hill(x, z), z); o.rotation.y = rnd() * 6; o.scale.setScalar(.7 + rnd() * .9); o.updateMatrix(); mesh.setMatrixAt(i++, o.matrix);
  }
  mesh.receiveShadow = true; mesh.layers.set(1); mesh.time = time;
  return mesh;
}

function sky() {
  const c = document.createElement('canvas'); c.width = 4; c.height = 512;
  const g = c.getContext('2d'), k = g.createLinearGradient(0, 0, 0, 512);
  [[0, '#1c56c6'], [.34, '#2d74dd'], [.56, '#7db9f3'], [.7, '#d5edfb'], [1, '#d5edfb']].forEach(([a, b]) => k.addColorStop(a, b));
  g.fillStyle = k; g.fillRect(0, 0, 4, 512);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// still: 움직이지 않는 채로 볼 때. 달리는 무리를 처음부터 화면 안에 세워 둔다
export async function hero(canvas, { small = false, still = false } = {}) {
  const R = renderer(canvas, { max: small ? 1.5 : 1.75 }), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, 1, .5, 140);
  R.autoClear = false;
  const day = sky(), haze = new THREE.Fog('#cfe6f7', 26, 95), ink = new THREE.Fog(BLUE, 14, 52);
  lights(scene, { size: 17, shadow: small ? 1024 : 2048 }).position.set(-11, 17, 12);
  scene.traverse(o => o.isLight && o.layers.enableAll());

  // 차례로 기다리지 않게 쓸 모델을 한꺼번에 받기 시작한다
  ['sword', small ? 'hero-s' : 'hero', small ? 'castle-s' : 'castle', 'tree', 'rocks', 'flowers', ...(small ? [] : ['mage', 'archer', 'pine', 'crystals', 'lamp'])].forEach(n => load(n).catch(() => {}));
  const [grass, dirt] = await Promise.all([texture('grass.webp'), texture('dirt.webp')]);
  const blades = tufts(small ? 900 : 2600);
  scene.add(...ground(grass, dirt), blades);
  const put = async (name, x, z, scale, turn = 0) => scene.add(await prop(name, { at: [x, hill(x, z) - .03, z], scale, turn }));
  const D = Math.PI / 180;
  const knight = await Actor.make('hero', { file: small ? 'hero-s' : 'hero', at: [2, 0, 4.1], scale: 2.9, turn: -5 * D, sword: .43 });
  knight.play('cheer', { from: 3.55, speed: .8 });
  scene.add(knight.root);

  // 휴대폰에서는 화면 밖에 놓이는 탑과 소나무, 수정, 늑대를 받지 않는다(약 1.3MB)
  await Promise.all([
    put(small ? 'castle-s' : 'castle', 6.2, -17.5, 1.18, -4 * D),
    ...[[-14.5, -4.6, 1], [-9.2, -12, 1], [-1.6, -13.5, .95], [15.6, -10.5, 1.2], [17.5, -4, 1.05], [-19, -9, 1.3], [20.5, -14, 1.4]].map(([x, z, s], i) => put('tree', x, z, s, i)),
    ...(small ? [] : [
      put('mage', -4.6, -7.4, .9, 20 * D), put('archer', 12.6, -6.6, .95, -24 * D), put('archer', -10.5, -7.6, .9, 30 * D),
      ...[[-6, -18.5, 1], [-12, -13, 1.2], [13.4, -15, 1.2], [-16.5, -14, 1.35], [18, -19, 1.4], [-9.4, -17, 1.3], [-23, -14, 1.5]].map(([x, z, s], i) => put('pine', x, z, s, i * 2)),
      put('crystals', -6.1, -5.4, .7, 1), put('crystals', -1.4, -6.9, .55, 4),
      put('lamp', 8.2, -4.4, .72, .4), put('lamp', -9, -1.8, .72, -.5),
    ]),
    put('rocks', -6.6, 3.2, .62, 1), put('rocks', 10.2, -2.9, .8, 3),
    ...[[-3.2, 3.6], [1.5, 4.2], [7.2, 1.6], [-8.6, 3], [2.4, -3.4], [-1.4, -3], [10.5, 1.2]].map(([x, z], i) => put('flowers', x, z, .75 + i % 3 * .12, i)),
  ]);

  // 왼쪽에서 오른쪽으로 달리며 경계선을 넘는 행렬
  const cast = [['goblin', 1.25, 2.1], ['goblin', 1.35, 2.1], [small ? 'goblin' : 'wolf', small ? 1.3 : 1.7, small ? 2.1 : .5], ['goblin', 1.2, 2.1], ['footman', 1.55, 2], ['footman', 1.5, 2], ['footman', 1.55, 2]];
  const team = [], total = road.getLength() * .74, back = still ? 0 : small ? 5 : 11;
  // 첫 장면을 먼저 보여 주고, 달리는 무리는 받는 대로 왼쪽에서 들여보낸다
  let coming = Promise.resolve();
  const crowd = () => coming = Promise.all(cast.map(async ([name, scale, speed], i) => {
    const a = await Actor.make(name, { scale, ...(name === 'footman' ? { sword: .37, shield: .42 } : {}) });
    a.play('run', { from: i * .37, speed });
    a.body.rotation.y = name === 'wolf' ? 0 : Math.PI / 2;
    a.lane = [.35, -.45, .05, .5, .3, -.5, .15][i];
    a.at = [25.6, 24, 21.6, 20.2, 17, 15.8, 14.4][i] - back;
    await R.compileAsync(a.root, camera, scene); scene.add(a.root); team.push(a);
  }));

  const fill = new THREE.MeshLambertMaterial({ color: '#2a5be0', emissive: '#12349c', polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
  const wire = new THREE.MeshBasicMaterial({ color: '#eaf2ff', wireframe: true, transparent: true, opacity: .42 });
  const state = { split: .5, w: 1, h: 1 }, clock = { t: 0 };
  const up = new THREE.Vector3(0, 1, 0), side = new THREE.Vector3(), pos = new THREE.Vector3(), tan = new THREE.Vector3();

  function size() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    state.w = w; state.h = h;
    fit(R, w, h);
    const a = camera.aspect = w / h;
    // 가로로 넓으면 멀리, 세로로 길면 기사 쪽으로 다가간다
    camera.fov = a > 1 ? 30 : 34;
    camera.position.set(a > 1 ? .5 : 2, a > 1 ? 2.9 : 3.3, a > 1 ? 17.5 : 16.5);
    camera.lookAt(a > 1 ? .9 : 2.05, a > 1 ? 4 : 4.9, 0);
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(size).observe(canvas); size();
  // 셰이더를 미리 준비해 첫 장면에서 화면이 멈칫하지 않게 한다
  scene.background = day; scene.fog = haze; camera.layers.enable(1);
  await R.compileAsync(scene, camera);

  function advance(dt) {
    clock.t += dt; blades.time.value = clock.t;
    knight.mixer.update(dt);
    for (const a of team) {
      a.at = (a.at + dt * 1.55) % total;
      const u = a.at / road.getLength();
      road.getPointAt(u, pos); road.getTangentAt(u, tan);
      side.crossVectors(up, tan).multiplyScalar(a.lane);
      a.root.position.copy(pos).add(side); a.root.position.y = hill(a.root.position.x, a.root.position.z);
      a.root.rotation.y = Math.atan2(tan.x, tan.z);
      a.mixer.update(dt);
    }
  }
  let turn = 0;
  function draw() {
    const { w, h } = state, x = Math.round(w * state.split);
    R.setScissorTest(false); R.clear();
    // 그림자는 두 번에 한 번만 다시 그린다
    R.shadowMap.autoUpdate = false; if (turn++ % 2 === 0) R.shadowMap.needsUpdate = true;
    R.setScissorTest(true);
    if (x < w) {
      R.setScissor(x, 0, w - x, h);
      scene.background = day; scene.fog = haze; scene.overrideMaterial = null; camera.layers.set(0); camera.layers.enable(1);
      R.render(scene, camera);
    }
    if (x > 0) {
      R.setScissor(0, 0, x, h);
      R.setClearColor(BLUE); R.clear();
      scene.background = null; scene.fog = ink; camera.layers.set(0); camera.layers.enable(2);
      scene.overrideMaterial = fill; R.render(scene, camera);
      scene.overrideMaterial = wire; R.render(scene, camera);
    }
  }
  return { state, advance, draw, crowd, loop: (f, go, fail) => loop(canvas, dt => { advance(dt); f?.(dt); draw(); }, go, { size, fail: () => { fail(); coming.catch(() => {}).then(() => { R.dispose(); R.forceContextLoss(); }); } }) };
}
