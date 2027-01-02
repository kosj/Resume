const $ = (s, o = document) => o.querySelector(s), $$ = (s, o = document) => [...o.querySelectorAll(s)];
const still = matchMedia('(prefers-reduced-motion: reduce)');
const small = matchMedia('(max-width: 899px)');
const saver = navigator.connection?.saveData;
const near = (el, margin, run) => new IntersectionObserver(([e], io) => { if (e.isIntersecting) { io.disconnect(); run(); } }, { rootMargin: margin }).observe(el);
// 그래픽 가속이 꺼진 브라우저는 3D를 CPU로 그려서 스크롤까지 느려진다
const webgl = (() => { try { const g = document.createElement('canvas').getContext('webgl2'), i = g.getExtension('WEBGL_debug_renderer_info'), name = g.getParameter(i ? i.UNMASKED_RENDERER_WEBGL : g.RENDERER); g.getExtension('WEBGL_lose_context')?.loseContext(); return /[?&]3d\b/.test(location.search) || !/swiftshader|llvmpipe|softpipe|basic render|software/i.test(name); } catch { return false; } })();
// 느린 통신이나 데이터 절약, 느린 기기에서는 3D 대신 같은 장면의 그림을 보여 준다
let light = !webgl || saver || (small.matches && /2g|3g/.test(navigator.connection?.effectiveType || ''));

/* 움직임은 한곳에서 켜고 끈다. 움직임 줄이기를 켠 사람에게는 멈춘 채로 시작한다 */
let moving = !still.matches && !saver;
const onMotion = [], buttons = $$('.motion');
const label = () => { document.body.classList.toggle('calm', !moving); buttons.forEach(b => { b.classList.toggle('paused', !moving); b.title = b.classList.contains('word') ? (moving ? '영상 멈추기' : '영상 재생') : `화면 움직임 ${moving ? '멈추기' : '켜기'}`; b.setAttribute('aria-label', b.title); if (b.classList.contains('word')) b.textContent = moving ? '영상 멈추기' : '영상 재생'; }); };
buttons.forEach(b => b.addEventListener('click', () => { moving = !moving; label(); onMotion.forEach(f => f()); }));
label();

/* 두 장면의 경계선: 손잡이를 끌거나, 가리키거나, 방향키로 옮긴다 */
function divider(host, home, after, changed = () => {}) {
  const range = $('.wipe input', host), KNOB = parseFloat(getComputedStyle(range).height) || 64;
  const d = { split: home, goal: home, home, touched: false, range };
  let wide = host.clientWidth; const width = () => wide;
  d.place = () => { host.style.setProperty('--s', `${d.split * 100}%`); range.setAttribute('aria-valuetext', `${after} ${Math.round((1 - d.split) * 100)}%`); changed(); };
  d.sync = () => { range.value = (d.split * width() - KNOB / 2) / (width() - KNOB) * 100; };
  d.set = v => { d.goal = d.split = v; d.place(); d.sync(); };
  let held = false;
  range.addEventListener('input', () => { d.touched = held = true; d.goal = d.split = (KNOB / 2 + range.value / 100 * (width() - KNOB)) / width(); d.place(); });
  range.addEventListener('keydown', e => {
    const way = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
    if (!way) return;
    e.preventDefault(); d.touched = held = true; d.set(Math.min(.97, Math.max(.03, d.split + way * .03)));
  });
  // 마우스는 가리키는 곳으로, 휴대폰은 장면을 옆으로 밀면 경계선이 따라온다. 세로로 넘길 때는 그대로 둔다
  let from = null;
  host.addEventListener('pointerdown', e => { from = [e.clientX, e.clientY]; });
  host.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse' && from) { const dx = Math.abs(e.clientX - from[0]), dy = Math.abs(e.clientY - from[1]); if (dx < 10 || dx < dy * 1.5) return; from = null; }
    if (e.target === range || e.target.closest('a,button') || (e.pointerType === 'mouse' ? !e.movementX && !e.movementY : !e.buttons)) return;
    d.touched = true; held = false;
    d.goal = Math.min(.97, Math.max(.03, (e.clientX - host.getBoundingClientRect().left) / width()));
    d.follow();
  });
  // 손잡이로 맞춰 둔 자리와 손가락으로 민 자리는 그대로 둔다
  host.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' && !held) { d.goal = d.home; d.follow(); } });
  d.follow = () => d.set(d.goal);
  new ResizeObserver(() => { wide = host.clientWidth; d.sync(); }).observe(host);
  d.place(); d.sync();
  return d;
}

