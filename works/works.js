const $ = (s, o = document) => o.querySelector(s), $$ = (s, o = document) => [...o.querySelectorAll(s)];
const still = matchMedia('(prefers-reduced-motion: reduce)');
const small = matchMedia('(max-width: 899px)');
const saver = navigator.connection?.saveData;
const near = (el, margin, run) => new IntersectionObserver(([e], io) => { if (e.isIntersecting) { io.disconnect(); run(); } }, { rootMargin: margin }).observe(el);
const webgl = (() => { try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; } })();

/* 첫 화면: 경계선을 끌면 메시와 게임 화면이 바뀐다. 준비되기 전에는 같은 장면의 그림을 보여 준다. */
(async () => {
  const hero = $('.hero'), wipe = $('.wipe'), range = $('input', wipe), KNOB = 64;
  const home = small.matches ? .5 : .54;
  let scene, split = home, goal = home, touched = false, t = 0;
  const place = () => { wipe.style.setProperty('--s', `${split * 100}%`); if (scene) scene.state.split = split; };
  const setRange = () => { const w = hero.clientWidth; range.value = (split * w - KNOB / 2) / (w - KNOB) * 100; };
  const fromRange = () => { const w = hero.clientWidth; return (KNOB / 2 + range.value / 100 * (w - KNOB)) / w; };
  // 좁은 화면에서는 경계선이 글을 가로지르지 않게 글 아래에서 시작한다
  const fit = () => { const c = $('.hero-copy'); wipe.style.setProperty('--top', small.matches ? `${c.offsetTop + c.offsetHeight + 14}px` : '0px'); setRange(); };
  place(); fit(); addEventListener('resize', fit); document.fonts?.ready.then(fit);
  if (!webgl || saver) { wipe.hidden = true; return; }
  range.addEventListener('input', () => { touched = true; goal = split = fromRange(); place(); if (still.matches) scene?.draw(); });
  // 마우스는 가리키는 곳으로, 휴대폰은 장면을 옆으로 밀면 경계선이 따라온다
  const canvas = $('.hero-canvas');
  canvas.addEventListener('pointermove', e => {
    if (!scene || (still.matches && !e.buttons)) return;
    touched = true; goal = Math.min(.97, Math.max(.03, e.clientX / hero.clientWidth));
    if (still.matches) { split = goal; place(); setRange(); scene.draw(); }
  });
  hero.addEventListener('pointerleave', () => { goal = home; });
  if (document.readyState !== 'complete') await new Promise(r => addEventListener('load', r, { once: true }));
  try {
    const { hero: build } = await import('./hero.mjs');
    scene = await build(canvas, { small: small.matches });
  } catch (e) { console.warn('3D 장면을 열지 못해 그림으로 보여 줍니다.', e); return; }
  scene.state.split = split; scene.advance(.01); scene.draw(); hero.classList.add('live');
  if (still.matches) { new ResizeObserver(() => scene.draw()).observe(canvas); return; }
  scene.loop(dt => {
    t += dt;
    if (!touched) goal = home + Math.sin(t * .5) * .1;
    if (Math.abs(goal - split) > .0005) {
      split += (goal - split) * (1 - Math.exp(-dt * 7)); place();
      if (document.activeElement !== range) setRange();
    }
  });
})();

/* 화면에 보일 때만 영상을 재생한다 */
const seen = new Set();
const playing = v => {
  const game = v.closest('.game');
  if (seen.has(v) && !still.matches && !saver && (!game || small.matches || game.classList.contains('on'))) v.play().catch(() => {});
  else v.pause();
};
const watch = new IntersectionObserver(list => list.forEach(e => { seen[e.isIntersecting ? 'add' : 'delete'](e.target); playing(e.target); }), { threshold: .25 });
$$('video').forEach(v => watch.observe(v));

/* 게임 고르기: 가리키거나 누른 게임이 펼쳐진다 */
const games = $$('.game');
const open = g => {
  if (g.classList.contains('on')) return;
  games.forEach(o => { o.classList.toggle('on', o === g); playing($('video', o)); });
};
games.forEach(g => {
  let wait;
  g.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') wait = setTimeout(open, 90, g); });
  g.addEventListener('pointerleave', () => clearTimeout(wait));
  g.addEventListener('click', () => open(g));
  // 접힌 게임도 키보드로 펼칠 수 있게 제목을 버튼처럼 쓴다
  const h = $('h3', g), b = document.createElement('button');
  b.className = 'game-open'; b.type = 'button'; b.textContent = h.textContent;
  b.addEventListener('focus', () => open(g));
  h.replaceChildren(b);
});

/* 고치기 전과 후: 읽고 있는 사례의 장면을 보여 준다 */
near($('.lab'), '900px', async () => {
  const stage = $('.lab-stage'), steps = $$('.lab-steps li'), pause = $('.lab-pause');
  let scene, on = 'run', stopped = still.matches;
  const pick = li => {
    steps.forEach(s => s.classList.toggle('on', s === li));
    if (on === li.dataset.case) return;
    on = li.dataset.case;
    if (!scene) return;
    scene.show(on);
    if (stopped) { scene.advance(1); scene.draw(); }
  };
  const middle = () => {
    const y = small.matches ? stage.offsetHeight + (innerHeight - stage.offsetHeight) * .45 : innerHeight * .5;
    const gap = s => { const r = s.getBoundingClientRect(); return Math.abs((r.top + r.bottom) / 2 - y); };
    pick(steps.reduce((a, b) => gap(b) < gap(a) ? b : a));
  };
  addEventListener('scroll', middle, { passive: true }); middle();
  const label = () => { pause.textContent = stopped ? '움직이기' : '멈추기'; };
  label(); pause.addEventListener('click', () => { stopped = !stopped; label(); });
  if (!webgl || saver) return;
  try {
    const { lab } = await import('./lab.mjs');
    scene = await lab($('canvas', stage), { small: small.matches });
  } catch (e) { console.warn('3D 비교 화면을 열지 못해 그림으로 보여 줍니다.', e); return; }
  scene.show(on); scene.advance(.5); scene.draw(); stage.classList.add('live');
  scene.loop(undefined, () => !stopped);
});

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
  const dialog = $('.player'), stage = $('.player-stage'), full = $('[data-full]');
  const inPage = matchMedia('(min-width: 900px) and (hover: hover) and (pointer: fine)');
  document.addEventListener('click', event => {
    const link = event.target.closest('a[data-play]');
    if (!link || !inPage.matches || event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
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
  dialog.addEventListener('close', () => { stage.replaceChildren(); document.documentElement.style.overflow = ''; document.body.classList.remove('in-game'); });
})();
