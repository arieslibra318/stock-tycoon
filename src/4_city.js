/* =========================================================
   city：1980 年代台北街景（騎樓透天厝、直立招牌、鐵窗、頂樓加蓋）
   ========================================================= */
const CITY = new GB(), CITYGL = new GB(), NEONGB = new GB();
const NEON_COL = [0xff4fa3, 0x3ff0e0, 0xffe14a, 0x7cff6b, 0xff6a3a];
const NEON_MAT = new THREE.MeshBasicMaterial({ vertexColors: true });
const STEAM = [];
const COLLIDERS = [];
// 實心的方塊（房子、廟、銅像底座）：人走不進去，鏡頭也不能鑽進去。CROWNS 是樹冠，CAMBOX 是廟的屋頂，都只擋鏡頭
const SOLID = [], CAMBOX = [], CROWNS = [], TEMPLE_S = 14.2;
function addSolid(m, b) { const x = new V3(), y = new V3(), z = new V3(); m.extractBasis(x, y, z); const o = new V3().setFromMatrixPosition(m), s = Object.assign({ inv: new THREE.Matrix4().copy(m).invert(), ax: [x, y, z], y1: 9, cam: b.z1 }, b); s.c = o.clone().addScaledVector(y, s.y1 / 2).addScaledVector(z, (s.z0 + s.cam) / 2); s.e = [s.hw, s.y1 / 2, (s.cam - s.z0) / 2]; s.d = o.clone().normalize(); s.r = Math.hypot(s.hw, Math.max(-s.z0, s.cam)) + 0.5; return s; }
// 街道物件（攤車、電話亭、長椅…）：貼著外形的小方塊，只擋人、不擋鏡頭
function propBox(m, hw, hd, x = 0, z = 0, ry = 0) { SOLID.push(addSolid(m.clone().multiply(new THREE.Matrix4().makeRotationY(ry).setPosition(x, 0, z)), { hw, z0: -hd, z1: hd, y1: 1.2, nocam: true, prop: true })); }
// 這個位置有沒有東西擋著（pad＝預留的距離）
const _so = new V3();
function solidAt(d, pad, noProp) { return SOLID.some(s => { if (noProp && s.prop || s.d.dot(d) < 0.9) return false; _so.copy(d).multiplyScalar(R).applyMatrix4(s.inv); return Math.abs(_so.x) < s.hw + pad && _so.z < s.z1 + pad && _so.z > s.z0 - pad; }); }
// 兩個方塊有沒有疊到（分離軸定理）
function solidHit(A, B) {
  const t = B.c.clone().sub(A.c), axes = [...A.ax, ...B.ax]; for (const a of A.ax) for (const b of B.ax) { const x = a.clone().cross(b); if (x.lengthSq() > 1e-5) axes.push(x.normalize()); }
  return axes.every(L => A.ax.reduce((s, a, i) => s + A.e[i] * Math.abs(a.dot(L)), 0) + B.ax.reduce((s, a, i) => s + B.e[i] * Math.abs(a.dot(L)), 0) > Math.abs(t.dot(L)));
}
const shopSolid = (road, s, side, w, fl, d) => { const sl = slot(road, s, side, OFF + d / 2); return addSolid(matFrom(sl.dir, sl.fwd, 0), { hw: w / 2, z0: -d / 2, z1: d / 2 - 1.5, cam: d / 2, y1: fl * FLH + 0.5, road, side }); };
// 轉角的房子縮短深度，不要插進另一條路的房子裡（房子正面的位置不變）
function fitDepth(road, s, side, w, fl) {
  const inner = Math.min(Math.abs(s), Math.PI * R - Math.abs(s)) - w / 2; let d = road === 'E' && inner < OFF + D + 0.4 ? 4.2 : D;
  for (; d > 1.9; d -= 0.2) { const b = shopSolid(road, s, side, w + 0.1, fl, d + 0.1); if (!SOLID.some(o => !o.prop && !(o.road === road && o.side === side) && o.d.dot(b.d) > 0.75 && solidHit(o, b))) break; }
  return d;
}
const LAMPS = [], HANGS = [];   // HANGS：直立招牌的位置，鏡頭要閃開
function matFrom(dir, fwd, h = 0) {
  const right = new V3().crossVectors(dir, fwd), m = new THREE.Matrix4();
  m.makeBasis(right, dir, fwd); m.setPosition(dir.clone().multiplyScalar(R + h)); return m;
}
function localToDir(m, x, z) { return new V3(x, 0, z).applyMatrix4(m).normalize(); }
function placeOn(obj, dir, fwd, h = 0) { matFrom(dir, fwd, h).decompose(obj.position, obj.quaternion, _s); }

/* ---------- 招牌圖集：所有招牌畫在同一張畫布，合併成一個 mesh ---------- */
const ATLAS = (() => { const c = document.createElement('canvas'); c.width = 2048; c.height = 4096; return { c, g: c.getContext('2d'), v: 0, h: 0 }; })();
const SIGN_FONT = '"Noto Serif TC","Huninn","PMingLiU",serif';
function signCell(text, bg, fg, vertical, sub) {
  const g = ATLAS.g; let x, y, w, h;
  if (vertical) { const i = ATLAS.v++; x = (i % 16) * 128; y = Math.floor(i / 16) * 512; w = 128; h = 512; if (i >= 80) return null; }
  else { const i = ATLAS.h++; x = (i % 4) * 512; y = 2560 + Math.floor(i / 4) * 128; w = 512; h = 128; if (i >= 48) return null; }
  g.fillStyle = bg; g.fillRect(x, y, w, h);
  g.strokeStyle = fg; g.lineWidth = 8; g.strokeRect(x + 8, y + 8, w - 16, h - 16);
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  const chars = [...text];
  if (vertical) {
    const fs = Math.min(92, 440 / chars.length);
    g.font = `900 ${fs}px ${SIGN_FONT}`;
    chars.forEach((ch, k) => g.fillText(ch, x + w / 2, y + 256 + (k - (chars.length - 1) / 2) * fs * 1.05));
  } else {
    const fs = Math.min(84, 440 / chars.length * 1.05);
    g.font = `900 ${fs}px ${SIGN_FONT}`; g.fillText(text, x + w / 2, y + (sub ? 52 : 66));
    if (sub) { g.font = `700 28px ${SIGN_FONT}`; g.fillText(sub, x + w / 2, y + 104); }
  }
  return { u0: x / 2048, v0: 1 - (y + h) / 4096, u1: (x + w) / 2048, v1: 1 - y / 4096 };
}
const SIGNS = { pos: [], uv: [] };
function addSignQuad(m, cx, cy, cz, w, h, ry, cell) {
  if (!cell) return;
  const q = new THREE.Matrix4().compose(new V3(cx, cy, cz), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new V3(1, 1, 1));
  const M = m.clone().multiply(q);
  const c = [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([x, y]) => new V3(x, y, 0).applyMatrix4(M));
  const uv = [[cell.u0, cell.v0], [cell.u1, cell.v0], [cell.u1, cell.v1], [cell.u0, cell.v1]];
  for (const i of [0, 1, 2, 0, 2, 3]) { SIGNS.pos.push(c[i].x, c[i].y, c[i].z); SIGNS.uv.push(...uv[i]); }
}
// 直立招牌：從騎樓伸出來，兩面都看得到
function verticalSign(m, x, y, z, text, bg, fg) {
  const cell = signCell(text, bg, fg, true); if (cell) HANGS.push(localToDir(m, x, z));
  addSignQuad(m, x, y, z, 0.75, 3.0, Math.PI / 2, cell); addSignQuad(m, x, y, z, 0.75, 3.0, -Math.PI / 2, cell);
  const gb = new GB(); gb.box(0.08, 3.1, 0.1, 0x555555, x, y, z - 0.42); gb.box(0.08, 3.1, 0.1, 0x555555, x, y, z + 0.42);
  CITY.merge(gb, m);
}
const SIGN_MAT = new THREE.MeshBasicMaterial({ transparent: false });