/* 첫 화면 */
(async () => {
  const hero = $('.hero'), wipe = $('.wipe', hero), copy = $('.hero-copy'), nav = $('.top nav'), canvas = $('.hero-canvas');
  let scene, d, t = 0;
  // 경계선이 제목과 메뉴를 가로지르지 않게, 지나는 자리에 따라 시작 높이를 바꾼다
  let edge = 0, low = 0, wide = hero.clientWidth;
  const line = () => { if (d) wipe.style.setProperty('--top', `${d.split * wide < edge ? low : 78}px`); };
  d = divider(hero, small.matches ? .35 : .55, '완성된 모습', () => {
    if (scene) scene.state.split = d.split;
    line(); if (!d) return; hero.classList.toggle('end', d.split * wide > wide - 150); hero.classList.toggle('start', d.split * wide < 112);
    hero.classList.toggle('far', (1 - d.split) * wide < (wide <= 560 ? 190 : 240));
  });
  const fit = () => {
    wide = hero.clientWidth;
    const r = document.createRange(); r.selectNodeContents(copy);
    edge = small.matches ? Infinity : r.getBoundingClientRect().right + 16; low = copy.offsetTop + copy.offsetHeight + 14; line();
  };
  fit(); addEventListener('resize', fit); document.fonts?.ready.then(fit);
  // 3D를 쓸 수 없으면 그림 두 장으로 견준다
  if (light) { $('.motion', hero).hidden = true; return; }
  if (document.readyState !== 'complete') await new Promise(r => addEventListener('load', r, { once: true }));
  try {
    // 불러올 코드를 한 번에 요청한다
    ['three', 'three/addons/loaders/GLTFLoader.js', 'three/addons/libs/meshopt_decoder.module.js', 'three/addons/utils/SkeletonUtils.js', 'three/addons/utils/BufferGeometryUtils.js', './kit.mjs'].forEach(m => import(m).catch(() => {}));
    const { hero: build } = await import('./hero.mjs');
    scene = await build(canvas, { small: small.matches, still: !moving });
  } catch (e) { console.warn('3D 장면을 열지 못해 그림으로 보여 줍니다.', e); $('.motion', hero).hidden = true; return; }
  scene.state.split = d.split; scene.advance(.01); scene.draw(); hero.classList.add('live');
  // 달리는 무리는 첫 화면을 보고 있을 때만 받는다
  setTimeout(() => near(hero, '-40% 0px 0px', () => light || scene.crowd().then(() => { if (!moving) { scene.advance(.01); scene.draw(); } }).catch(e => console.warn('달리는 무리를 불러오지 못했습니다.', e))), 700);
  new ResizeObserver(() => { if (!moving && !light) scene.draw(); }).observe(canvas);
  // 움직일 때는 부드럽게 따라가고, 멈춰 있을 때는 바로 옮긴다
  d.follow = () => { if (!moving) d.set(d.goal); };
  const place = d.place; d.place = () => { place(); if (!moving && !light) scene.draw(); };
  scene.loop(dt => {
    t += dt;
    // 처음에는 경계선이 한 번 지나가며 기사를 메시에서 완성된 모습으로 바꾼다
    if (!d.touched) d.goal = t < 1 ? .8 : d.home + Math.sin((t - 1) * .5) * .02;
    if (Math.abs(d.goal - d.split) > .0005) {
      d.split += (d.goal - d.split) * (1 - Math.exp(-dt * (d.touched ? 7 : 2.4))); d.place();
      if (document.activeElement !== d.range) d.sync();
    }
  }, () => moving && !light, () => {
    // 이 기기에는 3D가 무겁다. 같은 장면의 그림으로 바꾸고, 아래의 3D 비교도 그림으로 보여 준다
    light = true; hero.classList.remove('live'); $('.motion', hero).hidden = true;
    d.place = place; d.follow = () => d.set(d.goal); d.set(d.touched ? d.split : d.home);
  });
})();

