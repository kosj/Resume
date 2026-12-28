// 가위바위비트!의 손 인식. 평소에는 게임의 인식기가 손 사진에서 찾은 관절에 노트를 맞춰 보여 주고,
// 버튼을 누르면 게임에 들어간 코드를 그대로 불러와 방문자의 카메라로 인식한다.
const GAME = 'https://kosj.github.io/gawibawi-beat/';
export const LINKS = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12], [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17]];
const COLOR = { r: '#ff5c7a', s: '#ffd23f', p: '#35e0ff' }, NAME = { r: '바위', s: '가위', p: '보' }, ORDER = ['r', 's', 'p'];
// 손목이 원점이고 손바닥 길이가 1인 좌표. box: 사진의 자리, r: 손가락이 펴진 비율(검지부터), p: 관절 21개
export const POSE = {r:{box:[-0.557,-1.412,1.442,2.519],r:[0.76,0.69,0.63,0.7],p:[0.0,0.0,0.474,-0.298,0.738,-0.646,0.733,-1.007,0.355,-1.058,0.458,-1.028,0.501,-1.384,0.499,-1.058,0.464,-0.897,0.169,-0.986,0.238,-1.29,0.258,-0.858,0.261,-0.789,-0.09,-0.913,-0.005,-1.193,0.041,-0.784,0.015,-0.683,-0.338,-0.833,-0.252,-1.073,-0.168,-0.803,-0.188,-0.68]},s:{box:[-0.652,-1.994,1.229,2.558],r:[1.36,1.4,0.74,0.73],p:[0.0,0.0,0.234,-0.27,0.288,-0.619,0.014,-0.829,-0.291,-0.853,0.125,-1.028,0.154,-1.388,0.156,-1.611,0.158,-1.819,-0.126,-0.992,-0.21,-1.424,-0.267,-1.684,-0.322,-1.92,-0.322,-0.863,-0.413,-1.103,-0.277,-0.823,-0.163,-0.624,-0.485,-0.677,-0.56,-0.869,-0.432,-0.694,-0.314,-0.541]},p:{box:[-0.528,-2.27,1.86,2.452],r:[1.36,1.58,1.54,1.39],p:[0.0,0.0,0.468,-0.107,0.801,-0.427,1.017,-0.76,1.266,-0.952,0.544,-0.916,0.693,-1.416,0.762,-1.728,0.795,-1.977,0.267,-0.964,0.308,-1.559,0.321,-1.925,0.321,-2.197,-0.004,-0.939,-0.022,-1.459,-0.057,-1.8,-0.095,-2.034,-0.242,-0.86,-0.324,-1.246,-0.382,-1.496,-0.429,-1.695]}};
// 손바닥 가운데(손목과 중지 뿌리의 중간)가 세 자세에서 같은 자리에 오게 손목을 둔다
const PALM = .58, SEAT = Object.fromEntries(ORDER.map(k => [k, [-POSE[k].p[18] / 2, PALM + POSE[k].p[19] / 2]]));
// 한 박자, 자세가 바뀌는 시간, 노트가 손에 닿는 순간, 노트가 내려오는 시간(초)
const BEAT = 1.5, MORPH = .18, HIT = .34, FALL = 1.35;

