// 가위바위비트!의 손 인식. 평소에는 게임의 인식기가 손 사진에서 찾은 관절을 보여 주고,
// 버튼을 누르면 게임에 들어간 코드를 그대로 불러와 방문자의 카메라로 인식한다.
const GAME = 'https://kosj.github.io/gawibawi-beat/';
export const LINKS = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12], [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17]];
const COLOR = { r: '#ff5c7a', s: '#ffd23f', p: '#35e0ff' }, NAME = { r: '바위', s: '가위', p: '보' };
// 손목이 원점이고 손바닥 길이가 1인 좌표. box: 사진의 자리, r: 손가락이 펴진 비율(검지부터), p: 관절 21개
const POSE = {r:{box:[-0.557,-1.412,1.442,2.519],r:[0.76,0.69,0.63,0.7],p:[0.0,0.0,0.474,-0.298,0.738,-0.646,0.733,-1.007,0.355,-1.058,0.458,-1.028,0.501,-1.384,0.499,-1.058,0.464,-0.897,0.169,-0.986,0.238,-1.29,0.258,-0.858,0.261,-0.789,-0.09,-0.913,-0.005,-1.193,0.041,-0.784,0.015,-0.683,-0.338,-0.833,-0.252,-1.073,-0.168,-0.803,-0.188,-0.68]},s:{box:[-0.652,-1.994,1.229,2.558],r:[1.36,1.4,0.74,0.73],p:[0.0,0.0,0.234,-0.27,0.288,-0.619,0.014,-0.829,-0.291,-0.853,0.125,-1.028,0.154,-1.388,0.156,-1.611,0.158,-1.819,-0.126,-0.992,-0.21,-1.424,-0.267,-1.684,-0.322,-1.92,-0.322,-0.863,-0.413,-1.103,-0.277,-0.823,-0.163,-0.624,-0.485,-0.677,-0.56,-0.869,-0.432,-0.694,-0.314,-0.541]},p:{box:[-0.528,-2.27,1.86,2.452],r:[1.36,1.58,1.54,1.39],p:[0.0,0.0,0.468,-0.107,0.801,-0.427,1.017,-0.76,1.266,-0.952,0.544,-0.916,0.693,-1.416,0.762,-1.728,0.795,-1.977,0.267,-0.964,0.308,-1.559,0.321,-1.925,0.321,-2.197,-0.004,-0.939,-0.022,-1.459,-0.057,-1.8,-0.095,-2.034,-0.242,-0.86,-0.324,-1.246,-0.382,-1.496,-0.429,-1.695]}};
// 손목을 둘 자리(손바닥 길이 단위): 사진의 팔 끝이 화면 아래로 나가게 한다
const SEAT = { r: [-.12, .62], s: [.05, .42], p: [-.36, .1] }, ORDER = ['r', 's', 'p'], HOLD = 1.25, MORPH = .16;