/* 화면에 보일 때만 영상을 재생한다 */
const seen = new Set();
const playing = v => {
  const game = v.closest('.game');
  if (seen.has(v) && moving && (!game || small.matches || game.classList.contains('on'))) v.play().catch(() => {});
  else v.pause();
};
const watch = new IntersectionObserver(list => list.forEach(e => { seen[e.isIntersecting ? 'add' : 'delete'](e.target); playing(e.target); }), { threshold: .25 });
$$('video').forEach(v => watch.observe(v));
onMotion.push(() => $$('video').forEach(playing));

/* 첫 화면을 지나면 구역 메뉴가 나오고, 지금 보는 구역을 표시한다 */
new IntersectionObserver(([e]) => document.body.classList.toggle('past', !e.isIntersecting), { rootMargin: '-60px 0px 0px' }).observe($('.hero'));
{
  const links = $$('.bar li a'), io = new IntersectionObserver(list => list.forEach(e => { const a = links.find(l => l.hash === `#${e.target.id}`); if (!a) return; if (!e.isIntersecting) return a.removeAttribute('aria-current'); a.setAttribute('aria-current', 'true'); const box = a.closest('ul'); box.scrollTo({ left: a.offsetLeft - (box.clientWidth - a.offsetWidth) / 2 }); }), { rootMargin: '-45% 0px -54%' });
  links.forEach(l => io.observe($(l.hash)));
}

/* 게임 그림은 목록에 다가갈 때 받는다 */
near($('.reel'), '300px', () => $$('.film video').forEach(v => { v.poster = v.dataset.poster; v.style.backgroundImage = `url(${v.dataset.poster})`; }));
near($('.probe'), '900px', () => { const v = $('.probe-film video'); v.poster = v.dataset.poster; });
near($('.mage'), '900px', () => $$('.mage video').forEach(v => { v.poster = v.dataset.poster; }));
near($('.fields'), '600px', () => $('.fields').classList.add('near'));

/* 게임 고르기: 가리키거나 누른 게임이 펼쳐진다 */
const games = $$('.game');
const open = g => {
  if (!g.classList.contains('on')) g.since = Date.now();
  games.forEach(o => { o.classList.toggle('on', o === g); $('.game-open', o)?.setAttribute('aria-expanded', o === g); playing($('video', o)); });
};
// 메뉴나 작은 그림을 눌러 화면이 옮겨지면, 마우스를 움직이기 전까지는 그 아래에 온 게임을 펼치지 않는다
let jumped = false;
addEventListener('click', e => { if (e.target.closest?.('a[href^="#"]')) jumped = true; }, true);
addEventListener('pointermove', e => { if (e.movementX || e.movementY) jumped = false; }, { capture: true, passive: true });
games.forEach(g => {
  let wait;
  g.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse' && !jumped && !g.classList.contains('on')) wait = setTimeout(open, 160, g); });
  g.addEventListener('pointerleave', () => clearTimeout(wait));
  g.addEventListener('click', () => { if (!g.classList.contains('on')) open(g); });
  // 펼친 게임의 영상을 누르면 바로 플레이한다
  $('.film', g).addEventListener('click', e => { if (small.matches || g.classList.contains('on') && Date.now() - g.since > 500) { e.stopPropagation(); $('[data-play]', g).click(); } });
  // 접힌 게임도 키보드로 펼칠 수 있게 제목을 버튼처럼 쓴다. 휴대폰에서는 모두 펼쳐 두므로 쓰지 않는다
  if (small.matches) return;
  const h = $('h3', g), b = document.createElement('button');
  b.className = 'game-open'; b.type = 'button'; b.textContent = h.textContent;
  b.setAttribute('aria-expanded', g.classList.contains('on'));
  b.addEventListener('focus', () => open(g));
  h.replaceChildren(b);
});
// 첫 화면의 작은 그림을 누르면 그 게임을 펼쳐서 보여 준다
$$('[data-pick]').forEach(a => a.addEventListener('click', e => { const i = +a.dataset.pick; if (small.matches) { e.preventDefault(); reel.scrollTo({ left: spot(i), behavior: 'instant' }); $('#games').scrollIntoView(); } else open(games[i]); }));
// 휴대폰에서는 게임 카드를 옆으로 넘긴다. 아래 점은 지금 보는 카드를 알려 준다
const reel = $('.reel'), dots = $$('.dots button'), spot = i => games[i].offsetLeft - games[0].offsetLeft;
const here = () => { const c = reel.scrollLeft + reel.clientWidth / 2, i = games.reduce((a, g, n) => Math.abs(g.offsetLeft + g.offsetWidth / 2 - c) < Math.abs(games[a].offsetLeft + games[a].offsetWidth / 2 - c) ? n : a, 0); dots.forEach((b, n) => b.setAttribute('aria-current', n === i)); };
dots.forEach((b, i) => b.addEventListener('click', () => reel.scrollTo({ left: spot(i) })));
reel.addEventListener('scroll', here, { passive: true }); here();

