/* =========================================================
   props：街頭委託的 4 種貨物（便當、報紙、柳丁、高粱酒）——外形、抱在手上、交接時的移動
   便當、柳丁紙箱、高粱酒的外形取自 NVIDIA SimReady Assets（CC BY 4.0），已減面並改成單色面
   ========================================================= */
const PROPS = {}, PR = { list: [], tw: [] };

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
// k＝SimReady 模型、s＝放大倍率（Q 版人物手比較大，小東西要放大才看得到）、kg 影響走路速度
const PDEF = {
  bento: { k: 'bento', s: 1.35, kg: 0.7, name: '便當', mat: 'card', fill: 'band' }, oranges: { k: 'oranges', s: 1.12, kg: 8, name: '一箱柳丁', mat: 'card', fill: 'orange' },
  kaoliang: { k: 'kaoliang', s: 1.35, kg: 1.5, name: '高粱酒', mat: 'glass', hand: 1 }, news: { he: [0.24, 0.13, 0.17], kg: 3, name: '一捆報紙', mat: 'paper' },
};
function buildProps() {
  for (const t in PDEF) {
    const d = PDEF[t], o = PROPS[t] = Object.assign({}, d), gb = new GB();
    if (d.k) o.he = SR_PACK[d.k].size.map(v => v / 2 * d.s); const [x, y, z] = o.he;
    if (d.fill === 'orange') for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) gb.sph(z * 0.27, [0xf28c28, 0xf5a03a, 0xe87d1c][(i + j) % 3], (j - 1) * x * 0.56, y * 0.42 + (i * j % 3) * 0.012, (i - 1.5) * z * 0.44, 1, 0.95, 1, 8);
    if (d.fill === 'band') { gb.box(0.02, 0.012, z * 2.04, 0xc8402f, 0, y + 0.004, 0); gb.box(x * 1.2, 0.02, 0.05, 0xd9b27a, 0, y + 0.012, z * 0.2); }
    if (t === 'news') { for (let k = 0; k < 5; k++) gb.box(x * 2 - (k % 2) * 0.02, y * 0.37, z * 2 - (k % 3) * 0.015, k % 2 ? 0xe9e2cf : 0xf6f1e2, 0, -y + y * 0.4 * (k + 0.5), 0); gb.box(x * 1.5, 0.006, 0.05, 0x3a3630, 0, y + 0.002, -z * 0.6); for (let k = 0; k < 3; k++) gb.box(x * 1.5, 0.005, 0.016, 0x8d877a, 0, y + 0.002, -z * 0.2 + k * 0.06); gb.box(0.025, y * 2.06, z * 2.05, 0xc8402f, x * 0.35, 0, 0); gb.box(x * 2.05, y * 2.06, 0.025, 0xc8402f, 0, 0, z * 0.1); }
    if (d.k) { const g = srGeo(SR_PACK[d.k], d.s); Object.assign(o, d.fill ? joinGeo(g, gb) : g); } else o.geo = o.line = gb.geometry();
  }
}
class Body {
  constructor(type) {
    const D = this.D = PROPS[type]; this.type = type; this.m = D.kg; this.r = Math.hypot(D.he[0], D.he[2]) * 0.85; this.pos = new V3(); this.q = new THREE.Quaternion();
    const m = this.mesh = new THREE.Mesh(D.geo, TOON_VC); m.castShadow = m.receiveShadow = true; m.add(new THREE.Mesh(D.line, OUTLINE_THIN)); m.visible = false; scene.add(m); PR.list.push(this);
  }
  put(dir, yaw = 0) { const d = dir.clone().normalize(), f = tangentize(Math.abs(d.y) > 0.9 ? new V3(1, 0, 0) : new V3(0, 1, 0), d).applyAxisAngle(d, yaw); matFrom(d, f, groundH(d) + this.D.he[1]).decompose(this.pos, this.q, _s); this.sync(); }
  sync() { this.mesh.position.copy(this.pos); this.mesh.quaternion.copy(this.q); }
  remove() { if (this.mesh.parent) this.mesh.parent.remove(this.mesh); const i = PR.list.indexOf(this); if (i >= 0) PR.list.splice(i, 1); }
}

/* ---------- 撞到的聲音：依材質 ---------- */
function thud(mat, v, pos) {
  if (!AU.ctx || !S.sfx || (pos && GAME.mode === 'ground' && _b5.copy(pos).normalize().distanceTo(PL.dir) * R > 16)) return; const t = AU.ctx.currentTime;
  if (mat === 'card' || mat === 'paper' || mat === 'sack') noiseHit(t, 0.1 + v * 0.08, mat === 'sack' ? 260 : 520, 0.5 * v);
  else if (mat === 'glass') { tone(2350, t, 0.2, 'sine', 0.07 * v); tone(3140, t + 0.02, 0.16, 'sine', 0.05 * v); noiseHit(t, 0.03, 5000, 0.18 * v, 'highpass'); }
  else noiseHit(t, 0.09, 340, 0.4 * v);
}

/* ---------- 每一幀：交接動畫、實際移動速度（判斷有沒有撞到牆）、鏡頭晃動 ---------- */
const _b1 = new V3();
function streetPhysics(dt) {
  PL.real = PL.last && dt > 0 ? Math.min(12, PL.last.distanceTo(PL.dir) * R / dt) : 0; PL.last = (PL.last || new V3()).copy(PL.dir);
  for (const b of PR.list) if (!b.held) b.mesh.visible = b.tw || _b1.copy(b.pos).normalize().distanceTo(PL.dir) * R < 30;
  for (let i = PR.tw.length - 1; i >= 0; i--) { const w = PR.tw[i]; w.t += dt / w.d; w.fn(Math.min(1, w.t)); if (w.t >= 1) { PR.tw.splice(i, 1); w.res(); } }
}
const tween = (d, fn) => new Promise(res => PR.tw.push({ t: 0, d, fn, res }));
const SHAKE = { t: 0, a: 0 };
function shake(a) { SHAKE.a = a; SHAKE.t = 1; }
function shakeCamera(dt) { if (SHAKE.t <= 0 || GAME.mode !== 'ground') return; SHAKE.t -= dt * 3.5; const k = SHAKE.a * Math.max(0, SHAKE.t), t = GAME.t * 47; camera.position.addScaledVector(camera.up, Math.sin(t) * k); camera.rotateZ(Math.sin(t * 1.3) * k * 0.12); }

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
function attach(b) { b.held = true; holdPose(b); (b.D.hand ? PL.ch.arms[1] : PL.ch.torso).add(b.mesh); b.mesh.position.copy(HOLD_P); b.mesh.quaternion.copy(HOLD_Q); b.mesh.visible = true; CARRY = { b, hand: !!b.D.hand, heavy: clamp(b.m / 9, 0, 1) }; PL.ch.carry = CARRY; }
function detach() { const b = CARRY.b; b.mesh.updateWorldMatrix(true, false); b.mesh.matrixWorld.decompose(b.pos, b.q, _s); scene.add(b.mesh); b.mesh.scale.set(1, 1, 1); b.held = false; b.sync(); CARRY = null; PL.ch.carry = null; return b; }