/* ---------- 建築 ---------- */
const TILES = [0xe9e1d2, 0xd9c8a9, 0xc9d3c4, 0xe6c9b8, 0xd8d2c0, 0xbfc9cc, 0xe8dcc0, 0xcfb79a];
const SHOP_TXT = ['西藥房', '銀樓', '鐘錶眼鏡', '牛肉麵', '自助餐', '冰果室', '照相館', '書局', '唱片行', '錄影帶出租', '電器行', '五金行', '檳榔', '理髮廳', '牙科診所', '補習班', '旅社', '委託行', '茶行', '布莊', '皮鞋', '呼叫器', '麵包店', '當舖', '機車行', '家具行', '文具', '卡拉OK', '漫畫屋', '小吃部', '水電行', '中藥行', '電動玩具', '服飾店', '美容院', '汽車百貨'];
const SIGN_COL = [['#c8402f', '#fff3d6'], ['#1f4f9a', '#ffffff'], ['#f2c14e', '#7a1f12'], ['#ffffff', '#c8402f'], ['#1d6b52', '#fff3d6'], ['#2b2622', '#ffb000'], ['#e8789a', '#ffffff'], ['#ffffff', '#1f4f9a']];
const DEPTH = 7, D = DEPTH, FLH = 2.6, OFF = 3.1;   // 建築深度、樓高、騎樓柱離路中心
const SCOOTER_COL = [0xd7263d, 0x2b7f86, 0xf4efe4, 0x1f4f9a, 0x5f9e6a, 0x2b2622];
// 野狼、偉士牌：車頭朝馬路
function mScooter(gb, x, z, col) {
  gb.box(0.26, 0.3, 0.84, col, x, 0.34, z); gb.box(0.24, 0.08, 0.42, 0x2b2622, x, 0.53, z - 0.12); gb.box(0.28, 0.44, 0.08, col, x, 0.55, z + 0.36);
  gb.box(0.5, 0.04, 0.04, 0x333333, x, 0.8, z + 0.34); gb.sph(0.06, 0xfff2b0, x, 0.68, z + 0.42, 1, 1, 0.6, 6);
  for (const zz of [0.34, -0.32]) gb.cyl(0.15, 0.15, 0.09, 0x222222, x, 0.15, z + zz, 10, 0, 0, Math.PI / 2);
}
// 地面是球面，房子是平的：離房子中心越遠，地面就越低。地板、機車、柱腳都要跟著往下
const sag = (x, z) => (x * x + z * z) / (2 * R);
function mShop(w, fl, o = {}) {
  const D = o.d || DEPTH, sc = [], gb = new GB(), gl = new GB(), tile = o.tile || TILES[rnd() * TILES.length | 0];
  gb.box(w, FLH + 1, D - 1.5, 0x7d756b, 0, FLH / 2 - 0.5, -0.75);
  if (o.open === true || (o.open !== false && rnd() < 0.6)) { gl.box(w * 0.82, FLH * 0.72, 0.05, 0xfff0d0, 0, 1.15, D / 2 - 1.48); for (let i = 0; i < 4; i++) gb.box(rr(0.4, 0.8), rr(0.3, 0.9), 0.5, [0xd7263d, 0xf2c14e, 0x2b7f86, 0xffffff][i], -w / 3 + i * w / 5, 0.35, D / 2 - 1.9); }
  else { gb.box(w * 0.86, FLH * 0.86, 0.06, 0xa9adb0, 0, FLH * 0.43, D / 2 - 1.47); for (let k = 0; k < 6; k++) gb.box(w * 0.86, 0.03, 0.08, 0x888c8f, 0, 0.3 + k * 0.32, D / 2 - 1.45); }
  gb.box(w, 0.22, 1.5, tile, 0, FLH - 0.11, D / 2 - 0.75);
  for (const s of [-1, 1]) gb.box(0.42, FLH + 1, 0.42, tile, s * (w / 2 - 0.21), FLH / 2 - 0.5, D / 2 - 0.21);
  { const n = Math.ceil(w / 1.2), t = w / n, z = D / 2 - 0.75; for (let i = 0; i < n; i++) { const x = -w / 2 + (i + 0.5) * t; gb.box(t + 0.02, 0.06, 1.5, 0xb85c4a, x, 0.05 - sag(x, z), z, 0, z / R, -x / R); } }   // 騎樓地磚：分段順著地面彎
  if (rnd() < 0.6) { const n = 1 + (rnd() * Math.min(3, w / 1.4) | 0); for (let k = 0; k < n; k++) { const x = -w / 2 + 0.8 + k * ((w - 1.6) / Math.max(1, n - 1 || 1)); const sb = new GB(); mScooter(sb, x, D / 2 - 1.15, SCOOTER_COL[rnd() * SCOOTER_COL.length | 0]); gb.merge(sb, new THREE.Matrix4().makeTranslation(0, 0.08 - sag(x, D / 2 - 1.15), 0)); sc.push(x); } }
  for (let f = 1; f < fl; f++) {
    const y0 = f * FLH;
    gb.box(w, FLH, D, tile, 0, y0 + FLH / 2, 0);
    gb.box(w + 0.06, 0.12, D + 0.06, o.trim || 0xf4efe4, 0, y0 + 0.06, 0);
    const nw = w > 5 ? 3 : 2;
    for (let i = 0; i < nw; i++) {
      const x = (i - (nw - 1) / 2) * (w / nw), ww = Math.min(1.3, w / nw - 0.5);
      gl.box(ww, 1.1, 0.04, WINGLOW, x, y0 + 1.35, D / 2 + 0.02);
      // 有橫招牌的二樓不放鐵窗、冷氣、晾衣，免得擋住招牌的字
      const clear = f === 1 && o.hsign;
      if (!clear && rnd() < 0.7) { gb.box(ww + 0.16, 1.26, 0.06, 0x3a3f42, x, y0 + 1.35, D / 2 + 0.32); gb.box(ww + 0.16, 0.06, 0.34, 0x3a3f42, x, y0 + 0.72, D / 2 + 0.17); gb.box(ww + 0.16, 0.06, 0.34, 0x3a3f42, x, y0 + 1.98, D / 2 + 0.17); for (let b = 0; b < 4; b++) gb.box(0.03, 1.2, 0.03, 0x3a3f42, x - ww / 2 + (b + 0.5) * ww / 4, y0 + 1.35, D / 2 + 0.33); }
      if (!clear && rnd() < 0.35) gb.box(0.7, 0.45, 0.45, 0xe9ecec, x + 0.15, y0 + 0.45, D / 2 + 0.25);
      if (!clear && rnd() < 0.18) { gb.box(ww + 0.4, 0.03, 0.03, 0x888888, x, y0 + 2.15, D / 2 + 0.55); for (let c = 0; c < 3; c++) gb.box(0.26, 0.36, 0.02, [0xffffff, 0x7fb3d6, 0xe8789a, 0xf2c14e, 0x5f9e6a][rnd() * 5 | 0], x - ww / 2 + 0.1 + c * (ww / 2.4), y0 + 1.95, D / 2 + 0.55); }
    }
  }
  const top = fl * FLH;
  for (const [x, z, sw, sd] of [[0, D / 2 - 0.06, w, 0.12], [0, -D / 2 + 0.06, w, 0.12], [w / 2 - 0.06, 0, 0.12, D], [-w / 2 + 0.06, 0, 0.12, D]]) gb.box(sw, 0.5, sd, tile, x, top + 0.25, z);
  if (rnd() < 0.6) { gb.cyl(0.45, 0.45, 0.9, rnd() < 0.5 ? 0xd9dcde : 0x3b7fc4, rr(-w / 4, w / 4), top + 0.75, -D / 2 + 1.2, 12); gb.box(0.9, 0.3, 0.9, 0x666666, 0, top + 0.15, -D / 2 + 1.2); }
  if (rnd() < 0.45) { const c = [0x4f86b8, 0x5f9e6a, 0xa8553e, 0x8a9aa0][rnd() * 4 | 0]; gb.box(w - 0.4, 1.8, D * 0.55, 0xbcbcb4, 0, top + 0.9, -D * 0.15); for (let k = 0; k < 7; k++) gb.box(w - 0.2, 0.06, D * 0.6, c, 0, top + 1.85 + (k % 2) * 0.05, -D * 0.15 - D * 0.27 + k * D * 0.09, 0, 0.12); }
  return { gb, gl, top, sc };
}
function placeBuilding(road, s, side, w, fl, o = {}) {
  const D = o.d || DEPTH, sl = slot(road, s, side, OFF + D / 2);
  const m = matFrom(sl.dir, sl.fwd, 0);
  const b = o.custom ? o.custom(w, fl) : mShop(w, fl, o);
  CITY.merge(b.gb, m); if (b.gl) CITYGL.merge(b.gl, m);
  // 招牌
  const sc = o.signCol || SIGN_COL[rnd() * SIGN_COL.length | 0];
  if (o.hsign) addSignQuad(m, 0, FLH + 0.42, D / 2 + 0.08, Math.min(w * 0.92, 7.6), Math.min(w * 0.92, 7.6) / 4, 0, signCell(o.hsign, sc[0], sc[1], false, o.hsub));
  if (o.hsign && rnd() < 0.55) { const sw = Math.min(w * 0.92, 7.6) + 0.14, sh = sw / 4 + 0.14, nc = NEON_COL[rnd() * NEON_COL.length | 0], ng = new GB(), y = FLH + 0.42, z = D / 2 + 0.12; ng.box(sw, 0.05, 0.05, nc, 0, y + sh / 2, z); ng.box(sw, 0.05, 0.05, nc, 0, y - sh / 2, z); ng.box(0.05, sh, 0.05, nc, -sw / 2, y, z); ng.box(0.05, sh, 0.05, nc, sw / 2, y, z); NEONGB.merge(ng, m); }
  if (o.vsign !== false && fl >= 3) verticalSign(m, (rnd() < 0.5 ? -1 : 1) * (w / 2 - 0.3), FLH + 1.75, D / 2 + 0.5, o.vsign || SHOP_TXT[rnd() * SHOP_TXT.length | 0], sc[0], sc[1]);
  for (const sx of [-1, 1]) COLLIDERS.push({ d: localToDir(m, sx * (w / 2 - 0.21), D / 2 - 0.21), r: 0.2 });
  // 停在騎樓的機車：車頭、車尾各一個圓，人和東西都不會再穿過去
  for (const x of b.sc || []) for (const z of [0.22, -0.2]) { const d = localToDir(m, x, D / 2 - 1.15 + z); COLLIDERS.push({ d, r: 0.17 }); }
  SOLID.push(shopSolid(road, s, side, w, fl, D));
  return { m, sl, b };
}