/* 모션 캡처: 손 사진과 관절을 견주고, 버튼을 누르면 방문자의 카메라로 인식한다 */
near($('.hand'), '700px', async () => {
  const stage = $('.hand-stage'), sign = $('.sign'), word = $('.sign b'), rows = $$('.reading dl>div'), button = $('[data-camera]');
  const cam = $('.cam'), say = $('[data-cam]'), steps = $$('.cam li'), again = $('[data-again]'), play = $('[data-in-game]'), tag = $('.wipe-tag.before', stage), sample = tag.textContent;
  let scene, visible = false, running = false, last = 0, t = 0, busy = false, turn = 0;
  const d = divider(stage, .52, '찾은 관절', () => { if (scene && !running) scene.draw(); });
  const tell = r => {
    if (word.textContent !== r.name) { word.textContent = r.name; sign.dataset.sign = r.sign || ''; }
    rows.forEach((row, i) => { const v = r.ratios?.[i]; row.classList.toggle('open', v > 1.14); row.style.setProperty('--v', v ? Math.min(1, Math.max(0, (v - .5) / 1.2)).toFixed(3) : 0); $('b', row).textContent = v ? v.toFixed(2) : '–'; });
  };
  await document.fonts?.load('40px Display', 'PERFECT').catch(() => {});
  const { hand } = await import('./hand.mjs');
  scene = await hand(stage, d, tell); stage.classList.add('live');
  const loop = now => {
    running = visible && !document.hidden && !busy && (moving || scene.live);
    if (!running) return;
    const dt = Math.min(.05, (now - last) / 1000 || 0); last = now; t += dt;
    if (!d.touched && !scene.live) d.set(.52 - Math.sin(t * .7) * .12);
    scene.step(dt); requestAnimationFrame(loop);
  };
  const wake = () => { if (!running) requestAnimationFrame(n => { last = n; if (!running) loop(n); }); };
  // 안내는 손이 비치는 화면 안에 띄운다. step: 지금 단계, 문제가 생기면 bad
  const show = (step, text, state = '', passed = step) => { cam.hidden = false; cam.dataset.state = state; steps.forEach((li, i) => { li.classList.toggle('done', i < passed); i === step ? li.setAttribute('aria-current', 'step') : li.removeAttribute('aria-current'); }); again.hidden = play.hidden = state !== 'bad'; stage.parentElement.classList.toggle('no-cam', state === 'bad'); if (state === 'bad') button.textContent = '내 손으로 해 보기'; say.textContent = text; };
  const off = () => { turn++; busy = false; if (scene.live) scene.stop(); cam.hidden = true; stage.parentElement.classList.remove('no-cam'); tag.textContent = sample; button.textContent = '내 손으로 해 보기'; wake(); };
  const on = async () => {
    const mine = ++turn; let allowed = false; busy = true; button.textContent = '카메라 끄기';
    stage.scrollIntoView({ block: small.matches ? 'start' : 'nearest' });
    show(0, '브라우저가 카메라를 써도 되는지 물으면 허용을 눌러 주세요.');
    try {
      await scene.start(step => { if (step !== 'camera') allowed = true; if (mine !== turn || step === 'camera') return; show(1, step === 'check' ? '손을 찾을 수 있는지 시험하고 있습니다.' : '손 인식기 약 14MB를 받고 있습니다. 처음 한 번만 받습니다.'); });
      if (mine !== turn || !visible) { scene.stop(); if (mine === turn) off(); return; }
      busy = false; tag.textContent = '내 카메라'; d.touched = false; d.set(small.matches ? .18 : .22);
      show(2, '손 전체가 보이게 비추고 가위, 바위, 보를 내 보세요.', 'live'); wake();
    } catch (e) {
      console.warn('손 인식을 시작하지 못했습니다.', e);
      if (mine !== turn) return;
      const why = { NotAllowedError: '카메라가 막혀 있습니다. 주소창의 카메라 설정에서 허용한 뒤 다시 해 주세요.', NotFoundError: '연결된 카메라를 찾지 못했습니다. 게임은 키보드로도 할 수 있습니다.', NotReadableError: '다른 프로그램이 카메라를 쓰고 있습니다. 끄고 다시 해 주세요.' }[e.name];
      show(why ? 0 : 1, why || '손 인식기를 받지 못했습니다. 게임은 키보드로도 할 수 있습니다.', 'bad', allowed ? 1 : 0); again.focus({ preventScroll: true });
    }
  };
  // 화면을 벗어나면 카메라를 끈다
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) wake(); else if (scene.live) off(); }).observe(stage);
  onMotion.push(wake); document.addEventListener('visibilitychange', wake);
  button.addEventListener('click', () => cam.hidden || cam.dataset.state === 'bad' ? on() : off());
  again.addEventListener('click', on); $('[data-close-cam]').addEventListener('click', () => { off(); button.focus({ preventScroll: true }); });
});

