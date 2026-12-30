/* =========================================================
   props：街上會動的東西——碰到會滑、會倒、會滾，車子撞到會飛；純粹是場景反應，不跳提示、不算任務
   外形、摩擦、恢復係數取自 NVIDIA SimReady Assets（CC BY 4.0），已減面並改成單色面；
   質量先看官方值，官方值明顯不合理或要裝東西的另外標在 kg，來源寫在 src/simready/asset_manifest.json
   ========================================================= */
const GRAV = 11;                        // 世界比例約 1 單位＝1.1 公尺，重力換算後略微調高，落地比較俐落
const PLAYER_KG = 62, KICK_KG = 12;     // 踢到東西時真正出力的只有腿，不是整個人的重量
const ROLL = { sack: 7, paper: 5, card: 2.6, wood: 2.2, plastic: 2, rubber: 3, glass: 1.5, metal: 1.4 };   // 貼地滾動時的阻力，米袋幾乎不滾、罐子滾最遠
const PROPS = {}, PR = { list: [], tw: [], grp: 0 };

/* ---------- 解開 SimReady 低面數模型：每面一個顏色，折角以外的地方用平滑法線 ---------- */
function b64buf(s) { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u.buffer; }
function propGeo(P, X, C, crease = 0.72) {   // P 頂點、X 索引、C 每面顏色（0–255）
  const T = X.length / 3, fn = new Float32Array(T * 3), adj = Array.from({ length: P.length / 3 }, () => []), a = new V3(), b = new V3(), c = new V3();
  for (let t = 0; t < T; t++) { a.fromArray(P, X[t * 3] * 3); b.fromArray(P, X[t * 3 + 1] * 3).sub(a); c.fromArray(P, X[t * 3 + 2] * 3).sub(a); b.cross(c); b.toArray(fn, t * 3); for (let k = 0; k < 3; k++) adj[X[t * 3 + k]].push(t); }
  const pos = new Float32Array(T * 9), nor = new Float32Array(T * 9), smo = new Float32Array(T * 9), col = new Float32Array(T * 9), n0 = new V3(), n1 = new V3(), hsl = {}, cc = new THREE.Color();
  for (let t = 0; t < T; t++) {
    n0.fromArray(fn, t * 3).normalize(); cc.setRGB(C[t * 3] / 255, C[t * 3 + 1] / 255, C[t * 3 + 2] / 255); cc.getHSL(hsl); cc.setHSL(hsl.h, Math.min(1, hsl.s * 1.25), Math.min(0.94, hsl.l * 1.12 + 0.02));
    for (let k = 0; k < 3; k++) {
      const v = X[t * 3 + k], o = t * 9 + k * 3; a.set(0, 0, 0); b.set(0, 0, 0);
      for (const f of adj[v]) { n1.fromArray(fn, f * 3); b.add(n1); if (n0.dot(c.copy(n1).normalize()) > crease) a.add(n1); }
      pos.set([P[v * 3], P[v * 3 + 1], P[v * 3 + 2]], o); a.normalize().toArray(nor, o); (b.lengthSq() ? b.normalize() : n0).toArray(smo, o); col.set([cc.r, cc.g, cc.b], o);
    }
  }
  const mk = n => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); return g; };
  const geo = mk(nor); geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); return { geo, line: mk(smo) };
}
function srGeo(d, scale) {
  const q = new Int16Array(b64buf(d.p)), X = new Uint16Array(b64buf(d.i)), C = new Uint8Array(b64buf(d.c)), h = d.half * scale / 32767, P = new Float32Array(q.length);
  for (let i = 0; i < q.length; i++) P[i] = q[i] * h;   // 原點在外框中心，當作重心
  return propGeo(P, X, C);
}
function joinGeo(g, gb) {   // 模型裡再放東西（柳丁、青菜），程式產生的部分直接接上去
  const e = gb.geometry(), out = {};
  for (const [k, src] of [['geo', g.geo], ['line', g.line]]) { const G = new THREE.BufferGeometry(); for (const n of k === 'geo' ? ['position', 'normal', 'color'] : ['position', 'normal']) { const a = src.attributes[n].array, b = e.attributes[n].array, m = new Float32Array(a.length + b.length); m.set(a); m.set(b, a.length); G.setAttribute(n, new THREE.BufferAttribute(m, 3)); } out[k] = G; }
  return out;
}
// 道具定義：k＝SimReady 模型、s＝遊戲裡的放大倍率（Q 版人物手比較大，小東西要放大才看得到）
const PDEF = {
  box: { k: 'box', s: 0.86, mat: 'card', crush: 1 }, boxS: { k: 'box', s: 0.62, kg: 0.6, name: '小紙箱', mat: 'card', crush: 1 },
  oranges: { k: 'oranges', s: 1.12, kg: 8, name: '一箱柳丁', mat: 'card', fill: 'orange' },
  crate: { k: 'crate', s: 0.95, mat: 'plastic', fill: 'slat' }, veg: { k: 'crate', s: 0.95, kg: 6, name: '一籃青菜', mat: 'plastic', fill: 'veg' }, bottles: { k: 'crate', s: 0.95, kg: 9, name: '一箱空酒瓶', mat: 'glass', fill: 'bottle' },
  wood: { k: 'wood', s: 1.35, kg: 3, mat: 'wood' }, stool: { k: 'stool', s: 0.72, kg: 3.5, mat: 'wood' }, bench: { k: 'bench', s: 1.12, kg: 4, mat: 'wood' },
  bucket: { k: 'bucket', s: 1.0, kg: 1.6, mat: 'plastic', cyl: 1 }, can: { k: 'can', s: 2.0, kg: 0.05, mat: 'metal', cyl: 1, hand: 1, loose: 1 }, cone: { k: 'cone', s: 1.25, mat: 'rubber', tip: 1 },
  slipper: { k: 'slipper', s: 1.35, kg: 0.25, mat: 'rubber', hand: 1, loose: 1 }, rice: { k: 'rice', s: 0.86, mat: 'sack' }, kaoliang: { k: 'kaoliang', s: 1.35, mat: 'glass', cyl: 1, hand: 1 },
  thermos: { k: 'thermos', s: 1.3, kg: 1.8, mat: 'metal', cyl: 1 }, bento: { k: 'bento', s: 1.35, kg: 0.7, mat: 'card', fill: 'band' },
  news: { name: '一捆報紙', kg: 3, he: [0.24, 0.13, 0.17], mat: 'paper', mu: 0.5, e: 0.12 },
};
function fillProp(kind, [x, y, z], r) {
  const gb = new GB();
  // 塑膠籃的格柵太細，減面後只剩外框，這裡補回橫條和底板
  if (kind === 'slat' || kind === 'veg' || kind === 'bottle') { const c = 0xb9504a, d = 0x9c403b; gb.box(x * 1.9, 0.012, z * 1.9, d, 0, -y * 0.86, 0); for (let k = 0; k < 4; k++) { const h = -y * 0.62 + k * y * 0.4; for (const s of [-1, 1]) { gb.box(0.012, y * 0.24, z * 1.86, k % 2 ? c : 0xc75d56, s * x * 0.93, h, 0); gb.box(x * 1.86, y * 0.24, 0.012, k % 2 ? c : 0xc75d56, 0, h, s * z * 0.95); } } }
  if (kind === 'orange') for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) gb.sph(z * 0.27, [0xf28c28, 0xf5a03a, 0xe87d1c][(i + j) % 3], (j - 1) * x * 0.56, y * 0.42 + r() * 0.03, (i - 1.5) * z * 0.44, 1, 0.95, 1, 8);
  if (kind === 'veg') for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { const a = (i + j) % 3; gb.sph(0.1, [0x5e9a52, 0x8fbf6a, 0xe9e4c8][a], (j - 1) * x * 0.55, y * 0.75, (i - 1.5) * z * 0.45, a === 2 ? 0.7 : 1.15, a === 2 ? 0.7 : 0.8, a === 2 ? 1.5 : 1.15, 8); }
  if (kind === 'bottle') for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { const px = (j - 1) * x * 0.55, pz = (i - 1.5) * z * 0.45, c = [0x5a3b22, 0x3f6b45][(i * 3 + j) % 2]; gb.cyl(0.05, 0.05, 0.2, c, px, y * 0.4, pz, 8); gb.cyl(0.02, 0.04, 0.12, c, px, y * 0.4 + 0.15, pz, 8); }
  if (kind === 'band') { gb.box(0.02, 0.012, z * 2.04, 0xc8402f, 0, y + 0.004, 0); gb.box(x * 1.2, 0.02, 0.05, 0xd9b27a, 0, y + 0.012, z * 0.2); }
  return gb;
}
function buildPropTypes() {
  const r = mulberry32(551);
  for (const t in PDEF) {
    const d = PDEF[t], sr = d.k && SR_PACK[d.k], o = PROPS[t] = Object.assign({ mu: 0.4, e: 0.2 }, d);
    if (sr) { o.name = d.name || sr.name; o.kg = d.kg || sr.kg; o.mu = sr.mu; o.e = Math.min(0.45, sr.e); o.he = sr.size.map(v => v / 2 * d.s); let g = srGeo(sr, d.s); if (d.fill) g = joinGeo(g, fillProp(d.fill, o.he, r)); Object.assign(o, g); }
    else {
      const gb = new GB(), [x, y, z] = d.he;
      { for (let k = 0; k < 5; k++) gb.box(x * 2 - (k % 2) * 0.02, y * 0.37, z * 2 - (k % 3) * 0.015, k % 2 ? 0xe9e2cf : 0xf6f1e2, 0, -y + y * 0.4 * (k + 0.5), 0); gb.box(x * 1.5, 0.006, 0.05, 0x3a3630, 0, y + 0.002, -z * 0.6); for (let k = 0; k < 3; k++) gb.box(x * 1.5, 0.005, 0.016, 0x8d877a, 0, y + 0.002, -z * 0.2 + k * 0.06); gb.box(0.025, y * 2.06, z * 2.05, 0xc8402f, x * 0.35, 0, 0); gb.box(x * 2.05, y * 2.06, 0.025, 0xc8402f, 0, 0, z * 0.1); }
      const g = gb.geometry(); o.geo = g; o.line = g;
    }
    const [x, y, z] = o.he; o.pts = [];
    if (o.cyl) for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; for (const s of [-1, 1]) o.pts.push(new V3(Math.cos(a) * x, s * y, Math.sin(a) * z)); }
    else if (o.tip) { for (const a of [-1, 1]) for (const b of [-1, 1]) o.pts.push(new V3(a * x, -y, b * z)); for (let k = 0; k < 4; k++) o.pts.push(new V3(Math.cos(k * 1.57) * x * 0.16, y, Math.sin(k * 1.57) * z * 0.16)); }
    else for (const a of [-1, 1]) for (const s of [-1, 1]) for (const b of [-1, 1]) o.pts.push(new V3(a * x, s * y, b * z));
  }
}

