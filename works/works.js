const $ = (s, o = document) => o.querySelector(s), $$ = (s, o = document) => [...o.querySelectorAll(s)];
const still = matchMedia('(prefers-reduced-motion: reduce)');
const small = matchMedia('(max-width: 899px)');
const saver = navigator.connection?.saveData;
const near = (el, margin, run) => new IntersectionObserver(([e], io) => { if (e.isIntersecting) { io.disconnect(); run(); } }, { rootMargin: margin }).observe(el);
const webgl = (() => { try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; } })();
// 느린 통신이나 데이터 절약에서는 3D 대신 같은 장면의 그림을 보여 준다
const light = !webgl || saver || (small.matches && /2g|3g/.test(navigator.connection?.effectiveType || ''));

/* 움직임은 한곳에서 켜고 끈다. 움직임 줄이기를 켠 사람에게는 멈춘 채로 시작한다 */
let moving = !still.matches && !saver;
const onMotion = [], buttons = $$('.motion');
const label = () => buttons.forEach(b => { b.textContent = moving ? '멈추기' : '움직이기'; });
buttons.forEach(b => b.addEventListener('click', () => { moving = !moving; label(); onMotion.forEach(f => f()); }));
label();

/* 두 장면의 경계선: 손잡이를 끌거나, 가리키거나, 방향키로 옮긴다 */
function divider(host, home, after, changed = () => {}) {
  const range = $('.wipe input', host), KNOB = 64;
  const d = { split: home, goal: home, home, touched: false, range };
  const width = () => host.clientWidth;
  d.place = () => { host.style.setProperty('--s', `${d.split * 100}%`); changed(); };
  d.sync = () => { range.value = (d.split * width() - KNOB / 2) / (width() - KNOB) * 100; range.setAttribute('aria-valuetext', `${after} ${Math.round((1 - d.split) * 100)}%`); };
  d.set = v => { d.goal = d.split = v; d.place(); d.sync(); };
  let held = false;
  range.addEventListener('input', () => { d.touched = held = true; d.goal = d.split = (KNOB / 2 + range.value / 100 * (width() - KNOB)) / width(); d.place(); });
  range.addEventListener('keydown', e => {
    const way = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
    if (!way) return;
    e.preventDefault(); d.touched = held = true; d.set(Math.min(.97, Math.max(.03, d.split + way * .03)));
  });
  // 마우스는 가리키는 곳으로, 휴대폰은 장면을 옆으로 밀면 경계선이 따라온다
  host.addEventListener('pointermove', e => {
    if (e.target === range || e.target.closest('a,button') || (e.pointerType === 'mouse' ? !e.movementX && !e.movementY : !e.buttons)) return;
    d.touched = true; held = false;
    d.goal = Math.min(.97, Math.max(.03, (e.clientX - host.getBoundingClientRect().left) / width()));
    d.follow();
  });
  // 손잡이로 맞춰 둔 자리와 손가락으로 민 자리는 그대로 둔다
  host.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' && !held) { d.goal = d.home; d.follow(); } });
  d.follow = () => d.set(d.goal);
  new ResizeObserver(d.sync).observe(host);
  d.place(); d.sync();
  return d;
}
$$('.cmp').forEach(c => divider(c, +c.dataset.start, '고친 뒤'));