/* 고치기 전과 후: 읽고 있는 사례의 장면을 보여 준다 */
near($('.lab'), '900px', async () => {
  const stage = $('.lab-stage'), steps = $$('.lab-steps li'), picture = $('.lab-still');
  // 멈춘 채로 볼 때 차이가 잘 보이는 순간(초)
  const pose = { run: .5, fall: 3.2, wolf: 1.9 };
  let scene, on = '';
  const freeze = () => { scene.show(on); for (let i = pose[on] * 30; i > 0; i--) scene.advance(1 / 30); scene.draw(); };
  // 고블린은 쓰러지기 직전부터 보여 준다. 처음 1.4초는 두 쪽이 똑같다
  const show = () => { scene.show(on); if (on === 'fall') for (let i = 0; i < 42; i++) scene.advance(1 / 30); };
  const pick = li => {
    if (on === li.dataset.case) return;
    on = li.dataset.case;
    steps.forEach(s => s.classList.toggle('on', s === li));
    for (const side of ['before', 'after']) $(`[data-say=${side}]`, stage).textContent = li.dataset[side];
    picture.src = `img/lab-${on}.webp`;
    if (scene) moving ? show() : freeze();
  };
  const middle = () => {
    const y = small.matches ? stage.offsetHeight + (innerHeight - stage.offsetHeight) * .45 : innerHeight * .5;
    const gap = s => { const r = s.getBoundingClientRect(); return Math.abs((r.top + r.bottom) / 2 - y); };
    pick(steps.reduce((a, b) => gap(b) < gap(a) ? b : a));
  };
  addEventListener('scroll', middle, { passive: true }); middle();
  if (light) return;
  try {
    const { lab } = await import('./lab.mjs');
    scene = await lab($('canvas', stage), { small: small.matches });
  } catch (e) { console.warn('3D 비교 화면을 열지 못해 그림으로 보여 줍니다.', e); return; }
  freeze(); stage.classList.add('live');
  new ResizeObserver(() => { if (!moving) scene?.draw(); }).observe(stage);
  scene.loop(undefined, () => moving, () => { light = true; scene = null; stage.classList.remove('live'); });
});