/* ---------- 剛體 ---------- */
const _b1 = new V3(), _b2 = new V3(), _b3 = new V3(), _b4 = new V3(), _b5 = new V3(), _bq = new THREE.Quaternion(), _bn = new V3();
class Body {
  constructor(type) {
    const D = this.D = PROPS[type]; this.type = type; this.m = D.kg; const im = this.im = 1 / Math.max(0.25, D.kg), [x, y, z] = D.he;   // 太輕的東西給一個下限，不然數值會飛掉
    this.iI = new V3(3 * im / (y * y + z * z), 3 * im / (x * x + z * z), 3 * im / (x * x + y * y)); this.r = Math.hypot(x, z) * 0.85;
    this.pos = new V3(); this.q = new THREE.Quaternion(); this.v = new V3(); this.w = new V3(); this.up = new V3(); this.sleep = true; this.st = 0; this.hit = 0; this.gt = -9;
    const m = this.mesh = new THREE.Mesh(D.geo, TOON_VC); m.castShadow = m.receiveShadow = true; m.add(new THREE.Mesh(D.line, OUTLINE_THIN)); m.visible = false; scene.add(m); PR.list.push(this);
  }
  get dir() { return this.up.copy(this.pos).normalize(); }
  put(dir, yaw = 0, lift = 0) {
    const d = dir.clone().normalize(), f = tangentize(Math.abs(d.y) > 0.9 ? new V3(1, 0, 0) : new V3(0, 1, 0), d).applyAxisAngle(d, yaw);
    matFrom(d, f, groundH(d) + this.D.he[1] + lift).decompose(this.pos, this.q, _s); this.v.set(0, 0, 0); this.w.set(0, 0, 0); this.sleep = true; this.sync(); return this;
  }
  home() { this.h0 = { p: this.pos.clone(), q: this.q.clone() }; return this; }
  reset() { if (this.temp) return this.remove(); if (this.held || !this.h0) return; this.pos.copy(this.h0.p); this.q.copy(this.h0.q); this.v.set(0, 0, 0); this.w.set(0, 0, 0); this.sleep = true; this.flat = false; this.mesh.scale.set(1, 1, 1); this.moved = false; this.sync(); }
  remove() { if (this.mesh.parent) this.mesh.parent.remove(this.mesh); const i = PR.list.indexOf(this); if (i >= 0) PR.list.splice(i, 1); }
  sync() { this.mesh.position.copy(this.pos); this.mesh.quaternion.copy(this.q); }
  upness() { return _b1.set(0, 1, 0).applyQuaternion(this.q).dot(_b2.copy(this.pos).normalize()); }
  get toppled() { return !this.D.loose && this.upness() < 0.8; }
  wake() { if (!this.sleep) return; this.sleep = false; this.st = 0; this.moved = true; if (this.grp) for (const o of PR.list) if (o.grp === this.grp && o.sleep && !o.held) o.wake(); }
  iMul(v) { _bq.copy(this.q).conjugate(); return v.applyQuaternion(_bq).multiply(this.iI).applyQuaternion(this.q); }
  impulse(j, r) { this.v.addScaledVector(j, this.im); this.w.add(this.iMul(_b5.crossVectors(r, j))); }
  ext(n) { _bq.copy(this.q).conjugate(); const l = _b5.copy(n).applyQuaternion(_bq), h = this.D.he; return Math.min(h[0] / Math.max(1e-4, Math.abs(l.x)), h[1] / Math.max(1e-4, Math.abs(l.y)), h[2] / Math.max(1e-4, Math.abs(l.z))); }
  step(dt) {
    const n = Math.max(1, Math.ceil(dt / 0.009)), h = dt / n, D = this.D, gh = groundH(this.dir), flat = this.flat ? 0.4 : 1; let hit = 0, touch = 0;
    for (let s = 0; s < n; s++) {
      const up = _bn.copy(this.pos).normalize(); this.v.addScaledVector(up, -GRAV * h); this.pos.addScaledVector(this.v, h);
      const wl = this.w.length(); if (wl > 1e-4) { _bq.setFromAxisAngle(_b1.copy(this.w).divideScalar(wl), Math.min(wl, 30) * h); this.q.premultiply(_bq).normalize(); }
      let deep = 0; touch = 0;
      for (const p of D.pts) {
        const r = _b2.set(p.x, p.y * flat, p.z).applyQuaternion(this.q), pen = R + gh - _b3.copy(this.pos).add(r).length(); if (pen < 0) continue; deep = Math.max(deep, pen); touch++;
        const vp = _b3.crossVectors(this.w, r).add(this.v), vn = vp.dot(up); if (vn > 0) continue; hit = Math.max(hit, -vn);
        const kn = this.im + this.iMul(_b4.crossVectors(r, up)).cross(r).dot(up), jn = -(1 + (vn < -1.1 ? D.e : 0)) * vn / kn; this.impulse(_b4.copy(up).multiplyScalar(jn), r);
        const vt = _b3.crossVectors(this.w, r).add(this.v); vt.addScaledVector(up, -vt.dot(up)); const l = vt.length(); if (l < 1e-4) continue; vt.divideScalar(l);
        const kt = this.im + this.iMul(_b4.crossVectors(r, vt)).cross(r).dot(vt); this.impulse(_b4.copy(vt).multiplyScalar(-Math.min(D.mu * jn, l / kt)), r);
      }
      if (deep > 0.002) this.pos.addScaledVector(up, (deep - 0.002) * 0.5);
      this.w.multiplyScalar(1 - Math.min(0.5, (touch ? ROLL[D.mat] : 0.3) * h)); this.v.multiplyScalar(1 - (touch ? 0.55 : 0.1) * h);
      if (touch > 1 && this.v.lengthSq() < 0.12 && this.w.lengthSq() < 1.2) { this.v.multiplyScalar(1 - 7 * h); this.w.multiplyScalar(1 - 9 * h); }   // 快停下來時不要一直抖
    }
    this.hit = hit; if (hit > 1.6 && GAME.t - this.gt > 0.12) { this.gt = GAME.t; thud(D.mat, clamp((hit - 1) / 6, 0.12, 1), this.pos); if (this.onHit) this.onHit(hit); }
    this.confine();
    if (this.v.lengthSq() < 0.03 && this.w.lengthSq() < 0.22 && touch >= 2) { this.st += dt; if (this.st > 0.35) { this.sleep = true; this.v.set(0, 0, 0); this.w.set(0, 0, 0); if (this.onRest) this.onRest(); } } else this.st = 0;
    this.sync();
  }
  // 牆、柱子、路燈
  confine() {
    const d = this.dir, aE = latOf(d, 'E'), aM = latOf(d, 'M'), rd = Math.abs(aE) < Math.abs(aM) ? 'E' : 'M', a = rd === 'E' ? aE : aM, lim = 4.3;
    if (Math.abs(a) > lim && !OPEN.some(o => angDist(d, o.d) < o.r)) { const nr = ROADS[rd].n, sg = Math.sign(a); this.pos.addScaledVector(nr, -sg * (Math.abs(a) - lim)); const vn = this.v.dot(nr) * sg; if (vn > 0) { this.v.addScaledVector(nr, -sg * vn * (1 + this.D.e)); if (vn > 2) thud(this.D.mat, 0.4, this.pos); } }
    for (const c of COLLIDERS) { const rr = c.r + this.r * 0.75; if (_b1.copy(c.d).sub(d).lengthSq() > (rr / R) ** 2) continue; const n = tangentize(_b1.negate(), d), g = rr - angDist(d, c.d); this.pos.addScaledVector(n, g); const vn = this.v.dot(n); if (vn < 0) this.v.addScaledVector(n, -vn * (1 + this.D.e)); }
  }
}
function collidePair(a, b) {
  const n = _b1.copy(b.pos).sub(a.pos), d = n.length(); if (d > a.r + b.r + 0.4 || d < 1e-4) return; n.divideScalar(d);
  const o = a.ext(n) + b.ext(_b2.copy(n).negate()) - d; if (o <= 0.004) return;
  const rv = _b3.copy(a.v).sub(b.v), vn = rv.dot(n); if (b.sleep) { if (vn < 0.25 && o < 0.03) return; b.wake(); }
  const s = a.im + b.im; a.pos.addScaledVector(n, -o * 0.4 * a.im / s); b.pos.addScaledVector(n, o * 0.4 * b.im / s);
  if (vn > 0) {
    const j = (1 + (vn > 1 ? 0.2 : 0)) * vn / s; a.v.addScaledVector(n, -j * a.im); b.v.addScaledVector(n, j * b.im);
    rv.addScaledVector(n, -vn).multiplyScalar(0.25 / s); a.v.addScaledVector(rv, -a.im); b.v.addScaledVector(rv, b.im);   // 接觸面的摩擦
    b.w.addScaledVector(_b4.crossVectors(n, rv), 2 * b.im); if (vn > 1.8 && GAME.t - b.gt > 0.15) { b.gt = GAME.t; thud(b.D.mat, clamp(vn / 7, 0.15, 0.8), b.pos); }
  }
}