export async function hand(stage, d, tell) {
  const canvas = stage.querySelector('canvas'), video = stage.querySelector('video'), g = canvas.getContext('2d');
  const load = async src => { const i = new Image(); i.src = src; await i.decode(); return i; };
  const [signs, ...shots] = await Promise.all([load('img/hand-signs.webp'), ...ORDER.map(k => load(`img/hand-${k}.webp`))]), photo = Object.fromEntries(ORDER.map((k, i) => [k, shots[i]]));
  const soft = {};
  let W = 0, H = 0, dpr = 1, t = BEAT * 1.55, tracker = null, ratios = null, burst = null, was = '';
  const size = () => { dpr = Math.min(2, devicePixelRatio || 1); W = stage.clientWidth; H = stage.clientHeight; canvas.width = W * dpr; canvas.height = H * dpr; };
  const circle = (x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, 7); };

  // wave: 손목에서 손끝으로 관절이 하나씩 켜지는 시간(초)
  const bones = (P, color, u, wave = 9) => {
    g.lineCap = g.lineJoin = 'round'; g.strokeStyle = color; g.beginPath();
    for (const [a, b] of LINKS) { g.moveTo(P[a][0], P[a][1]); g.lineTo(P[b][0], P[b][1]); }
    g.globalAlpha = .28; g.lineWidth = u * .1; g.stroke(); g.globalAlpha = 1; g.lineWidth = u * .03; g.stroke();
    P.forEach(([x, y], i) => {
      const k = Math.min(1, Math.max(0, (wave - (i ? (i - 1) % 4 + 1 : 0) * .05) / .24)), pop = Math.sin(k * Math.PI);
      if (pop > .01) { g.globalAlpha = .55 * pop; g.fillStyle = color; circle(x, y, u * (.03 + .1 * pop)); g.fill(); g.globalAlpha = 1; }
      g.fillStyle = '#fff'; circle(x, y, u * (.028 + .022 * pop)); g.fill();
    });
  };
  const half = (x, w, paint) => { if (w <= 0) return; g.save(); g.beginPath(); g.rect(x, 0, w, H); g.clip(); paint(); g.restore(); };
  const wall = () => { const l = g.createLinearGradient(0, 0, W, H); l.addColorStop(0, '#cdbdc9'); l.addColorStop(1, '#86759c'); g.fillStyle = l; g.fillRect(0, 0, W, H); };
  const night = () => {
    const l = g.createLinearGradient(0, 0, 0, H); l.addColorStop(0, '#1b0d45'); l.addColorStop(1, '#3a1a72'); g.fillStyle = l; g.fillRect(0, 0, W, H);
    // 큰 화면에서는 오른쪽 끝이 글 배경으로 이어진다
    if (innerWidth >= 900) { const f = g.createLinearGradient(W * .74, 0, W, 0); f.addColorStop(0, 'rgba(29,13,68,0)'); f.addColorStop(1, '#1d0d44'); g.fillStyle = f; g.fillRect(W * .74, 0, W * .26 + 1, H); }
  };
  // 게임의 노트: 색 테두리 안에 낼 손 모양이 들어 있다
  const note = (k, x, y, r) => {
    g.fillStyle = '#120730'; circle(x, y, r); g.fill(); g.strokeStyle = COLOR[k]; g.globalAlpha = .3; g.lineWidth = r * .42; g.stroke(); g.globalAlpha = 1; g.lineWidth = r * .15; g.stroke();
    const s = signs.height, i = ORDER.indexOf(k), w = signs.width / 3; g.drawImage(signs, i * w, 0, w, s, x - r * .8, y - r * .8, r * 1.6, r * 1.6);
  };
  // 맞췄을 때: 고리가 퍼지고 조각이 튄다. a: 맞춘 뒤 지난 시간(초)
  const pop = (x, y, r, color, a) => {
    if (a < 0 || a > .75) return;
    const k = a / .75, e = 1 - (1 - k) ** 3;
    g.globalAlpha = Math.max(0, 1 - a / .22) * .75; g.fillStyle = '#fff'; circle(x, y, r * (1 + e * .5)); g.fill();
    g.globalAlpha = 1 - k; g.strokeStyle = color; g.lineWidth = r * .2 * (1 - k) + 1; circle(x, y, r * (1 + e * 2.1)); g.stroke();
    g.lineWidth = r * .07; g.strokeStyle = '#fff'; circle(x, y, r * (1 + e * 1.5)); g.stroke(); g.lineCap = 'round';
    for (let i = 0; i < 14; i++) { const q = i * 2.4 + 1, f = r * (1 + e * (2 + i % 4 * .45)), h = r * .3 * (1 - k); g.strokeStyle = [color, '#ffd23f', '#fff'][i % 3]; g.lineWidth = r * .1; g.beginPath(); g.moveTo(x + Math.cos(q) * f, y + Math.sin(q) * f + k * k * r); g.lineTo(x + Math.cos(q) * (f + h), y + Math.sin(q) * (f + h) + k * k * r); g.stroke(); }
    g.globalAlpha = 1;
  };
  const shout = (word, x, y, px, a) => {
    if (a < 0 || a > .8) return;
    const s = 1 + .5 * Math.exp(-a * 16); g.save(); g.globalAlpha = Math.min(1, (.8 - a) * 4); g.translate(x, y - a * px * .5); g.scale(s, s);
    g.font = `400 ${px}px Display, sans-serif`; g.textAlign = 'center'; g.lineJoin = 'round'; g.lineWidth = px * .22; g.strokeStyle = '#1b0d45'; g.strokeText(word, 0, 0); g.fillStyle = '#fff'; g.fillText(word, 0, 0); g.restore();
  };

  // 바위, 가위, 보를 박자에 맞춰 낸다. 왼쪽은 손 사진, 오른쪽은 그 위에 겹친 관절과 게임의 노트
  const demo = x => {
    const n = Math.floor(t / BEAT), at = t % BEAT, k = Math.min(1, at / MORPH), e = k * k * (3 - 2 * k), to = ORDER[n % 3], from = ORDER[(n + 2) % 3], now = k < .5 ? from : to;
    const u = Math.min(H * .39, W * .42), mix = (a, b) => a + (b - a) * e, A = POSE[from], B = POSE[to], cx = W / 2, cy = H - PALM * u, r = u * .25, color = COLOR[now];
    // 사진과 관절이 함께 흔들린다
    const pose = () => { g.translate(cx, H); g.rotate(Math.sin(t * 1.7) * .045); const s = 1 + .035 * Math.exp(-Math.max(0, at - HIT) * 9) * (at >= HIT); g.scale(s, s); g.translate(-cx, -H + Math.sin(t * 2.3) * u * .012); };
    // 그림자는 한 번만 번지게 그려 두고 쓴다. 장면마다 새로 번지게 하면 느리다
    const shade = () => {
      const [bx, by, bw, bh] = POSE[now].box, m = 60; let s = soft[now];
      if (!s || s.u !== u || s.d !== dpr) {
        s = soft[now] = Object.assign(document.createElement('canvas'), { u, d: dpr, width: (bw * u + m * 2) * dpr, height: (bh * u + m * 2) * dpr });
        const c = s.getContext('2d'); c.scale(dpr, dpr); c.shadowColor = 'rgba(40,20,60,.4)'; c.shadowBlur = 30 * dpr; c.shadowOffsetX = 14 * dpr; c.drawImage(photo[now], m, m, bw * u, bh * u);
      }
      g.drawImage(s, cx + (SEAT[now][0] + bx) * u - m, H - SEAT[now][1] * u + by * u - m, bw * u + m * 2, bh * u + m * 2);
    };
    const shot = () => { const [bx, by, bw, bh] = POSE[now].box; g.drawImage(photo[now], cx + (SEAT[now][0] + bx) * u, H - SEAT[now][1] * u + by * u, bw * u, bh * u); };
    half(0, x, () => { wall(); pose(); shade(); });
    half(x, W - x, () => {
      night();
      g.save(); pose(); g.globalAlpha = .62; shot(); g.globalAlpha = 1;
      bones(Array.from({ length: 21 }, (_, i) => [cx + mix(SEAT[from][0] + A.p[i * 2], SEAT[to][0] + B.p[i * 2]) * u, H - mix(SEAT[from][1] - A.p[i * 2 + 1], SEAT[to][1] - B.p[i * 2 + 1]) * u]), color, u, at - MORPH * .6); g.restore();
      const px = Math.min(u * .14, W * .066); shout('PERFECT', W - px * 3.1, H * .07 + 58, px, at - HIT);
    });
    // 노트는 두 쪽에 걸쳐 온전하게 보인다
    g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = r * .08; circle(cx, cy, r); g.stroke();
    for (const i of [1, 0]) { const left = HIT - at + i * BEAT; if (left > 0 && left < FALL) note(ORDER[(n + i) % 3], cx, cy - left / FALL * (cy + r * 1.4), r); }
    pop(cx, cy, r, COLOR[to], at - HIT);
    tell({ sign: now, name: NAME[now], ratios: A.r.map((v, i) => mix(v, B.r[i])) });
  };

  // 카메라: 왼쪽에는 거울처럼 뒤집은 화면, 오른쪽에는 그 위에 찾은 관절을 겹친다
  const live = x => {
    const vw = video.videoWidth || 4, vh = video.videoHeight || 3, s = Math.max(W / vw, H / vh), w = vw * s, h = vh * s, left = (W - w) / 2, top = (H - h) / 2, hands = tracker.hands;
    g.save(); g.translate(left + w, top); g.scale(-1, 1); g.drawImage(video, 0, 0, w, h); g.restore();
    const one = hands.find(o => o.g) || hands[0], sign = one?.g?.toLowerCase();
    half(x, W - x, () => {
      g.fillStyle = 'rgba(27,13,69,.5)'; g.fillRect(0, 0, W, H);
      for (const o of hands) {
        const P = o.pts.map(p => [left + p.x * w, top + p.y * h]), u = Math.max(60, Math.hypot(P[9][0] - P[0][0], P[9][1] - P[0][1])), k = o.g?.toLowerCase();
        bones(P, COLOR[k] || '#fff', u);
        if (o === one) { if (k && k !== was) burst = { t, x: (P[0][0] + P[9][0]) / 2, y: (P[0][1] + P[9][1]) / 2, u, color: COLOR[k], name: NAME[k] }; was = k || was; }
      }
    });
    if (burst) { const a = t - burst.t; pop(burst.x, burst.y, burst.u * .28, burst.color, a); shout(burst.name, burst.x, burst.y - burst.u * 1.3, burst.u * .42, a); }
    if (!one) was = '';
    tell({ sign, name: NAME[sign] || (one ? '손 모양을 읽는 중' : '손을 보여 주세요'), ratios: one ? tracker._prevHand?.[one.lane]?.r || ratios(one.pts.map(p => ({ x: p.x * vw / vh, y: p.y }))) : null });
  };
  const draw = () => { g.setTransform(dpr, 0, 0, dpr, 0, 0); (tracker ? live : demo)(Math.round(d.split * W)); };

  size(); draw(); new ResizeObserver(() => { size(); draw(); }).observe(stage);
  return {
    draw, step(dt) { t += dt; draw(); }, get live() { return !!tracker; },
    async start(say) {
      globalThis.RPB_MEDIAPIPE = { model: `${GAME}assets/models/hand_landmarker_lite.task`, testImage: `${GAME}assets/img/selftest_hands.jpg` };
      const code = await import(`${GAME}js/gesture.js`), made = new code.HandTracker(video); ratios = code.fingerRatios;
      try { await made.init(say, { numHands: 2 }); } catch (e) { made.destroy(); video.srcObject = null; throw e; }
      made.start(); tracker = made;
    },
    stop() { tracker?.destroy(); tracker = null; video.srcObject = null; draw(); },
  };
}