/* 첫 화면 */
(async () => {
  const hero = $('.hero'), wipe = $('.wipe', hero), copy = $('.hero-copy'), nav = $('.top nav'), canvas = $('.hero-canvas');
  let scene, d, t = 0;
  if (light) { wipe.hidden = true; $('.motion', hero).hidden = true; return; }
  // 경계선이 제목과 메뉴를 가로지르지 않게, 지나는 자리에 따라 시작 높이를 바꾼다
  let edge = 0, low = 0;
  const line = () => { if (d) wipe.style.setProperty('--top', `${d.split * hero.clientWidth < edge ? low : 78}px`); };
  d = divider(hero, small.matches ? .5 : .59, '게임 화면', () => {
    if (scene) scene.state.split = d.split;
    line(); if (d) hero.classList.toggle('far', (1 - d.split) * hero.clientWidth < 240);
  });
  const fit = () => {
    const r = document.createRange(); r.selectNodeContents(copy);
    edge = small.matches ? Infinity : r.getBoundingClientRect().right + 16; low = copy.offsetTop + copy.offsetHeight + 14; line();
  };
  fit(); addEventListener('resize', fit); document.fonts?.ready.then(fit);
  if (document.readyState !== 'complete') await new Promise(r => addEventListener('load', r, { once: true }));
  try {
    const { hero: build } = await import('./hero.mjs');
    scene = await build(canvas, { small: small.matches });
  } catch (e) { console.warn('3D 장면을 열지 못해 그림으로 보여 줍니다.', e); wipe.hidden = true; $('.motion', hero).hidden = true; return; }
  scene.state.split = d.split; scene.advance(.01); scene.draw(); hero.classList.add('live');
  new ResizeObserver(() => { if (!moving) scene.draw(); }).observe(canvas);
  // 움직일 때는 부드럽게 따라가고, 멈춰 있을 때는 바로 옮긴다
  d.follow = () => { if (!moving) d.set(d.goal); };
  const place = d.place; d.place = () => { place(); if (!moving) scene.draw(); };
  scene.loop(dt => {
    t += dt;
    // 처음에는 경계선이 한 번 지나가며 기사를 메시에서 완성된 모습으로 바꾼다
    if (!d.touched) d.goal = t < 1.1 ? .93 : t < 3 ? .3 : d.home + Math.sin((t - 3) * .5) * .07;
    if (Math.abs(d.goal - d.split) > .0005) {
      d.split += (d.goal - d.split) * (1 - Math.exp(-dt * (d.touched ? 7 : 2.4))); d.place();
      if (document.activeElement !== d.range) d.sync();
    }
  }, () => moving);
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

/* 게임 고르기: 가리키거나 누른 게임이 펼쳐진다 */
const games = $$('.game');
const open = g => {
  games.forEach(o => { o.classList.toggle('on', o === g); $('.game-open', o)?.setAttribute('aria-expanded', o === g); playing($('video', o)); });
};
games.forEach(g => {
  let wait;
  g.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse' && !g.classList.contains('on')) wait = setTimeout(open, 90, g); });
  g.addEventListener('pointerleave', () => clearTimeout(wait));
  g.addEventListener('click', () => { if (!g.classList.contains('on')) open(g); });
  // 접힌 게임도 키보드로 펼칠 수 있게 제목을 버튼처럼 쓴다. 휴대폰에서는 모두 펼쳐 두므로 쓰지 않는다
  if (small.matches) return;
  const h = $('h3', g), b = document.createElement('button');
  b.className = 'game-open'; b.type = 'button'; b.textContent = h.textContent;
  b.setAttribute('aria-expanded', g.classList.contains('on'));
  b.addEventListener('focus', () => open(g));
  h.replaceChildren(b);
});

/* 고치기 전과 후: 읽고 있는 사례의 장면을 보여 준다 */
near($('.lab'), '900px', async () => {
  const stage = $('.lab-stage'), steps = $$('.lab-steps li'), picture = $('.lab-still');
  // 멈춘 채로 볼 때 차이가 잘 보이는 순간(초)
  const pose = { run: .5, fall: 3.2, wolf: 1.6 };
  let scene, on = '';
  const freeze = () => { scene.show(on); for (let i = pose[on] * 30; i > 0; i--) scene.advance(1 / 30); scene.draw(); };
  const pick = li => {
    if (on === li.dataset.case) return;
    on = li.dataset.case;
    steps.forEach(s => s.classList.toggle('on', s === li));
    for (const side of ['before', 'after']) $(`[data-say=${side}]`, stage).textContent = li.dataset[side];
    picture.src = `img/lab-${on}.webp`;
    if (scene) moving ? scene.show(on) : freeze();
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
  new ResizeObserver(() => { if (!moving) scene.draw(); }).observe(stage);
  scene.loop(undefined, () => moving);
});

/* 지형 비교: 지역을 고르면 두 그림을 바꾼다 */
(() => {
  const [before, after] = $$('[data-places] img'), tabs = $$('[data-place]');
  tabs.forEach(b => b.addEventListener('click', () => {
    tabs.forEach(o => o.setAttribute('aria-pressed', o === b));
    for (const [img, when, say] of [[before, 'before', '처음 만든'], [after, 'after', '지금의']]) { img.src = `img/${b.dataset.place}-${when}.webp`; img.alt = `${say} ${b.textContent} 지형`; }
  }));
})();

/* 전투 검사: 영상의 장면에 맞춰 잰 값을 보여 준다 */
near($('.probe'), '600px', async () => {
  const film = $('.probe-film video'), log = await fetch('probe.json').then(r => r.json()).catch(() => null);
  if (!log) return;
  const out = $$('[data-m]').map(o => [o, $('i', o.closest('div'))]), limit = [75, .17, 1.5];
  const tick = () => {
    const f = log[Math.min(log.length - 1, Math.floor(film.currentTime * 24))];
    out.forEach(([o, bar], i) => { o.value = i ? f[i].toFixed(2) : Math.round(f[i]); bar.style.setProperty('--v', Math.min(1, f[i] / limit[i]).toFixed(3)); });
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
    new IntersectionObserver(([e], io) => { if (e.isIntersecting) { io.disconnect(); map.classList.remove('wait'); } }, { threshold: .35 }).observe(map);
  }
}

/* 큰 화면에서는 페이지 안에서 게임을 열고, 휴대폰과 새 탭 클릭은 게임 주소로 바로 이동한다 */
(() => {
  let from;
  const dialog = $('.player'), stage = $('.player-stage'), full = $('[data-full]');
  const inPage = matchMedia('(min-width: 900px) and (hover: hover) and (pointer: fine)');
  document.addEventListener('click', event => {
    const link = event.target.closest('a[data-play]');
    if (!link || !inPage.matches || event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault(); from = link;
    const name = $('h3', link.closest('.game')).textContent, frame = document.createElement('iframe');
    frame.title = name;
    frame.allow = 'autoplay; fullscreen; camera; gamepad';
    frame.src = link.href;
    // 바로 키보드로 조작할 수 있게 한다
    frame.addEventListener('load', () => frame.contentWindow?.focus());
    $('#player-title').textContent = name;
    $('[data-open]').href = link.href;
    stage.replaceChildren(frame);
    document.documentElement.style.overflow = 'hidden';
    document.body.classList.add('in-game');
    dialog.showModal();
  });
  full.hidden = !document.fullscreenEnabled;
  full.addEventListener('click', () => { const f = $('iframe', stage); f?.requestFullscreen().then(() => f.contentWindow?.focus()).catch(() => {}); });
  $('[data-open]').addEventListener('click', () => dialog.close());
  $('[data-close]').addEventListener('click', () => dialog.close());
  // 프레임을 지워야 게임 소리와 카메라가 함께 꺼진다
  dialog.addEventListener('close', () => { stage.replaceChildren(); document.documentElement.style.overflow = ''; document.body.classList.remove('in-game'); from?.focus({ preventScroll: true }); });
})();