/* ---------- 擺設：主要場所有自己的東西，其他店家門口隨機放一些 ---------- */
// [路, s, 側, 離路中心, 種類, 轉角, 疊在第幾層, 疊的群組]
const PROP_SPOTS = [
  // 市場
  ['E', 23.6, -1, 2.9, 'veg', 0.1, 0, 'm1'], ['E', 23.6, -1, 2.9, 'crate', 0.25, 1, 'm1'], ['E', 24.7, -1, 2.9, 'oranges', 1.5], ['E', 31.6, -1, 2.9, 'oranges', 1.7, 0, 'm2'], ['E', 31.6, -1, 2.9, 'oranges', 1.5, 1, 'm2'], ['E', 32.5, -1, 2.9, 'rice', 0.3], ['E', 33.1, -1, 2.9, 'rice', -0.4], ['E', 28.9, -1, 3.8, 'bucket', 0], ['E', 27.9, -1, 2.9, 'veg', 1.5],
  // 證券行前、報攤、日報社
  ['E', 7.1, -1, 2.9, 'news', 0.2, 0, 'k1'], ['E', 7.1, -1, 2.9, 'news', 0.05, 1, 'k1'], ['E', 7.1, -1, 2.9, 'news', 0.35, 2, 'k1'], ['E', 9.4, 1, 2.2, 'can', 0.4], ['E', 13.6, 1, 2.15, 'can', 2], ['E', -8.6, -1, 2.9, 'news', 1.2, 0, 'p1'], ['E', -8.6, -1, 2.9, 'news', 1.4, 1, 'p1'], ['E', -13.6, -1, 3.75, 'box', 0.2],
  // 檳榔攤旁、茶藝館、居酒屋
  ['E', 17.7, -1, 3.2, 'stool', 0.3], ['E', 26, 1, 3.4, 'stool', 0], ['E', 26.9, 1, 3.6, 'bench', 1.57], ['E', 41.6, -1, 3.5, 'stool', 0.5], ['E', 48.4, -1, 2.9, 'bottles', 1.5, 0, 'z1'], ['E', 48.4, -1, 2.9, 'bottles', 1.62, 1, 'z1'], ['E', 48.4, -1, 2.9, 'crate', 1.45, 2, 'z1'], ['E', 47.75, -1, 3.35, 'kaoliang', 0],
  // 航運、營造、車行、車站、廟、公園、家
  ['E', 43.9, 1, 2.9, 'box', 0.1, 0, 's1'], ['E', 43.9, 1, 2.9, 'box', 0.35, 1, 's1'], ['E', 43.9, 1, 2.9, 'boxS', -0.2, 2, 's1'], ['E', 44.75, 1, 2.9, 'wood', 0.6], ['E', 48.2, 1, 2.9, 'box', 1.4],
  ['E', -42.6, -1, 2.5, 'cone', 0], ['E', -44.2, -1, 2.35, 'cone', 0.2], ['E', -49.4, -1, 2.4, 'cone', 0], ['E', -49.2, -1, 3.7, 'wood', 0.2, 0, 'b1'], ['E', -49.2, -1, 3.7, 'wood', 0.05, 1, 'b1'], ['E', -43.2, -1, 3.7, 'bucket', 0],
  ['M', 28.2, -1, 3.6, 'stool', 0.2], ['M', 32, -1, 3.65, 'thermos', 0], ['M', 32.4, -1, 2.2, 'can', 1], ['M', 65.4, 1, 3.7, 'box', 0.4, 0, 't1'], ['M', 65.4, 1, 3.7, 'boxS', 0.1, 1, 't1'], ['M', 74.6, 1, 3.6, 'bench', 1.57], ['M', 10.2, 1, 3.4, 'bench', 1.57], ['M', 15.9, 1, 3.6, 'oranges', 1.4],
  ['M', -15.4, -1, 5.9, 'stool', 0.1], ['M', -11.2, -1, 3.2, 'can', 0.6], ['M', -14.2, -1, 3.3, 'can', 2.6], ['E', 60.1, -1, 3.6, 'slipper', 0.2], ['E', 60.35, -1, 3.65, 'slipper', 0.05], ['E', 59.6, -1, 3.75, 'bucket', 0], ['E', -66.8, -1, 3.4, 'stool', 0],
];
function buildProps() {
  buildPropTypes(); const top = {}, shift = {};
  // 預定的位置被機車或柱子占住，就沿著街往旁邊挪一點（疊在一起的跟著一起挪）
  const fit = (rd, s, sd, off, r) => { for (const ds of [0, 0.3, -0.3, 0.6, -0.6, 0.9, -0.9, 1.25, -1.25, 1.6, -1.6, 2, -2]) { const d = slot(rd, s + ds, sd, off).dir; if (!COLLIDERS.some(c => angDist(c.d, d) < c.r + r * 0.85) && !PR.list.some(o => angDist(o.dir, d) < o.r + r * 0.7)) return ds; } return null; };
  const add = ([rd, s, sd, off, t, yaw = 0, lv = 0, g = null]) => {
    if (!lv || !(g in shift)) { const ds = fit(rd, s, sd, off, Math.hypot(PROPS[t].he[0], PROPS[t].he[2]) * (PROPS[t].loose ? 0.4 : 0.85)); if (g) shift[g] = ds; if (ds == null) return null; s += ds; } else { if (shift[g] == null) return null; s += shift[g]; }
    const b = new Body(t), sl = slot(rd, s, sd, off); b.put(sl.dir, yaw, lv ? top[g] || 0 : 0); if (g) { b.grp = g; top[g] = (lv ? top[g] : 0) + PROPS[t].he[1] * 2 + 0.004; }
    b.home(); return b;
  };
  PROP_SPOTS.forEach(add);
  // 其他店家門口：用自己的亂數，不影響原本城市的長相
  const r = mulberry32(8807), taken = PROP_SPOTS.map(p => slot(p[0], p[1], p[2], p[3]).dir), doors = Object.keys(ROOMS).map(roomDoorDir).filter(Boolean), sets = [['box', 'boxS'], ['stool'], ['crate', 'crate'], ['bucket'], ['can'], ['wood'], ['bench'], ['box'], ['rice'], ['can'], ['oranges'], ['bottles', 'crate']]; let k = 0;
  for (const rd of ['E', 'M']) for (const sd of [-1, 1]) for (let s = -72; s < 72; s += 7 + r() * 6) {
    const set = sets[k++ % sets.length], off = set[0] === 'can' ? 2.2 + r() * 0.6 : 3.62 + r() * 0.16, d = slot(rd, s, sd, off).dir;
    if (Math.abs(s) < 9 || taken.some(t => angDist(t, d) < 2.2) || doors.some(t => angDist(t, d) < 2.4) || COLLIDERS.some(c => angDist(c.d, d) < c.r + 0.55) || NPCS.some(n => !n.walk && angDist(n.dir, d) < 1.3) || OPEN.slice(2).some(o => angDist(o.d, d) < o.r)) continue;
    const g = set.length > 1 ? 'r' + k : null; set.forEach((t, i) => add([rd, s, sd, off, t, r() * 0.5 - 0.25, i, g]));
  }
}