/* 다시 고친 화면: 고른 화면의 전후를 바꾸고, 경계선이 한 번 지나가며 달라진 곳을 보여 준다 */
(() => {
  const stage = $('[data-redo]'), [before, after] = $$('img', stage), tabs = $$('[data-shot]'), d = divider(stage, .5, '고친 뒤');
  const tag = (side, text) => { $(`.wipe-tag.${side}`, stage).textContent = text; };
  const name = b => { tag('before', `고치기 전, ${b.dataset.from}`); tag('after', `고친 뒤, ${b.dataset.to}`); };
  let run = 0;
  // 휴대폰에서는 그림의 양옆이 잘리므로, 그림에서 같은 곳을 가리키게 자리를 옮긴다
  const seat = home => Math.min(.88, Math.max(.12, .5 + (home - .5) * Math.max(1, 16 / 9 / (after.clientWidth / after.clientHeight))));
  const sweep = home => {
    home = seat(home);
    const mine = ++run, from = performance.now(); d.home = home; d.touched = false;
    if (!moving) return d.set(home);
    d.set(.96);
    requestAnimationFrame(function step(now) {
      if (mine !== run || d.touched) return;
      // 고친 뒤를 다 보여 준 다음, 두 화면을 견주기 좋은 자리로 돌아온다
      const t = now - from - 300, ease = k => 1 - (1 - Math.min(1, Math.max(0, k))) ** 3;
      d.set(t < 1700 ? .96 - .84 * ease(t / 1200) : .12 + (home - .12) * ease((t - 1700) / 900));
      if (t < 2600) requestAnimationFrame(step);
    });
  };
  tabs.forEach(b => b.addEventListener('click', async () => {
    tabs.forEach(o => o.setAttribute('aria-pressed', o === b));
    $$('[data-chain]').forEach(c => { c.hidden = c.dataset.chain !== b.dataset.shot; });
    const mine = ++run, next = ['before', 'after'].map(when => Object.assign(new Image(), { src: `img/${b.dataset.shot}-${when}.webp` }));
    await Promise.all(next.map(i => i.decode().catch(() => {})));
    if (mine !== run) return;
    [before.src, after.src] = next.map(i => i.src); before.alt = b.dataset.a; after.alt = b.dataset.b;
    name(b); sweep(+b.dataset.home);
  }));
  name(tabs[0]);
  new IntersectionObserver(([e], io) => { if (e.isIntersecting) { io.disconnect(); if (!d.touched && after.complete) sweep(+tabs[0].dataset.home); } }, { threshold: .55 }).observe(stage);
})();

/* 사계절 음악: 누르면 풍경과 함께 그 계절의 곡이 나온다. 듣기 전에는 풍경만 천천히 바뀐다 */
near($('.seasons'), '500px', () => {
  const root = $('.seasons'), tabs = $$('[data-tune]'), says = $$('.prompts p'), box = $('.bars'), sound = new Audio();
  const bars = [...tabs[0].dataset.bars].map((_, i) => { const b = document.createElement('i'); b.style.setProperty('--i', i); return b; });
  let now = 0, scenery = 0, picked = false, visible = false;
  box.append(...bars);
  const show = i => {
    now = scenery = i; root.dataset.season = i;
    says.forEach((p, n) => p.classList.toggle('on', n === i));
    bars.forEach((b, n) => { b.style.setProperty('--h', (+tabs[i].dataset.bars[n] + 1) / 10); b.classList.remove('past'); });
  };
  const mark = on => tabs.forEach((b, n) => b.setAttribute('aria-pressed', on && n === now));
  const tick = () => {
    const k = sound.currentTime / (sound.duration || 14) * bars.length;
    bars.forEach((b, n) => b.classList.toggle('past', n < k));
    if (!sound.paused) requestAnimationFrame(tick);
  };
  const stop = () => { sound.pause(); mark(false); };
  tabs.forEach((b, i) => b.addEventListener('click', () => {
    const same = i === now && !sound.paused;
    picked = true; stop(); if (same) return;
    show(i); sound.src = `audio/${b.dataset.tune}.mp3`; mark(true);
    sound.play().then(tick, () => mark(false));
  }));
  sound.addEventListener('ended', () => { mark(false); bars.forEach(b => b.classList.remove('past')); });
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (!visible) stop(); }).observe(root);
  setInterval(() => { if (visible && moving && !picked && !document.hidden) root.dataset.season = scenery = (scenery + 1) % 4; }, 4500);
  show(0);
});

