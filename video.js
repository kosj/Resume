(() => {
  const players = [...document.querySelectorAll('video[id]')];
  const pauseOthers = current => {
    players.forEach(other => {
      if (other === current) return;
      other.dispatchEvent(new Event('stop-preview'));
      if (!other.paused) other.pause();
    });
  };
  document.querySelectorAll('video[id]').forEach(player => {
  const section = player.closest('[data-video-section]') || player.closest('section');
  const status = section.querySelector('.video-status');
  let pendingTime = null;
  let hoverPreview = false;
  let mutedBeforePreview = false;
  let previewAttempt = 0;
  let inView = false;
  let taken = false;

  const stopPreview = () => {
    if (!hoverPreview) return;
    hoverPreview = false;
    previewAttempt++;
    player.pause();
    player.muted = mutedBeforePreview;
  };
  const takePlaybackControl = () => {
    taken = true;
    if (!hoverPreview) return;
    hoverPreview = false;
    previewAttempt++;
    player.muted = mutedBeforePreview;
  };

  const startPreview = () => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || !player.paused || pendingTime !== null) return;
    mutedBeforePreview = player.muted;
    hoverPreview = true;
    player.muted = true;
    const attempt = ++previewAttempt;
    player.play().catch(() => {
      if (attempt === previewAttempt) stopPreview();
    });
  };
  player.addEventListener('pointerenter', event => {
    if (event.pointerType === 'mouse' && matchMedia('(hover: hover) and (pointer: fine)').matches &&
        !(taken && 'autoplay' in player.dataset)) startPreview();
  });
  // data-autoplay 영상은 화면에 보이면 소리 없이 재생하고, 벗어나면 멈춘다.
  // 방문자가 직접 조작했거나 다른 영상을 보고 있으면 끼어들지 않는다.
  const autoplay = () => {
    if (inView && !taken && !document.hidden && !navigator.connection?.saveData && players.every(other => other.paused)) startPreview();
  };
  if ('autoplay' in player.dataset) {
    new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      if (inView) autoplay(); else stopPreview();
    }, { threshold: .5 }).observe(player);
  }
  player.addEventListener('stop-preview', stopPreview);
  player.addEventListener('ended', stopPreview);
  player.addEventListener('pointerdown', takePlaybackControl);
  player.addEventListener('keydown', takePlaybackControl);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopPreview(); else autoplay();
  });

  const playChapter = () => {
    if (pendingTime === null || player.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return;
    // Metadata can arrive before the media has a usable seek range, especially
    // on static servers without byte-range support. Keep the requested chapter
    // until it is actually seekable rather than silently starting at zero.
    const seekable = Array.from({ length: player.seekable.length }, (_, i) =>
      pendingTime >= player.seekable.start(i) && pendingTime <= player.seekable.end(i));
    if (!seekable.some(Boolean)) {
      if (player.readyState >= HTMLMediaElement.HAVE_ENOUGH_DATA && player.networkState === HTMLMediaElement.NETWORK_IDLE) {
        pendingTime = null;
        status.textContent = '이 서버에서는 구간 이동을 지원하지 않습니다. 재생 버튼으로 처음부터 볼 수 있습니다.';
      }
      return;
    }
    player.currentTime = pendingTime;
    pendingTime = null;
    player.play().catch(error => {
      if (error.name !== 'AbortError' && player.paused) {
        status.textContent = '재생 버튼을 누르면 선택한 구간부터 볼 수 있습니다.';
      }
    });
  };

  player.addEventListener('loadedmetadata', playChapter);
  player.addEventListener('loadeddata', playChapter);
  player.addEventListener('canplay', playChapter);
  player.addEventListener('progress', playChapter);
  player.addEventListener('play', () => pauseOthers(player));
  player.addEventListener('playing', () => { status.textContent = ''; });
  player.addEventListener('error', () => {
    status.textContent = '영상을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.';
  });

  document.querySelectorAll('[data-video-time]').forEach(link => {
    if ((link.dataset.videoFor || 'career-player') !== player.id) return;
    link.addEventListener('click', event => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      takePlaybackControl();
      for (let parent = player.parentElement; parent; parent = parent.parentElement) {
        if (parent.tagName === 'DETAILS') parent.open = true;
      }
      pendingTime = Number(link.dataset.videoTime);
      if (player.readyState >= 1) playChapter();
      else {
        player.preload = 'auto';
        player.load();
      }
      section.scrollIntoView({
        behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
        block: 'center'
      });
      player.focus({ preventScroll: true });
    });
  });
  });
})();

// 게임 카드의 짧은 영상: 화면에 보이는 동안만 재생한다
(() => {
  const reels = [...document.querySelectorAll('video.reel')], toggle = document.querySelector('.reel-toggle');
  if (!reels.length || !toggle) return;
  const seen = new Set();
  // 움직임 줄이기나 데이터 절약을 켠 방문자에게는 누르기 전까지 그림만 보여 준다
  let on = !matchMedia('(prefers-reduced-motion: reduce)').matches && !navigator.connection?.saveData;
  const sync = () => {
    toggle.textContent = on ? '영상 멈추기' : '영상 재생하기';
    reels.forEach(reel => { if (on && seen.has(reel) && !document.hidden) reel.play().catch(() => {}); else reel.pause(); });
  };
  const watch = new IntersectionObserver(entries => {
    entries.forEach(entry => seen[entry.isIntersecting ? 'add' : 'delete'](entry.target)); sync();
  }, { threshold: .35 });
  reels.forEach(reel => watch.observe(reel));
  toggle.hidden = false;
  toggle.addEventListener('click', () => { on = !on; sync(); });
  document.addEventListener('visibilitychange', sync);
  sync();
})();