/* ---------- 撞到的聲音：依材質 ---------- */
function thud(mat, v, pos) {
  if (!AU.ctx || !S.sfx || (pos && GAME.mode === 'ground' && _b5.copy(pos).normalize().distanceTo(PL.dir) * R > 16)) return; const t = AU.ctx.currentTime;
  if (mat === 'card' || mat === 'paper' || mat === 'sack') noiseHit(t, 0.1 + v * 0.08, mat === 'sack' ? 260 : 520, 0.5 * v);
  else if (mat === 'wood') { noiseHit(t, 0.07, 900, 0.35 * v); tone(190, t, 0.09, 'triangle', 0.16 * v, AU.sfx, 120); }
  else if (mat === 'plastic') { noiseHit(t, 0.08, 1300, 0.3 * v, 'bandpass'); tone(330, t, 0.07, 'triangle', 0.1 * v, AU.sfx, 240); }
  else if (mat === 'metal') { tone(1150, t, 0.16, 'triangle', 0.08 * v); tone(1870, t, 0.12, 'sine', 0.06 * v); noiseHit(t, 0.03, 4000, 0.2 * v, 'highpass'); }
  else if (mat === 'glass') { tone(2350, t, 0.2, 'sine', 0.07 * v); tone(3140, t + 0.02, 0.16, 'sine', 0.05 * v); noiseHit(t, 0.03, 5000, 0.18 * v, 'highpass'); }
  else noiseHit(t, 0.09, 340, 0.4 * v);
}

