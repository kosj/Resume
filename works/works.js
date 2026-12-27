// 큰 화면에서는 페이지 안에서 게임을 열고, 휴대폰·태블릿과 새 탭 클릭은 게임 주소로 바로 이동한다.
(() => {
  const dialog = document.querySelector('.player');
  const stage = dialog.querySelector('.player-stage');
  const full = dialog.querySelector('[data-full]');
  const inPage = matchMedia('(min-width: 900px) and (hover: hover) and (pointer: fine)');

  document.addEventListener('click', event => {
    const link = event.target.closest('a[data-play]');
    if (!link || !inPage.matches || event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    const name = link.closest('.game').querySelector('h2').textContent;
    const frame = document.createElement('iframe');
    frame.title = name;
    frame.allow = 'autoplay; fullscreen; camera; gamepad';
    frame.src = link.href;
    // 바로 키보드로 조작할 수 있게 한다.
    frame.addEventListener('load', () => frame.contentWindow?.focus());
    dialog.querySelector('#player-title').textContent = name;
    dialog.querySelector('[data-open]').href = link.href;
    stage.replaceChildren(frame);
    document.documentElement.style.overflow = 'hidden';
    dialog.showModal();
  });

  full.hidden = !document.fullscreenEnabled;
  full.addEventListener('click', () => {
    const frame = stage.querySelector('iframe');
    frame?.requestFullscreen().then(() => frame.contentWindow?.focus()).catch(() => {});
  });
  dialog.querySelector('[data-open]').addEventListener('click', () => dialog.close());
  dialog.querySelector('[data-close]').addEventListener('click', () => dialog.close());
  // 프레임을 지워야 게임 소리와 카메라가 함께 꺼진다.
  dialog.addEventListener('close', () => {
    stage.replaceChildren();
    document.documentElement.style.overflow = '';
  });
})();