/* ---------- 地面與道路 ---------- */
function canvasTex(w, h, draw, rep) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t; }
const ASPHALT = canvasTex(128, 256, (g, w, h) => { g.fillStyle = '#5b5a58'; g.fillRect(0, 0, w, h); for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(${rnd() < 0.5 ? '255,255,255' : '0,0,0'},${rr(0.04, 0.12)})`; g.fillRect(rnd() * w, rnd() * h, 2, 2); } g.fillStyle = '#f1f0ea'; g.fillRect(6, 0, 4, h); g.fillRect(w - 10, 0, 4, h); g.fillStyle = '#f2c14e'; g.fillRect(w / 2 - 5, 0, 3, h); g.fillRect(w / 2 + 2, 0, 3, h); });
const BRICK = canvasTex(128, 128, (g, w, h) => { g.fillStyle = '#9c4a3a'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 16) for (let x = (y / 16 % 2) * 16; x < w + 32; x += 32) { g.fillStyle = ['#b5584a', '#a9503f', '#be6352'][(x + y) / 16 % 3 | 0]; g.fillRect(x - 15, y + 1, 30, 14); } });
const ROAD_MATS = { asphalt: [], brick: [] };   // 下雨時一起變深
// 橫向也要切段：整條路只用一片平面的話，中間會陷進球面底下，露出破片
function ringStrip(road, w0, w1, h, tex, rep) {
  const r = ROADS[road], N = 260, K = Math.max(1, Math.ceil(Math.abs(w1 - w0) / 0.6)), pos = [], uv = [], idx = [];
  for (let i = 0; i <= N; i++) {
    const a = i / N * Math.PI * 2, c = r.u.clone().multiplyScalar(Math.cos(a)).addScaledVector(r.v, Math.sin(a));
    for (let k = 0; k <= K; k++) {
      const p = c.clone().addScaledVector(r.n, lerp(w0, w1, k / K) / R).normalize().multiplyScalar(R + h);
      pos.push(p.x, p.y, p.z); uv.push(k / K, a * R / rep);
    }
    if (i < N) for (let k = 0; k < K; k++) { const b = i * (K + 1) + k, d = b + K + 1; idx.push(b, d, b + 1, b + 1, d, d + 1); }
  }
  // 三角形一律朝外，不然其中一條街的地面會被當成背面、整片偏暗
  { const [a, b, c] = [0, 1, 2].map(k => new V3().fromArray(pos, idx[k] * 3)); if (b.clone().sub(a).cross(c.clone().sub(a)).dot(a) < 0) for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  g.setAttribute('normal', new THREE.Float32BufferAttribute(sphereNormals(pos), 3));
  const mat = new THREE.MeshLambertMaterial({ map: tex, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1 - h * 20, polygonOffsetUnits: -1 });
  ROAD_MATS[tex === ASPHALT ? 'asphalt' : 'brick'].push(mat);
  const m = new THREE.Mesh(g, mat); m.receiveShadow = true; scene.add(m); return m;
}
const sphereNormals = pos => { const n = new Float32Array(pos.length); for (let i = 0; i < pos.length; i += 3) { const l = Math.hypot(pos[i], pos[i + 1], pos[i + 2]); n[i] = pos[i] / l; n[i + 1] = pos[i + 1] / l; n[i + 2] = pos[i + 2] / l; } return n; };

/* ---------- 人行道：比馬路高一階，邊緣有路緣石；路口留缺口 ---------- */
const WALK_IN = ROAD_W, WALK_OUT = 3.06, WALK_H = 0.1, ASPH_H = 0.02;
const latOf = (p, rd) => Math.asin(clamp(p.dot(ROADS[rd].n), -1, 1)) * R;
const isWalkway = p => { const a = Math.abs(latOf(p, 'E')), b = Math.abs(latOf(p, 'M')); return (a > WALK_IN && a < WALK_OUT && b > ROAD_W + 0.3) || (b > WALK_IN && b < WALK_OUT && a > ROAD_W + 0.3); };
// 腳下的地面高度：馬路、人行道、騎樓各不相同，人和東西都站在這個高度上
/* ---------- 走不過去的地方要看得出來：可行走範圍的邊緣如果沒有房子擋著，就補上圍牆、花台、樹籬或石欄杆 ---------- */
function buildEdges() {
  const r = mulberry32(4410), GR = [0x3f7a45, 0x5e9a52, 0x4e8a4a], PO = [0xd7263d, 0x2b7f86, 0xf2c14e, 0xe8789a, 0xf4efe4], L = 0.5; let k = 0;
  const kinds = {
    wall(gb) { gb.box(L + 0.04, 1.5, 0.16, 0xcdc3ae, 0, 0.7, 0); gb.box(L + 0.05, 0.08, 0.26, 0x8d877a, 0, 1.48, 0); gb.box(L + 0.05, 0.3, 0.2, 0x9d9382, 0, 0.1, 0); if (k % 5 === 0) gb.box(0.2, 1.62, 0.26, 0xb5ab96, 0, 0.75, 0); else if (r() < 0.3) gb.box(0.3, 0.42, 0.02, PO[r() * 5 | 0], 0, 0.86, 0.09, 0, 0, (r() - 0.5) * 0.12); },
    planter(gb) { gb.box(L + 0.05, 0.5, 0.36, 0xb5654a, 0, 0.2, 0); gb.box(L + 0.06, 0.07, 0.44, 0xe0d6c2, 0, 0.47, 0); gb.sph(0.27, GR[k % 3], (r() - 0.5) * 0.1, 0.66, 0, 1.15, 0.9 + r() * 0.35, 0.75, 8); if (r() < 0.45) gb.sph(0.06, PO[r() * 4 | 0], (r() - 0.5) * 0.3, 0.86, 0.12, 1, 1, 1, 6); },
    hedge(gb) { gb.box(L + 0.05, 0.22, 0.4, 0x8d877a, 0, 0.04, 0); gb.sph(0.36, GR[k % 3], 0, 0.45, 0, 1.0, 1.15 + r() * 0.2, 0.7, 8); },
    rail(gb) { gb.box(L + 0.05, 0.16, 0.26, 0xb9b3a6, 0, 0.06, 0); gb.box(L + 0.05, 0.1, 0.12, 0xd8d2c4, 0, 0.82, 0); gb.box(L + 0.05, 0.07, 0.09, 0xc8402f, 0, 0.48, 0); if (k % 2 === 0) { gb.box(0.15, 1.0, 0.15, 0xd8d2c4, 0, 0.5, 0); gb.sph(0.09, 0xd8d2c4, 0, 1.05, 0, 1, 1, 1, 8); } } };
  const put = (kind, d, fwd) => { const gb = new GB(); kinds[kind](gb); k++; const f = tangentize(fwd.clone(), d), x = new V3().crossVectors(d, f); CITY.merge(gb, matFrom(d, f, 0));
    if ([[0, 0], [0.4, 0], [-0.4, 0], [0, -0.35], [0.3, -0.3], [-0.3, -0.3]].some(([u, v]) => walkable(d.clone().addScaledVector(x, u / R).addScaledVector(f, v / R).normalize()))) COLLIDERS.push({ d, r: 0.16 }); };   // 圍籬的轉角伸進另一塊可走範圍時，也要擋人
  // 沿街兩側
  const N = Math.round(2 * Math.PI * R / L), dist = (road, p) => Math.asin(Math.min(1, Math.abs(p.dot(ROADS[road].n)))) * R;
  for (const [road, other] of [['E', 'M'], ['M', 'E']]) for (const side of [-1, 1]) for (let i = 0; i < N; i++) {
    const s = (i + 0.5) * 2 * Math.PI * R / N - Math.PI * R, q = slot(road, s, side, WALK_W).dir; if (dist(other, q) < WALK_W || OPEN.some(o => angDist(q, o.d) < o.r)) continue;
    const e = slot(road, s, side, WALK_W + 0.5); if (solidAt(e.dir, 0.1, true)) continue;
    put(Math.min(Math.abs(s), Math.PI * R - Math.abs(s)) < 9.5 ? 'planter' : 'wall', e.dir, e.fwd);
  }
  // 路口廣場、廟埕、公園、銅像的外圈
  OPEN.forEach((o, j) => {
    const t = tangentize(Math.abs(o.d.y) > 0.9 ? new V3(1, 0, 0) : new V3(0, 1, 0), o.d), n = Math.round(2 * Math.PI * o.r / L);
    for (let i = 0; i < n; i++) {
      const u = t.clone().applyAxisAngle(o.d, i / n * 2 * Math.PI), at = x => o.d.clone().multiplyScalar(Math.cos(x / R)).addScaledVector(u, Math.sin(x / R)).normalize(), q = at(o.r), e = at(o.r + 0.5);
      if (roadDist(q) < WALK_W || OPEN.some(p => p !== o && angDist(q, p.d) < p.r) || solidAt(e, 0.1, true)) continue;
      put(j === 2 ? 'rail' : j === 3 ? 'hedge' : 'planter', e, u.negate());
    }
  });
}
function groundH(p) { const d = roadDist(p); return d < ROAD_W ? ASPH_H + 0.005 : isWalkway(p) ? WALK_H : d < 4.65 ? 0.05 : 0; }
function raisedWalk(road, side) {
  const N = 520, other = road === 'E' ? 'M' : 'E', at = (i, w, h) => { const a = i / N * Math.PI * 2, r = ROADS[road]; return r.u.clone().multiplyScalar(Math.cos(a)).addScaledVector(r.v, Math.sin(a)).addScaledVector(r.n, side * w / R).normalize().multiplyScalar(R + h); };
  const open = i => Math.abs(latOf(at(i + 0.5, 2.4, 0).normalize(), other)) > ROAD_W + 0.3, eps = road === 'E' ? 0 : 0.004;
  const top = { p: [], uv: [] }, edge = { p: [], c: [] };
  const _qa = new V3(), _qb = new V3(), quad = (o, a, b, c, d, face) => { const ok = _qa.copy(b).sub(a).cross(_qb.copy(c).sub(a)).dot(face || a) > 0; ok ? o.p.push(a, b, c, b, d, c) : o.p.push(a, c, b, b, c, d); return ok; };
  const toRoad = ROADS[road].n.clone().multiplyScalar(-side), toShop = toRoad.clone().negate();
  const paint = (q, hex) => { const c = new THREE.Color(hex); for (let k = 0; k < 6; k++) edge.c.push(c.r, c.g, c.b); };
  for (let i = 0; i < N; i++) {
    if (!open(i)) continue; const K = 3, v0 = i / N * Math.PI * 2 * R / 4, v1 = (i + 1) / N * Math.PI * 2 * R / 4;
    for (let k = 0; k < K; k++) { const w0 = lerp(WALK_IN + 0.2, WALK_OUT, k / K), w1 = lerp(WALK_IN + 0.2, WALK_OUT, (k + 1) / K), ok = quad(top, at(i, w0, WALK_H + eps), at(i + 1, w0, WALK_H + eps), at(i, w1, WALK_H + eps), at(i + 1, w1, WALK_H + eps)) ? 0 : 1, U = [[k / K, v0], [k / K, v1], [(k + 1) / K, v0], [(k + 1) / K, v1]]; for (const q of ok ? [0, 2, 1, 1, 2, 3] : [0, 1, 2, 1, 3, 2]) top.uv.push(U[q][0] * 0.5, U[q][1]); }
    // 路緣石：頂面一條淺灰，朝馬路的立面；靠近路口漆紅線（禁止停車）
    const nearX = Math.abs(latOf(at(i + 0.5, 2.4, 0).normalize(), other)) < 9 && Math.min(angDist(at(i, 0, 0).normalize(), PT_A), angDist(at(i, 0, 0).normalize(), PT_B)) < 9;
    const stone = i % 4 ? 0xc9c4b8 : 0xb5b0a4;
    quad(edge, at(i, WALK_IN, WALK_H + 0.008), at(i + 1, WALK_IN, WALK_H + 0.008), at(i, WALK_IN + 0.2, WALK_H + 0.008), at(i + 1, WALK_IN + 0.2, WALK_H + 0.008)); paint(0, nearX ? 0xc4473a : stone);
    quad(edge, at(i, WALK_IN - 0.015, 0), at(i + 1, WALK_IN - 0.015, 0), at(i, WALK_IN, WALK_H + 0.008), at(i + 1, WALK_IN, WALK_H + 0.008), toRoad); paint(0, nearX ? 0xa83a2f : 0x9a958a);
    quad(edge, at(i, WALK_OUT, WALK_H + eps), at(i + 1, WALK_OUT, WALK_H + eps), at(i, WALK_OUT + 0.01, 0), at(i + 1, WALK_OUT + 0.01, 0), toShop); paint(0, 0x8f4a3c);
    for (const [j, on] of [[i, open(i - 1)], [i + 1, open(i + 1)]]) if (!on) { quad(edge, at(j, WALK_IN, WALK_H + 0.008), at(j, WALK_OUT, WALK_H + eps), at(j, WALK_IN, 0), at(j, WALK_OUT, 0), ROADS[other].n.clone().multiplyScalar(-Math.sign(latOf(at(j, 2.4, 0).normalize(), other)))); paint(0, 0x9a958a); }
  }
  const mk = (P, extra, mat) => { const g = new THREE.BufferGeometry(), pos = []; for (const v of P) pos.push(v.x, v.y, v.z); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(sphereNormals(pos), 3)); for (const [n, a, k] of extra) g.setAttribute(n, new THREE.Float32BufferAttribute(a, k)); const m = new THREE.Mesh(g, mat); m.receiveShadow = true; scene.add(m); return m; };
  const tm = new THREE.MeshLambertMaterial({ map: BRICK, side: THREE.DoubleSide }), em = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }); ROAD_MATS.brick.push(tm, em);
  mk(top.p, [['uv', top.uv, 2]], tm); mk(edge.p, [['color', edge.c, 3]], em);
}
function buildGround() {
  const g = new THREE.SphereGeometry(R, 96, 64), col = [], p = g.attributes.position;
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i++) { const v = new V3(p.getX(i), p.getY(i), p.getZ(i)).normalize(); const d = roadDist(v); c.set(d < 12 ? 0xbdb4a4 : 0x9aa482).offsetHSL(0, 0, (rnd() - 0.5) * 0.04); col.push(c.r, c.g, c.b); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true })); m.receiveShadow = true; scene.add(m);
  for (const rd of ['E', 'M']) { const bh = rd === 'E' ? 0.006 : 0.012; ringStrip(rd, -WALK_W - 0.4, -ROAD_W, bh, BRICK, 4); ringStrip(rd, ROAD_W, WALK_W + 0.4, bh, BRICK, 4); raisedWalk(rd, 1); raisedWalk(rd, -1); }
  ringStrip('E', -ROAD_W, ROAD_W, ASPH_H, ASPHALT, 6); ringStrip('M', -ROAD_W, ROAD_W, ASPH_H + 0.007, ASPHALT, 6);
  // 斑馬線
  for (const rd of ['E', 'M']) for (const s of [-5.6, 5.6, Math.PI * R - 5.6, Math.PI * R + 5.6]) {
    const sl = slot(rd, s, 1, 0), m2 = matFrom(sl.dir, new V3().crossVectors(sl.dir, sl.fwd).normalize(), 0.032), gb = new GB();
    for (let k = -3; k <= 3; k++) gb.box(0.9, 0.02, 0.4, 0xf4f2ea, 0, 0, k * 0.5);
    CITY.merge(gb, m2);
  }
}

/* ---------- 場所 ---------- */
const PLACES = [];
function place(id, name, road, s, side, w, fl, o) { const r = placeBuilding(road, s, side, w, fl, o); const p = Object.assign({ id, name, road, s, side, w, front: slot(road, s, side, 2.2).dir, m: r.m }, o.meta || {}); PLACES.push(p); return p; }
const PLACE_BY = {};
const EGG_SPOTS = {}, EGG_CERT_POS = [];
function mBull() {
  const gb = new GB(), au = 0xd4a437, au2 = 0xb98a26;
  gb.box(2.8, 0.8, 1.8, 0x8e8a80, 0, 0.4, 0); gb.box(3.0, 0.1, 2.0, 0x6e6a62, 0, 0.82, 0);
  gb.sph(0.8, au, 0, 1.75, -0.1, 0.62, 0.66, 1.25, 12); gb.sph(0.62, au, 0, 1.95, -0.6, 0.66, 0.7, 0.8, 12);
  gb.sph(0.42, au, 0, 2.05, 0.95, 0.8, 0.82, 1.05, 12); gb.sph(0.22, au2, 0, 1.92, 1.32, 1, 0.8, 0.8, 10);
  for (const s of [-1, 1]) { gb.add(cylGeo(0.02, 0.08, 0.55, 8), au2, s * 0.38, 2.38, 0.92, 0.5, 0, s * -1.1); gb.sph(0.08, au2, s * 0.32, 2.2, 0.86, 1.3, 0.6, 1, 8); }
  for (const [x, z] of [[-0.3, 0.6], [0.3, 0.75], [-0.3, -0.75], [0.3, -0.6]]) gb.cyl(0.11, 0.09, 0.85, au2, x, 1.2, z, 8);
  gb.add(cylGeo(0.03, 0.05, 0.9, 6), au2, 0, 1.95, -1.25, -0.9, 0, 0);
  return gb;
}
function mBear() {
  const gb = new GB(), fur = 0x3a2b22, fur2 = 0x5a4434;
  gb.box(2.6, 0.8, 1.8, 0x8e8a80, 0, 0.4, 0); gb.box(2.8, 0.1, 2.0, 0x6e6a62, 0, 0.82, 0);
  gb.sph(0.85, fur, 0, 1.85, -0.1, 0.95, 1.05, 0.85, 12); gb.sph(0.55, fur, 0, 2.95, 0.05, 1, 0.92, 0.95, 12);
  gb.sph(0.22, fur2, 0, 2.85, 0.52, 1.1, 0.8, 0.9, 10); gb.sph(0.07, 0x111111, 0, 2.9, 0.72, 1.2, 0.9, 0.8, 8);
  for (const s of [-1, 1]) { gb.sph(0.17, fur, s * 0.38, 3.4, 0, 1, 1, 0.6, 8); gb.sph(0.28, fur, s * 0.55, 1.5, 0.45, 0.9, 0.7, 1.2, 10); gb.sph(0.3, fur, s * 0.75, 2.05, 0.15, 0.7, 1.2, 0.7, 10); }
  gb.box(0.9, 0.12, 0.05, 0xf0e8d0, 0, 2.3, 0.73);
  return gb;
}
// 小吃攤：檯面上疊著竹蒸籠和碗，蒸氣從蒸籠冒出來
function foodCart(sl, night) {
  const m = matFrom(sl.dir, sl.fwd, WALK_H - 0.02), { gb, gl } = mStall(night ? 0xc8402f : 0x2b7f86);
  for (let k = 0; k < 3; k++) { gb.cyl(0.3, 0.3, 0.13, 0xc9a26b, -0.2, 1.03 + k * 0.14, 0, 14); gb.cyl(0.31, 0.31, 0.025, 0x9b6a45, -0.2, 0.98 + k * 0.14, 0, 14); }
  gb.cyl(0.29, 0.31, 0.05, 0xdbbd85, -0.2, 1.41, 0, 14); gb.box(0.1, 0.04, 0.3, 0x9b6a45, -0.2, 1.45, 0);
  for (let k = 0; k < 4; k++) gb.cyl(0.13, 0.08, 0.07, k % 2 ? 0xffffff : 0xdce8ee, 0.35 + (k % 2) * 0.3, 1.0 + (k > 1 ? 0.06 : 0), 0.18, 10);
  gb.cyl(0.07, 0.07, 0.2, 0xc8402f, 0.7, 1.06, -0.2, 8); gb.cyl(0.05, 0.06, 0.24, 0x3a2a22, 0.5, 1.08, -0.25, 8);
  CITY.merge(gb, m); CITYGL.merge(gl, m); propBox(m, 0.92, 0.55);
}
let BOARD = null;
function buildCity() {
  buildGround();
  const used = [];
  const P = (id, name, road, s, side, w, fl, o) => { used.push({ road, side, a: s - w / 2 - 0.3, b: s + w / 2 + 0.3 }); const p = place(id, name, road, s, side, w, fl, o); PLACE_BY[id] = p; return p; };
  // ---- 主要場所 ----
  const hz = P('broker', '城中證券', 'E', 11, 1, 9, 5, { hsign: '城中證券', hsub: '股票・期貨・代客操作', signCol: ['#c8402f', '#ffe8a8'], vsign: '證券', tile: 0xe9e1d2, open: true });
  P('bank', '寶島銀行', 'E', -11, 1, 8, 4, { hsign: '寶島銀行', signCol: ['#1f4f9a', '#ffffff'], vsign: false, tile: 0xb9b6ae, open: true, custom: (w, fl) => { const b = mShop(w, fl, { tile: 0xb9b6ae, open: true }); for (let i = 0; i < 4; i++) b.gb.cyl(0.32, 0.36, FLH * 2 + 0.8, 0xe8e4da, -w / 2 + 0.9 + i * (w - 1.8) / 3, FLH - 0.4, D / 2 + 0.3, 12); return b; } });
  for (let i = 0; i < 4; i++) COLLIDERS.push({ d: localToDir(PLACE_BY.bank.m, -3.1 + i * 6.2 / 3, D / 2 + 0.3), r: 0.33 });
  P('paper', '城中日報社', 'E', -11, -1, 7, 4, { hsign: '城中日報', hsub: '每日新聞・號外', signCol: ['#ffffff', '#2b2622'], vsign: '日報', tile: 0xd8d2c0 });
  P('tea', '清香茶藝館', 'E', 28, 1, 5, 3, { hsign: '清香茶藝館', signCol: ['#5a3b22', '#f2d9a0'], vsign: '茶藝', tile: 0x8f6b48 });
  P('market', '城中市場', 'E', 28, -1, 10, 2, { hsign: '城中市場', signCol: ['#1d6b52', '#fff3d6'], vsign: false, open: true });
  P('tech', '新竹微電 台北辦事處', 'E', -28, 1, 6, 5, { hsign: '新竹微電', hsub: '台北辦事處', signCol: ['#ffffff', '#1f4f9a'], vsign: false, tile: 0x7fa8c4 });
  P('ponzi', '金滿堂投資顧問', 'E', -28, -1, 5, 4, { hsign: '金滿堂投資', hsub: '月月配息・保證獲利', signCol: ['#c8a02f', '#7a1f12'], vsign: '投資', tile: 0xe6c9b8 });
  P('ship', '基港航運', 'E', 46, 1, 6, 4, { hsign: '基港航運', signCol: ['#1f4f9a', '#ffffff'], vsign: '航運' });
  P('build', '城中營造 預售屋接待中心', 'E', -46, -1, 8, 2, { hsign: '預售屋 熱賣中', hsub: '城中營造・景觀豪宅', signCol: ['#c8402f', '#ffffff'], vsign: false, open: true });
  const iz = P('izakaya', '月見居酒屋', 'E', 46, -1, 6, 3, { hsign: '月見居酒屋', hsub: '燒鳥・清酒・宵夜', signCol: ['#2b2622', '#ffd27a'], vsign: '居酒屋', tile: 0x8f6b48, open: true });
  { const gl = new GB(); for (const x of [-2.2, -0.75, 0.75, 2.2]) gl.sph(0.24, 0xff4a2a, x, 2.15, D / 2 - 0.25, 1, 1.3, 1, 8); CITYGL.merge(gl, iz.m); const gb = new GB(); for (let k = 0; k < 5; k++) gb.box(0.85, 0.75, 0.04, 0x2b3a55, -1.7 + k * 0.85, 2.05, D / 2 - 1.46); CITY.merge(gb, iz.m); }
  P('home', '阿德的雅房', 'E', 62, -1, 5, 4, { hsign: '雅房出租', signCol: ['#ffffff', '#2b2622'], vsign: '套房' });
  P('phone', '大哥大通訊行', 'E', -62, 1, 5, 3, { hsign: '大哥大・呼叫器', signCol: ['#2b2622', '#ffb000'], vsign: '大哥大' });
  P('station', '城中車站', 'M', 70, 1, 12, 3, { hsign: '城中車站', signCol: ['#2b7f86', '#ffffff'], vsign: false, tile: 0xd9c8a9, open: true });
  P('taxi', '計程車招呼站', 'M', 30, -1, 5, 3, { hsign: '計程車行', signCol: ['#f2c14e', '#2b2622'], vsign: '車行' });
  // 福德宮（廟）、公園：放在館前街兩側
  { const sl = slot('M', TEMPLE_S, 1, OFF + 4), m = matFrom(sl.dir, sl.fwd, 0), t = mTemple(0.9); CITY.merge(t.gb, m); CITYGL.merge(t.gl, m); used.push({ road: 'M', side: 1, a: 8, b: 18 }); OPEN.push({ d: slot('M', TEMPLE_S, 1, 3.5).dir, r: 3.2 }); const p = { id: 'temple', name: '福德宮', road: 'M', s: TEMPLE_S, side: 1, front: slot('M', TEMPLE_S, 1, 2.6).dir }; PLACES.push(p); PLACE_BY.temple = p; SOLID.push(addSolid(m, { hw: 2.3, z0: -1.85, z1: 1.85, y1: 4, nocam: true })); for (const [hw, z, y1] of [[2.25, 1.76, 2.32], [2.16, 1.53, 2.8], [1.72, 1.08, 3.25]]) CAMBOX.push(addSolid(m, { hw, z0: -z, z1: z, y1, g: 0.12 })); COLLIDERS.push({ d: localToDir(m, 0, 2.88), r: 0.4 }); }
  { const sl = slot('M', -13, -1, OFF + 4), m = matFrom(sl.dir, sl.fwd, 0), gb = new GB(), gl = new GB(); used.push({ road: 'M', side: -1, a: -19, b: -7 }); OPEN.push({ d: sl.dir, r: 5.2 });
    gb.cyl(0.5, 0.8, 3.2, 0x6e5a48, 0, 1.6, -1, 10); for (let i = 0; i < 10; i++) { const a = rnd() * 6.28, r2 = rr(0, 2.4), q = rr(1.3, 1.8), y = rr(3.0, 3.7) + 0.8, x = Math.cos(a) * r2, z = -1 + Math.sin(a) * r2; gb.sph(q, [0x3f7a45, 0x5e9a52, 0x4e8a4a][i % 3], x, y, z, 1.1, 0.6, 1.1, 8); CROWNS.push({ c: new V3(x, y, z).applyMatrix4(m), up: sl.dir, r: q * 1.1 + 0.15, h: q * 0.6 + 0.12 }); }
    for (const [x, z, ry] of [[-2.8, 1.5, 0.4], [2.8, 1.5, -0.4], [0, 3.2, 0]]) { gb.box(1.8, 0.12, 0.5, 0x9b6a45, x, 0.5, z, ry); gb.box(0.1, 0.5, 0.4, 0x555555, x - 0.7, 0.25, z, ry); gb.box(0.1, 0.5, 0.4, 0x555555, x + 0.7, 0.25, z, ry); }
    gb.merge(mLamp(gl), new THREE.Matrix4().makeTranslation(3.6, 0, -1)); gb.merge(mLamp(gl), new THREE.Matrix4().makeTranslation(-3.6, 0, -1));
    CITY.merge(gb, m); CITYGL.merge(gl, m); SOLID.push(addSolid(m, { hw: 0.65, z0: -1.65, z1: -0.35, y1: 3.4 })); for (const [x, z, ry] of [[-2.8, 1.5, 0.4], [2.8, 1.5, -0.4], [0, 3.2, 0]]) propBox(m, 0.9, 0.25, x, z, ry); for (const x of [-3.6, 3.6]) COLLIDERS.push({ d: localToDir(m, x, -1), r: 0.1 });
    const p = { id: 'park', name: '城中公園', road: 'M', s: -13, side: -1, front: sl.dir }; PLACES.push(p); PLACE_BY.park = p; }
  // 證券行的報價看板
  BOARD = makeBoard(); { const m = hz.m.clone().multiply(new THREE.Matrix4().makeTranslation(0, FLH * 2 + 0.95, D / 2 + 0.5)); m.decompose(BOARD.mesh.position, BOARD.mesh.quaternion, _s); scene.add(BOARD.mesh); }
  // 證券行前的板凳
  for (let i = 0; i < 6; i++) { const sl = slot('E', 7.6 + i * 1.5, 1, 2.6), gb = new GB(); gb.cyl(0.22, 0.24, 0.42, [0xd7263d, 0x2b7f86, 0xf2c14e][i % 3], 0, 0.21, 0, 10); CITY.merge(gb, matFrom(sl.dir, sl.fwd, 0)); COLLIDERS.push({ d: sl.dir, r: 0.24 }); }
  // 報攤
  { const sl = slot('E', 5.0, -1, 3.35), m = matFrom(sl.dir, sl.fwd, 0), gb = new GB(); gb.box(2.2, 1.0, 1.2, 0x2b7f86, 0, 0.5, 0); gb.box(2.4, 0.08, 1.6, 0xc8402f, 0, 2.2, 0.15); gb.box(0.08, 1.2, 0.08, 0x555555, -1.1, 1.6, 0.8); gb.box(0.08, 1.2, 0.08, 0x555555, 1.1, 1.6, 0.8); for (let k = 0; k < 8; k++) gb.box(0.4, 0.04, 0.3, [0xffffff, 0xf2e6c8, 0xe8789a][k % 3], -0.85 + k * 0.24, 1.03, 0.2 - (k % 2) * 0.2); CITY.merge(gb, m); propBox(m, 1.1, 0.6); addSignQuad(m, 0, 1.75, 0.62, 2.2, 0.55, 0, signCell('書報攤', '#2b2622', '#ffb000', false)); const p = { id: 'kiosk', name: '書報攤', road: 'E', s: 5.5, side: -1, front: slot('E', 5.5, -1, 1.9).dir }; PLACES.push(p); PLACE_BY.kiosk = p; }
  // 檳榔攤
  { const sl = slot('E', 16.5, -1, 3.2), m = matFrom(sl.dir, sl.fwd, 0), gb = new GB(), gl = new GB(); gb.box(1.6, 1.0, 1.2, 0xf4efe4, 0, 0.5, 0); gb.box(1.8, 0.1, 1.5, 0x5f9e6a, 0, 2.1, 0.1); gl.box(1.5, 0.3, 0.05, 0xff5ab0, 0, 1.75, 0.62); CITY.merge(gb, m); CITYGL.merge(gl, m); propBox(m, 0.8, 0.6); }
  // ---- 彩蛋：北極的城中金牛、南極的城中黑熊 ----
  const PS = Math.PI * R / 2;
  for (const [id, sgn] of [['bull', 1], ['bear', -1]]) {
    const sl = slot('M', sgn * PS, sgn, 5.4), m = matFrom(sl.dir, sl.fwd, 0);
    used.push({ road: 'M', side: sgn, a: sgn * PS - 5, b: sgn * PS + 5 }); OPEN.push({ d: sl.dir, r: 3.8 });
    CITY.merge(id === 'bull' ? mBull() : mBear(), m); SOLID.push(addSolid(m, { hw: id === 'bull' ? 1.5 : 1.4, z0: -1.0, z1: 1.0, y1: 2.6 }));
    addSignQuad(m, 0, 0.42, 1.06, 1.6, 0.4, 0, signCell(id === 'bull' ? '城中金牛' : '城中黑熊', '#2b2622', id === 'bull' ? '#ffd27a' : '#e8e0c8', false));
    EGG_SPOTS[id] = slot('M', sgn * PS, sgn, 3.2).dir;
  }
  // 街頭小攤：算命、二胡、玉蘭花、擦鞋
  { const sl = slot('M', -58.5, 1, 2.3), m = matFrom(sl.dir, sl.fwd, 0), gb = new GB(); gb.box(1.3, 0.75, 0.7, 0x9b6a45, 0, 0.375, 0.2); gb.box(1.36, 0.06, 0.76, 0xc8402f, 0, 0.78, 0.2); gb.cyl(0.03, 0.03, 2.2, 0x555555, 0.75, 1.1, 0.4, 6); CITY.merge(gb, m); addSignQuad(m, 0.75, 2.0, 0.42, 0.9, 0.9, 0, signCell('鐵口直斷', '#c8402f', '#fff3d6', false, '算命・卜卦')); propBox(m, 0.65, 0.36, 0, 0.2); }
  // 街頭藝人：小板凳、打開的琴盒、立牌
  { const sl = slot('M', 66, -1, 2.85), m = matFrom(sl.dir, sl.fwd, 0), gb = new GB(); gb.box(0.42, 0.36, 0.36, 0x6b4a3a, 0, 0.18, -0.12); gb.box(0.8, 0.1, 0.34, 0x2b2622, 0.15, 0.05, 0.62); gb.box(0.72, 0.03, 0.26, 0xb5302a, 0.15, 0.11, 0.62); for (let k = 0; k < 5; k++) gb.cyl(0.04, 0.04, 0.02, 0xf2c14e, -0.1 + k * 0.12, 0.13, 0.58 + (k % 2) * 0.06, 8); gb.cyl(0.025, 0.025, 1.3, 0x555555, -0.7, 0.65, 0.2, 6); CITY.merge(gb, m); addSignQuad(m, -0.7, 1.35, 0.23, 0.95, 0.32, 0, signCell('街頭藝人', '#2b2622', '#ffd27a', false, '歡迎點歌')); COLLIDERS.push({ d: sl.dir, r: 0.45 }); }
  { const sl = slot('E', 75.3, 1, 2.12), m = matFrom(sl.dir, sl.fwd, 0), gb = new GB(); gb.box(0.9, 0.6, 0.6, 0x9b6a45, 0, 0.5, 0); for (let k = 0; k < 9; k++) gb.sph(0.07, 0xfffbe8, -0.3 + (k % 3) * 0.3, 0.86, -0.15 + Math.floor(k / 3) * 0.15, 1, 1.4, 1, 6); for (const x of [-0.35, 0.35]) gb.cyl(0.18, 0.18, 0.05, 0x333333, x, 0.18, 0.32, 10, 0, 0, Math.PI / 2); CITY.merge(gb, m); propBox(m, 0.45, 0.32); }
  { const sl = slot('E', -69, -1, 2.0), m = matFrom(sl.dir, sl.fwd, 0), gb = new GB(); gb.box(0.6, 0.35, 0.45, 0x6b4a3a, 0, 0.18, 0.55); gb.box(0.3, 0.1, 0.2, 0x2b2622, 0, 0.4, 0.55); CITY.merge(gb, m); propBox(m, 0.3, 0.23, 0, 0.55); }
  // 散落各處的「紙本股票憑證」
  for (const [rd, s0, sd, off] of [['M', 77, 1, 2.4], ['M', -11, -1, 9.0], ['M', 15, 1, 4.6], ['M', PS + 2.6, 1, 6.2], ['E', 79, -1, 3.9]]) EGG_CERT_POS.push(slot(rd, s0, sd, off).dir);
  // ---- 填滿其餘的透天厝 ----
  for (const road of ['E', 'M']) for (const side of [-1, 1]) {
    let s = -Math.PI * R + 8.5;
    const end = Math.PI * R - 8.5;
    while (s < end) {
      const w = rr(4, 5.2);
      const a = s, b = s + w;
      const blocked = Math.abs(a + w / 2) < 8 || used.some(u => u.road === road && u.side === side && b > u.a && a < u.b);
      if (!blocked) { const fl = 2 + (rnd() * 4 | 0), hsign = rnd() < 0.35 ? SHOP_TXT[rnd() * SHOP_TXT.length | 0] : null; placeBuilding(road, s + w / 2, side, w, fl, { hsign, d: fitDepth(road, s + w / 2, side, w, fl) }); }
      s += blocked ? 0.6 : w;
    }
  }
  // ---- 後面的街廓（遠景大樓） ----
  const fill = [];
  for (let i = 0; i < 2500 && fill.length < 90; i++) {
    const d = new V3(rr(-1, 1), rr(-1, 1), rr(-1, 1)).normalize();
    const rd = roadDist(d); if (rd < 15 || fill.some(f => angDist(f, d) < 6.5)) continue;
    fill.push(d);
    const f = new V3(rr(-1, 1), rr(-1, 1), rr(-1, 1)); tangentize(f, d);
    const gb = new GB(), gl = new GB(), w = rr(4, 6.5) * 0.95, dd = rr(4, 6.5) * 0.95, h = rr(6, 18) * (rd > 22 ? 1.2 : 1);
    const col = [0xd8d2c0, 0xc9c2b2, 0xbfc9cc, 0xe0d6c2, 0xb7aa96][rnd() * 5 | 0];
    gb.box(w, h, dd, col, 0, h / 2, 0);
    for (let y = 2; y < h - 1; y += 2.6) for (const s2 of [-1, 1]) gl.box(w * 0.8, 0.7, 0.04, WINGLOW, 0, y, s2 * (dd / 2 + 0.02));
    gb.box(w * 0.4, 1.2, dd * 0.4, 0xd9dcde, 0, h + 0.6, 0);
    const m = matFrom(d, f, 0); CITY.merge(gb, m); CITYGL.merge(gl, m); SOLID.push(addSolid(m, { hw: w / 2, z0: -dd / 2, z1: dd / 2, y1: h }));
  }
  // ---- 路燈與行道樹 ----
  for (const road of ['E', 'M']) for (const side of [-1, 1]) for (let s = -Math.PI * R + 9; s < Math.PI * R - 9; s += 9) {
    if (Math.abs(s) < 8) continue;
    LAMPS.push(slot(road, s, side, 1.55).dir);
    const sl = slot(road, s, side, 1.86), gl = new GB(), gb = mLamp(gl); CITY.merge(gb, matFrom(sl.dir, tangentize(roadPoint(road, s + 0.1).sub(roadPoint(road, s)), sl.dir).applyAxisAngle(sl.dir, side * Math.PI / 2), 0)); CITYGL.merge(gl, matFrom(sl.dir, tangentize(roadPoint(road, s + 0.1).sub(roadPoint(road, s)), sl.dir).applyAxisAngle(sl.dir, side * Math.PI / 2), 0));
    COLLIDERS.push({ d: sl.dir, r: 0.07 });
  }
  // ---- 街道小物：公用電話亭、郵筒、公車站牌 ----
  for (const [rd, s0, sd] of [['E', -6.5, 1], ['M', 21, -1], ['E', 36, 1], ['M', -16, 1]]) { const sl = slot(rd, s0, sd, 2.14), m = matFrom(sl.dir, sl.fwd, 0), gb = new GB(); gb.box(0.72, 2.0, 0.72, 0xe8742b, 0, 1.0, 0); for (const sx of [-1, 1]) gb.box(0.04, 1.2, 0.6, 0xbfe3ef, sx * 0.37, 1.15, 0); gb.box(0.6, 1.2, 0.04, 0xbfe3ef, 0, 1.15, 0.37); gb.box(0.8, 0.1, 0.8, 0x2b2622, 0, 2.05, 0); CITY.merge(gb, m); addSignQuad(m, 0, 1.85, 0.38, 0.5, 0.16, 0, signCell('電話', '#e8742b', '#ffffff', false)); propBox(m, 0.36, 0.36); }
  for (const [rd, s0, sd] of [['E', -19, -1], ['M', 6, -1]]) { const sl = slot(rd, s0, sd, 2.0), m = matFrom(sl.dir, sl.fwd, 0), gb = new GB(); gb.box(0.42, 0.95, 0.38, 0x2e7d4f, -0.25, 0.48, 0); gb.box(0.42, 0.95, 0.38, 0xc8402f, 0.25, 0.48, 0); gb.box(0.95, 0.06, 0.45, 0x2b2622, 0, 0.98, 0); CITY.merge(gb, m); propBox(m, 0.47, 0.22); }
  for (const [rd, s0, sd] of [['M', 44, 1], ['E', -40, 1], ['E', 58, -1]]) { const sl = slot(rd, s0, sd, 1.88), m = matFrom(sl.dir, sl.fwd, 0), gb = new GB(); gb.cyl(0.04, 0.04, 2.3, 0x666666, 0, 1.15, 0, 6); gb.box(0.55, 0.42, 0.04, 0x1f4f9a, 0, 2.2, 0.02); CITY.merge(gb, m); addSignQuad(m, 0, 2.2, 0.05, 0.5, 0.16, 0, signCell('公車站', '#1f4f9a', '#ffffff', false)); COLLIDERS.push({ d: sl.dir, r: 0.08 }); }
  // 冒煙的小吃攤：市場和居酒屋門口
  for (const [rd, s0, sd, night] of [['E', 26.5, -1, false], ['E', 30, -1, false], ['E', 43.3, -1, true]]) { const sl = slot(rd, s0, sd, 3.0); STEAM.push({ dir: sl.dir, night, pts: null }); foodCart(sl, night); }
  buildEdges();
  // ---- 合併 ----
  const cm = CITY.mesh(true); scene.add(cm); const gm = new THREE.Mesh(CITYGL.geometry(), GLOW); scene.add(gm);
  if (NEONGB.L.length) scene.add(new THREE.Mesh(NEONGB.geometry(), NEON_MAT));
  buildSteam();
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(SIGNS.pos, 3)); sg.setAttribute('uv', new THREE.Float32BufferAttribute(SIGNS.uv, 2)); sg.computeVertexNormals();
  const at = new THREE.CanvasTexture(ATLAS.c); at.anisotropy = 4; SIGN_MAT.map = at; scene.add(new THREE.Mesh(sg, SIGN_MAT));
}

/* ---------- 證券行報價看板（每跳一次就重畫） ---------- */
function makeBoard() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 400; const tex = new THREE.CanvasTexture(c); tex.anisotropy = 4;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(7.4, 2.9), new THREE.MeshBasicMaterial({ map: tex }));
  const frame = new GB(); frame.box(7.8, 3.3, 0.2, 0x2b2622, 0, 0, -0.12); const fm = frame.mesh(true); mesh.add(fm);
  return { c, g: c.getContext('2d'), tex, mesh };
}

/* ---------- 車流 ---------- */
const CARS = [];
const RIGHT = { E: -1, M: 1 };
function mCar(kind) {
  const gb = new GB(), gl = new GB();
  if (kind === 'bus') {
    gb.box(1.5, 1.5, 5.2, 0x3f8f5a, 0, 1.0, 0); gb.box(1.52, 0.5, 5.22, 0xf4efe4, 0, 1.55, 0); gl.box(1.54, 0.45, 4.4, WINGLOW, 0, 1.4, -0.2); gb.box(1.3, 0.5, 0.05, 0x2b2622, 0, 1.35, 2.61);
    for (const z of [-1.7, 1.7]) for (const x of [-0.75, 0.75]) gb.cyl(0.3, 0.3, 0.2, 0x222222, x, 0.3, z, 10, 0, 0, Math.PI / 2);
  } else {
    const col = kind === 'taxi' ? 0xf2c14e : [0xf4f4f0, 0x3b5f8a, 0xb03a2e, 0x2b2622, 0x9aa0a0][rnd() * 5 | 0];
    gb.box(1.3, 0.55, 2.8, col, 0, 0.55, 0); gb.box(1.15, 0.5, 1.5, col, 0, 1.05, -0.15); gl.box(1.17, 0.36, 1.3, 0xbfd8e6, 0, 1.05, -0.15);
    if (kind === 'taxi') gb.box(0.5, 0.18, 0.25, 0xffffff, 0, 1.38, -0.15);
    gb.box(0.25, 0.12, 0.05, 0xfff2c0, -0.45, 0.6, 1.41); gb.box(0.25, 0.12, 0.05, 0xfff2c0, 0.45, 0.6, 1.41);
    for (const z of [-0.9, 0.9]) for (const x of [-0.62, 0.62]) gb.cyl(0.27, 0.27, 0.16, 0x222222, x, 0.27, z, 10, 0, 0, Math.PI / 2);
  }
  const g = new THREE.Group(); g.add(gb.mesh(true)); g.add(new THREE.Mesh(gl.geometry(), GLOW)); return g;
}
function buildCars() {
  const kinds = ['taxi', 'car', 'bus', 'car', 'taxi', 'car', 'car', 'taxi'];
  kinds.forEach((k, i) => {
    const road = i % 2 ? 'M' : 'E', dirn = i % 4 < 2 ? 1 : -1, len = k === 'bus' ? 5.2 : 2.8;
    const g = mCar(k); scene.add(g); carLights(g, len, k === 'bus' ? 0.6 : 0.45);
    // 出生點：不在路口裡，也不和同車道的車重疊
    let s = 0;
    for (let t = 0; t < 60; t++) {
      s = rr(-80, 80);
      const p = roadPoint(road, s);
      if (angDist(p, PT_A) < 12 || angDist(p, PT_B) < 12) continue;
      if (CARS.some(o => o.road === road && o.dirn === dirn && Math.abs(o.s - s) < 14)) continue;
      break;
    }
    CARS.push({ g, road, dirn, s, v: k === 'bus' ? 5 : rr(6, 9), sp: 0, len, hw: k === 'bus' ? 0.77 : 0.66 });
  });
}
// 路口一次只讓一條路的車通過（同一條路的雙向車道互不干擾）。車子進入路口前先取得通行權，完全開出路口才釋放
// 車身碰撞：把點 p（單位球上的方向）換到車子的座標，along＝沿行進方向、lat＝左右
const _cd = new V3(), _cr = new V3();
function carLocal(c, p) {
  if (!c.pos || c.pos.dot(p) < 0.5) return null;   // 只算同一面的車：星球背面的車投影過來會剛好重疊，看不到卻會把人推走
  _cd.copy(p).sub(c.pos).multiplyScalar(R); _cr.crossVectors(c.pos, c.fw);
  return { along: _cd.dot(c.fw), lat: _cd.dot(_cr) };
}
// p 是否在某台車的車身內（pad：人物半徑）
function carHit(p, pad = 0.27, movingOnly = false) {
  for (const c of CARS) { if (movingOnly && c.sp < 0.5) continue; const l = carLocal(c, p); if (l && Math.abs(l.along) < c.len / 2 + pad && Math.abs(l.lat) < c.hw + pad) return c; }
  return null;
}
// 保險：人如果落在車身裡（例如被起步的車擦到），推到車身外最近的一邊
function carPushOut(p, pad = 0.27) {
  for (let it = 0; it < 3; it++) {
    const c = carHit(p, pad); if (!c) return p;
    const l = carLocal(c, p), right = new V3().crossVectors(c.pos, c.fw);
    const pa = c.len / 2 + pad - Math.abs(l.along), pl = c.hw + pad - Math.abs(l.lat);
    // 四個方向（前後、左右）各算出剛好離開這台車的位置，選「最近而且不會撞到別台車」的那個
    const cand = [
      [c.fw, Math.sign(l.along || 1) * (pa + 0.02)], [c.fw, -Math.sign(l.along || 1) * (c.len + 2 * pad - pa + 0.02)],
      [right, Math.sign(l.lat || 1) * (pl + 0.02)], [right, -Math.sign(l.lat || 1) * (2 * c.hw + 2 * pad - pl + 0.02)],
    ].sort((a, b) => Math.abs(a[1]) - Math.abs(b[1]));
    let best = null;
    for (const [ax, d] of cand) { const q = p.clone().addScaledVector(ax, d / R).normalize(); if (!carHit(q, pad)) { best = q; break; } }
    p.copy(best || p.clone().addScaledVector(cand[0][0], cand[0][1] / R).normalize());
    if (best) return p;
  }
  return p;
}
const XR = 3.6;   // 路口衝突區半徑：車道半寬 1.75 加上車身半寬與緩衝
const XLOCK = [{ X: PT_A, road: null, cars: new Set() }, { X: PT_B, road: null, cars: new Set() }];
function updateCars(dt, plDir) {
  const L = Math.PI * 2 * R;
  for (const c of CARS) {
    const side = RIGHT[c.road] * c.dirn;
    let want = c.v;
    // 人擋在車頭前方：停下來；擋的是玩家就按喇叭。不會穿過人
    const blockedBy = p => { const l = carLocal(c, p); return l && Math.abs(l.lat) < c.hw + 0.7 && l.along > c.len / 2 - 0.4 && l.along < c.len / 2 + 1.4 + c.sp * 0.6; };   // 只看車頭前方；車身旁的人本來就走不進車身
    const byPlayer = blockedBy(plDir);
    let byPed = false;
    if (!byPlayer && typeof NPCS !== 'undefined') for (const n of NPCS) if (n.walk && n.dir && n.ch && n.ch.root.visible && blockedBy(n.dir)) { byPed = true; break; }
    if (byPlayer || byPed) want = 0;
    if (byPlayer) { c.honk = (c.honk || 0) + dt; if (c.honk > 2 && c.honk - dt <= 2 && typeof sfx === 'function') sfx('horn'); } else c.honk = 0;
    // 跟車：同車道前車的距離，煞車距離隨車速加長
    let gap = Infinity;
    for (const o of CARS) if (o !== c && o.road === c.road && o.dirn === c.dirn) {
      let ds = (o.s - c.s) * c.dirn; ds = ((ds % L) + L) % L;
      gap = Math.min(gap, ds - (c.len + o.len) / 2);
    }
    if (gap < 1.5 + c.sp * 0.6) want = 0;
    // 路口通行權
    const here = roadPoint(c.road, c.s), ahead = roadPoint(c.road, c.s + c.dirn * 0.5);
    for (const lk of XLOCK) {
      const dNow = angDist(here, lk.X), coming = angDist(ahead, lk.X) < dNow;
      if (lk.cars.has(c)) {
        if (!coming && dNow > XR + c.len / 2 + 0.3) { lk.cars.delete(c); if (!lk.cars.size) lk.road = null; }
        continue;
      }
      if (!coming) continue;
      const front = dNow - c.len / 2;
      if (front < XR + 1.2 + c.sp * 0.6) {
        if (lk.road === null || lk.road === c.road) { lk.road = c.road; lk.cars.add(c); }
        else if (front > XR - 0.2) want = 0;   // 已經壓到路口邊就不再急煞，避免卡在路中間
      }
    }
    c.sp = lerp(c.sp, want, 1 - Math.exp(-dt * (want < c.sp ? 6 : 1.5)));
    // 保險：一步之內不准開進前車
    let step = c.sp * dt;
    if (step > gap - 0.2) { step = Math.max(0, gap - 0.2); c.sp = Math.min(c.sp, step / Math.max(dt, 1e-3)); }
    c.s += step * c.dirn; if (c.s > L / 2) c.s -= L; if (c.s < -L / 2) c.s += L;
    const sl = slot(c.road, c.s, side, 0.9), fwd = tangentize(roadPoint(c.road, c.s + c.dirn * 0.1).sub(roadPoint(c.road, c.s)), sl.dir);
    placeOn(c.g, sl.dir, fwd, 0.04); c.pos = sl.dir; c.fw = fwd;
  }
  // 車子移動完再檢查一次：玩家若被車身蓋到，推到車外（不會穿模）
  if (typeof PL !== 'undefined' && plDir === PL.dir && carHit(PL.dir)) {
    const before = PL.dir.clone(); carPushOut(PL.dir);
    const q = new THREE.Quaternion().setFromUnitVectors(before, PL.dir);
    PL.fwd.applyQuaternion(q); PL.camF.applyQuaternion(q); tangentize(PL.fwd, PL.dir); tangentize(PL.camF, PL.dir);
  }
}

/* ---------- 霓虹燈閃爍、小吃攤冒煙 ---------- */
function buildSteam() {
  const tex = canvasTex(64, 64, (g, w, h) => { const gr = g.createRadialGradient(32, 32, 2, 32, 32, 30); gr.addColorStop(0, 'rgba(255,255,255,.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
  for (const st of STEAM) {
    const n = 14, geo = new THREE.BufferGeometry(), pos = new Float32Array(n * 3); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    st.pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.55, map: tex, transparent: true, opacity: 0.55, depthWrite: false })); st.age = [...Array(n)].map((_, k) => k / n * 2.4); scene.add(st.pts);
    const t = tangentize(new V3(0, 1, 0), st.dir); st.t1 = isFinite(t.x) ? t : tangentize(new V3(1, 0, 0), st.dir); st.t2 = new V3().crossVectors(st.dir, st.t1);
  }
}
function updateCityFx(dt) {
  const h = TIME.min / 60, night = GAME.mode !== 'title' && (h < 6.3 || h > 18.2), t = GAME.t;
  NEON_MAT.color.setScalar(night ? 0.82 + 0.18 * Math.sin(t * 9) * (Math.sin(t * 1.3) > 0.85 ? 1 : 0.15) : 0.35);
  for (const st of STEAM) {
    if (!st.pts) continue; const on = GAME.mode === 'ground' && (st.night ? night : !night && PHASE() !== 'night') && angDist(PL.dir, st.dir) < 22; st.pts.visible = on; if (!on) continue;
    const a = st.pts.geometry.attributes.position;
    for (let k = 0; k < st.age.length; k++) {
      st.age[k] = (st.age[k] + dt) % 2.4; const u = st.age[k] / 2.4, sw = Math.sin(k * 7.1 + t) * 0.18 * u;
      const p = st.dir.clone().multiplyScalar(R + 1.5 + u * 1.7).addScaledVector(st.t1, sw + (k % 3 - 1) * 0.12).addScaledVector(st.t2, Math.cos(k * 3.3 + t) * 0.12 * u);
      a.setXYZ(k, p.x, p.y, p.z);
    }
    a.needsUpdate = true; st.pts.material.opacity = 0.5;
  }
}