/* 전투 검사: 영상의 장면에 맞춰 잰 값을 보여 준다 */
near($('.probe'), '600px', async () => {
  const film = $('.probe-film video'), log = await fetch('probe.json').then(r => r.json()).catch(() => null);
  if (!log) return;
  const out = $$('[data-m]').map(o => [o, $('i', o.closest('div'))]), full = [100, .25, 1.5];
  const tick = () => {
    const f = log[Math.min(log.length - 1, Math.floor(film.currentTime * 24))];
    out.forEach(([o, bar], i) => { o.value = i ? f[i].toFixed(2) : Math.round(f[i]); bar.style.setProperty('--v', Math.min(1, f[i] / full[i]).toFixed(3)); });
    if (!film.paused) requestAnimationFrame(tick);
  };
  film.addEventListener('play', tick);
  if (!film.paused) tick();
});

/* 배포 길: 지도가 보이면 성에서 길이 이어진다 */
if (!still.matches && !small.matches) {
  const map = $('.map');
  if (map.getBoundingClientRect().top > innerHeight) {
    map.classList.add('wait');
    new IntersectionObserver(([e], io) => { if (e.isIntersecting) { io.disconnect(); map.classList.remove('wait'); } }, { threshold: .55 }).observe(map);
  }
}

/* 큰 화면에서는 페이지 안에서 게임을 열고, 휴대폰과 새 탭 클릭은 게임 주소로 바로 이동한다 */
(() => {
  let from;
  const dialog = $('.player'), stage = $('.player-stage'), full = $('[data-full]');
  const inPage = matchMedia('(min-width: 900px) and (hover: hover) and (pointer: fine)');
  document.addEventListener('click', event => {
    const link = event.target.closest('a[data-play]');
    if (!link || !(inPage.matches || 'film' in link.dataset) || event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault(); from = link;
    const name = link.dataset.name || $('h3', link.closest('.game')).textContent, film = 'film' in link.dataset, yt = link.dataset.yt, frame = document.createElement(film && !yt ? 'video' : 'iframe');
    if (yt) Object.assign(frame, { allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen', referrerPolicy: 'strict-origin-when-cross-origin' });
    else if (film) Object.assign(frame, { controls: true, autoplay: true, playsInline: true, poster: `img/${link.pathname.split('/').pop().replace('.mp4', '.webp')}` }); else frame.allow = 'autoplay; fullscreen; camera; gamepad';
    frame.title = name; frame.src = yt ? `https://www.youtube-nocookie.com/embed/${yt}?autoplay=1&rel=0&playsinline=1&hl=ko` : link.href;
    full.hidden = film || !document.fullscreenEnabled;
    // 바로 키보드로 조작할 수 있게 한다
    frame.addEventListener('load', () => frame.contentWindow?.focus());
    $('#player-title').textContent = film ? `${name} ${yt || link.closest('.seen') ? '영상' : '예고편'}` : name; $('.player-bar span').hidden = film && !yt;
    $('[data-open]').href = link.href;
    stage.replaceChildren(frame);
    document.documentElement.style.overflow = 'hidden';
    document.body.classList.add('in-game');
    dialog.showModal(); if (film && !yt) frame.focus(); $$('[data-tune][aria-pressed=true]').forEach(b => b.click());
  });
  full.addEventListener('click', () => { const f = $('iframe', stage); f?.requestFullscreen().then(() => f.contentWindow?.focus()).catch(() => {}); });
  $('[data-open]').addEventListener('click', () => dialog.close());
  $('[data-close]').addEventListener('click', () => dialog.close());
  // 프레임을 지워야 게임 소리와 카메라가 함께 꺼진다
  dialog.addEventListener('close', () => { stage.replaceChildren(); document.documentElement.style.overflow = ''; document.body.classList.remove('in-game'); from?.focus({ preventScroll: true }); });
})();