/* ---------- 人、車、路人碰到東西 ---------- */
const SHAKE = { t: 0, a: 0 };
function shake(a) { if (a > SHAKE.a * Math.max(0, SHAKE.t)) { SHAKE.a = a; SHAKE.t = 1; } }
function shakeCamera(dt) { if (SHAKE.t <= 0 || GAME.mode !== 'ground') return; SHAKE.t -= dt * 3.5; const k = SHAKE.a * Math.max(0, SHAKE.t), t = GAME.t * 47; camera.position.addScaledVector(camera.up, Math.sin(t) * k); camera.rotateZ(Math.sin(t * 1.3) * k * 0.12); }
function movePL(nd) { const q = new THREE.Quaternion().setFromUnitVectors(PL.dir, nd); PL.dir.copy(nd); PL.fwd.applyQuaternion(q); PL.camF.applyQuaternion(q); tangentize(PL.fwd, PL.dir); tangentize(PL.camF, PL.dir); }
function playerVsProp(b) {
  const P = _b1.copy(PL.dir).multiplyScalar(R + clamp(b.pos.length() - R + b.D.he[1] * 0.35, 0.14, 1.15)); _bq.copy(b.q).conjugate();
  const l = _b2.copy(P).sub(b.pos).applyQuaternion(_bq), h = b.D.he, c = _b3.set(clamp(l.x, -h[0], h[0]), clamp(l.y, -h[1], h[1]), clamp(l.z, -h[2], h[2])), inside = c.distanceToSquared(l) < 1e-8;
  const cw = c.applyQuaternion(b.q), n = _bn.copy(P).sub(b.pos).sub(inside ? _b4.set(0, 0, 0) : cw); tangentize(n, PL.dir); if (!isFinite(n.x)) return;
  const gap = inside ? -0.1 : _b4.copy(P).sub(b.pos).sub(cw).length(), pen = 0.3 - gap; if (pen <= 0) return;
  const r = cw.clone(), nn = n.clone(), vb = new V3().crossVectors(b.w, r).add(b.v), cl = vb.sub(PL.vel).dot(nn);
  if (cl > 0.15) {
    b.wake(); const run = clamp((cl - 5) / 3, 0, 1), j = cl * lerp(0.62, 1.05, run) / (1 / KICK_KG + b.im + 0.5 * b.im), lift = (0.03 + 0.2 * run) * clamp(1 - b.m / 8, 0, 1);   // 走過去是推，跑過去才是踢
    b.impulse(nn.clone().multiplyScalar(-j).addScaledVector(PL.dir, j * lift), r); PL.speed *= 1 - clamp(b.m / 26, 0, 0.8);
    if (cl > 2.2 && GAME.t - b.gt > 0.15) { b.gt = GAME.t; thud(b.D.mat, clamp(cl / 9, 0.15, 0.8), b.pos); if (b.m > 2) shake(0.02); propScold(b, cl); }
  }
  const sh = clamp(KICK_KG * 2 / (KICK_KG * 2 + b.m * 3), 0.25, 1); b.pos.addScaledVector(nn, -pen * sh); if (!b.sleep) b.sync(); else if (pen > 0.03) b.wake();
  if (sh < 1) { const nd = PL.dir.clone().addScaledVector(nn, pen * (1 - sh) / R).normalize(); if (walkable(nd) && !carHit(nd)) movePL(nd); }
}
function carVsProp(c, b) {
  const l = carLocal(c, b.dir); if (!l || Math.abs(l.along) > c.len / 2 + b.r || Math.abs(l.lat) > c.hw + b.r * 0.8 || (b.ct || -9) > GAME.t - 0.35) return; b.ct = GAME.t; b.wake();
  const right = new V3().crossVectors(c.pos, c.fw), k = clamp(1.15 - b.m / 60, 0.5, 1.15), up = b.dir.clone();
  b.v.copy(c.fw).multiplyScalar(c.sp * k + 0.6).addScaledVector(right, (Math.sign(l.lat) || 1) * (0.8 + Math.random() * 1.6)).addScaledVector(up, 1 + Math.random() * 1.6); b.w.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(9);
  thud(b.D.mat, 0.9, b.pos); if (b.D.crush && c.sp > 3 && !b.flat) { b.flat = true; b.mesh.scale.y = 0.4; } if (b.onHit) b.onHit(7);
}
function streetPhysics(dt) {
  PL.vel = PL.vel || new V3(); if (PL.last && dt > 0) { PL.vel.copy(PL.dir).sub(PL.last).multiplyScalar(R / dt); if (PL.vel.length() > 12) PL.vel.setLength(0); } PL.last = (PL.last || new V3()).copy(PL.dir);
  PL.real = PL.vel.length(); const near = [], aw = [];
  for (const b of PR.list) { if (b.held) continue; const d = _b1.copy(b.pos).normalize().distanceTo(PL.dir) * R; b.pd = d; b.mesh.visible = d < (POWER ? 20 : 30); if (d < 1.7) near.push(b); if (!b.sleep) { if (d > 45) { b.sleep = true; continue; } aw.push(b); } }
  for (const b of near) if (!b.tw) playerVsProp(b);
  for (const c of CARS) if (c.sp > 0.8 && c.pos) for (const b of PR.list) if (!b.held && b.pd < 40 && _b1.copy(b.pos).normalize().distanceTo(c.pos) * R < c.len / 2 + 1) carVsProp(c, b);
  for (const n of NPCS) if (n.walk && n.ch.root.visible && n.ch.speed > 0.1) for (const b of PR.list) if (!b.held && b.m < 5 && b.pd < 30 && _b1.copy(b.pos).normalize().distanceTo(n.dir) * R < 0.3 + b.r * 0.7) { const t = tangentize(b.dir.clone().sub(n.dir), n.dir); if (isFinite(t.x) && b.v.length() < 0.6) { b.wake(); b.v.addScaledVector(t, b.D.loose ? 1.6 : 0.7); } }
  for (const b of PR.list) if (!b.sleep && !b.held && !b.tw) b.step(dt);
  for (const a of aw) for (const b of PR.list) if (a !== b && !b.held && !a.held && !b.tw && !a.tw && (b.sleep || PR.list.indexOf(b) > PR.list.indexOf(a))) collidePair(a, b);
  for (let i = PR.tw.length - 1; i >= 0; i--) { const w = PR.tw[i]; w.t += dt / w.d; if (w.fn(Math.min(1, w.t)) === false || w.t >= 1) { PR.tw.splice(i, 1); w.res(); } }
}
const tween = (d, fn) => new Promise(res => PR.tw.push({ t: 0, d, fn, res }));
// 店家對亂踢東西的反應
const SCOLD = { stool: '欸，板凳是給人坐的，不是給人踢的！', oranges: '我的柳丁！滾出來你要撿喔！', veg: '唉唷，菜籃給我踢翻了啦！', bottles: '小心酒瓶！破掉會割到腳！', news: '報紙踢散了我要重綁耶！', cone: '三角錐是擋車的，不要踢啦。', can: '誰亂丟罐子啊？', def: '少年仔，走路看路啦！' };
let scoldT = -9;
function ownerOf(b, r = 6) { let best = null, bd = r; for (const n of NPCS) { if (n.walk || !n.ch.root.visible) continue; const d = angDist(b.dir, n.dir); if (d < bd) { bd = d; best = n; } } return best; }
function propScold(b, v) { if (v < 3.4 || GAME.t - scoldT < 7) return; const o = ownerOf(b); if (!o) return; scoldT = GAME.t; pedSay = { t: 3.2, n: o, txt: SCOLD[b.type] || SCOLD.def }; o.ch.wave = 0.8; }