export async function hand(stage, d, tell) {
  const canvas = stage.querySelector('canvas'), video = stage.querySelector('video'), g = canvas.getContext('2d');
  const photo = Object.fromEntries(await Promise.all(ORDER.map(async k => { const i = new Image(); i.src = `img/hand-${k}.webp`; await i.decode(); return [k, i]; })));
  let W = 0, H = 0, dpr = 1, t = HOLD * 1.5, tracker = null, ratios = null;
  const size = () => { dpr = Math.min(2, devicePixelRatio || 1); W = stage.clientWidth; H = stage.clientHeight; canvas.width = W * dpr; canvas.height = H * dpr; };

  const bones = (P, color, u) => {
    g.lineCap = g.lineJoin = 'round'; g.strokeStyle = color; g.beginPath();
    for (const [a, b] of LINKS) { g.moveTo(P[a][0], P[a][1]); g.lineTo(P[b][0], P[b][1]); }
    g.globalAlpha = .26; g.lineWidth = u * .11; g.stroke(); g.globalAlpha = 1; g.lineWidth = u * .034; g.stroke();
    g.fillStyle = '#fff'; g.beginPath(); for (const [x, y] of P) { g.moveTo(x + u * .03, y); g.arc(x, y, u * .03, 0, 7); } g.fill();
  };
  const half = (x, w, paint) => { g.save(); g.beginPath(); g.rect(x, 0, w, H); g.clip(); paint(); g.restore(); };
  const wall = () => { const l = g.createLinearGradient(0, 0, W, H); l.addColorStop(0, '#cdbdc9'); l.addColorStop(1, '#86759c'); g.fillStyle = l; g.fillRect(0, 0, W, H); };
  const dark = () => {
    g.fillStyle = '#150a35'; g.fillRect(0, 0, W, H); g.fillStyle = 'rgba(190,170,255,.16)'; const s = 36;
    for (let y = s / 2; y < H; y += s) for (let x = W % s / 2; x < W; x += s) g.fillRect(x, y, 2, 2);
  };

  // 바위, 가위, 보를 차례로 보여 준다. 관절은 두 자세 사이를 잇고, 사진은 가운데에서 바꾼다
  const demo = x => {
    const n = Math.floor(t / HOLD), at = t % HOLD, k = Math.min(1, at / MORPH), e = k * k * (3 - 2 * k), to = ORDER[n % 3], from = ORDER[(n + 2) % 3], now = k < .5 ? from : to;
    const u = Math.min(H * .385, W * .44) * (1 + .05 * Math.exp(-at * 9)), mix = (a, b) => a + (b - a) * e, A = POSE[from], B = POSE[to];
    const ox = W / 2 + mix(SEAT[from][0], SEAT[to][0]) * u, oy = H - mix(SEAT[from][1], SEAT[to][1]) * u + Math.sin(t * 2.1) * 3;
    half(0, x, () => { wall(); const [bx, by, bw, bh] = POSE[now].box, y = H - SEAT[now][1] * u; g.shadowColor = 'rgba(40,20,60,.4)'; g.shadowBlur = 30 * dpr; g.shadowOffsetX = 14 * dpr; g.drawImage(photo[now], W / 2 + SEAT[now][0] * u + bx * u, y + by * u, bw * u, bh * u); });
    half(x, W - x, () => {
      dark(); const ring = at / .7;
      if (ring < 1) { g.globalAlpha = (1 - ring) * .7; g.strokeStyle = COLOR[to]; g.lineWidth = 5 * (1 - ring) + 1; g.beginPath(); g.arc(W / 2, H * .56, u * (.6 + ring * 1.5), 0, 7); g.stroke(); g.globalAlpha = 1; }
      bones(Array.from({ length: 21 }, (_, i) => [ox + mix(A.p[i * 2], B.p[i * 2]) * u, oy + mix(A.p[i * 2 + 1], B.p[i * 2 + 1]) * u]), COLOR[now], u);
    });
    tell({ sign: now, name: NAME[now], ratios: A.r.map((v, i) => mix(v, B.r[i])) });
  };

  // 카메라: 왼쪽에는 거울처럼 뒤집은 화면, 오른쪽에는 찾은 관절만 그린다
  const live = x => {
    const vw = video.videoWidth || 4, vh = video.videoHeight || 3, s = Math.max(W / vw, H / vh), w = vw * s, h = vh * s, left = (W - w) / 2, top = (H - h) / 2, hands = tracker.hands;
    half(0, x, () => { g.save(); g.translate(left + w, top); g.scale(-1, 1); g.drawImage(video, 0, 0, w, h); g.restore(); });
    half(x, W - x, dark);
    for (const o of hands) { const P = o.pts.map(p => [left + p.x * w, top + p.y * h]); bones(P, COLOR[o.g?.toLowerCase()] || '#fff', Math.max(60, Math.hypot(P[9][0] - P[0][0], P[9][1] - P[0][1]))); }
    const one = hands.find(o => o.g) || hands[0], sign = one?.g?.toLowerCase();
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