/* ---------- 抱在手上（只有街頭委託的貨物會用到） ---------- */
let CARRY = null;   // { b, heavy, hand }
const loadKg = () => CARRY ? CARRY.b.m : 0;
const loadK = () => clamp(1 - Math.max(0, loadKg() - 1) * 0.035, 0.6, 1);   // 抱越重走越慢
const canRun = () => loadKg() < 6.5;
const HOLD_P = new V3(), HOLD_Q = new THREE.Quaternion();
function holdPose(b) {
  const h = b.D.he, side = h[2] > h[0] * 1.15;
  if (b.D.hand) { HOLD_P.set(0, -0.3, 0.05 + Math.min(0.1, h[2] * 0.5)); HOLD_Q.setFromEuler(new THREE.Euler(0.75, 0, 0)); }
  else { HOLD_P.set(-0.2, 0.24 + h[1] * 0.55, 0.25 + (side ? h[0] : h[2]) * 0.9); HOLD_Q.setFromEuler(new THREE.Euler(0, (side ? Math.PI / 2 : 0) - 0.22, 0)); }   // 稍微抱在右邊，從背後也看得到手上拿什麼
}
function attach(b) { b.held = true; b.sleep = true; holdPose(b); (b.D.hand ? PL.ch.arms[1] : PL.ch.torso).add(b.mesh); b.mesh.position.copy(HOLD_P); b.mesh.quaternion.copy(HOLD_Q); b.mesh.visible = true; CARRY = { b, hand: !!b.D.hand, heavy: clamp(b.m / 9, 0, 1) }; PL.ch.carry = CARRY; }
function detach() { const b = CARRY.b; b.mesh.updateWorldMatrix(true, false); b.mesh.matrixWorld.decompose(b.pos, b.q, _s); scene.add(b.mesh); b.mesh.scale.set(1, 1, 1); b.held = false; b.sync(); CARRY = null; PL.ch.carry = null; return b; }
