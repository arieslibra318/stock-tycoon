/* =========================================================
   game：狀態、人物、玩家、相機、互動、看盤下單、消息本、一天的流程
   ========================================================= */
const $ = id => document.getElementById(id);
const SAVE_KEY = 'stock-tycoon-v1';
// mk：籌碼機制的版本；舊存檔沒有這個值，從下個月開始才套用
const S0 = () => ({ mk: 1, seed: (Math.random() * 1e9) | 0, day: 1, season: 1, cash: START_CASH, hold: {}, mar: {}, sht: {}, eggs: {}, certs: [], bullSeason: 0, speed: 1, wOver: {}, goalSeen: {}, tradeDay: 0, izDay: 0, notesSeen: false, usedMargin: false, deposit: 0, depDay: 0, ponziGone: false, phone: false, rumors: [], talked: {}, rank: 0, seen: [], dayStartNet: START_CASH, min: 7 * 60, music: false, sfx: false, pos: null, won: false });
let S = S0();
const GAME = { mode: 'title', started: false, busy: false, t: 0, idxTicks: [] };
const MK = { path: null, k: -1, prices: null };
// 不自動存檔：只有玩家自己按的「暫存點」（Q）和 3 個存檔格
const QUICK_KEY = 'stock-tycoon-quick';
function hasSave() { try { return !!localStorage.getItem(QUICK_KEY); } catch (e) { return false; } }
function saveGame() { }
function loadGame() { try { const j = JSON.parse(localStorage.getItem(QUICK_KEY)); const s = j && (j.s || j); if (s && s.seed) { S = Object.assign(S0(), s, { mk: s.mk || 0 }); return true; } } catch (e) { } return false; }
// 舊版的自動存檔搬進暫存點，避免進度不見
try { const old = localStorage.getItem(SAVE_KEY); if (old && !localStorage.getItem(QUICK_KEY)) localStorage.setItem(QUICK_KEY, old); if (old) localStorage.removeItem(SAVE_KEY); } catch (e) { }

/* ---------- 人物 ---------- */
const LOOKS = {
  me: { skin: '#f6d2b8', hair: 0x2b1d18, hairStyle: 'short', shirt: '#ffffff', necktie: 0xc8402f, pants: 0x4a4a5a, longPants: true, shoe: 0x3a2a22, iris: 'rgba(110,70,40,.9)' },
  broker: { skin: '#ffe1cc', hair: 0x3a2218, hairStyle: 'perm', shirt: '#ffffff', vest: 0x1f4f9a, pants: 0x1f4f9a, skirt: true, lash: true, collar: 0xc8402f, shoe: 0x222222 },
  oldhand: { skin: '#e8be9c', hair: 0xcccccc, hairStyle: 'bald', shirt: '#e6e2d8', shirt2: '#9a8a6a', pattern: 'check', pants: 0x5a5a4a, longPants: true, glasses: 0x333333, wrinkle: true, stache: '#dddddd', brow: '#cccccc', shoe: 0x222222 },
  auntie1: { skin: '#f0c9a8', hair: 0x2b1d18, hairStyle: 'perm', shirt: '#e8789a', shirt2: '#ffffffaa', pattern: 'flower', pants: 0x4a4a6a, longPants: true, hold: 'basket', lash: true, shoe: 0x6b4a3a },
  auntie2: { skin: '#f6d2b8', hair: 0x4a2a1a, hairStyle: 'perm', shirt: '#7fb3d6', shirt2: '#ffffff99', pattern: 'dots', pants: 0x6b4a3a, skirt: true, glasses: 0xc8402f, shoe: 0x333333 },
  auntie3: { skin: '#e9c3a0', hair: 0x222222, hairStyle: 'perm', shirt: '#f2c14e', shirt2: '#c8402f', pattern: 'flower', pants: 0x3a3a4a, longPants: true, shoe: 0x333333 },
  kiosk: { skin: '#e2b490', hair: 0x333333, hairStyle: 'short', hat: 'cap', hatCol: 0x2b7f86, shirt: '#ffffff', pants: 0x4a4a4a, longPants: true, stache: '#333333', shoe: 0x222222 },
  reporter: { skin: '#f0c9a8', hair: 0x2b1d18, hairStyle: 'short', shirt: '#e6dcc8', vest: 0x6b5a3a, pants: 0x3a3a4a, longPants: true, glasses: 0x2b2622, camera: true, shoe: 0x5a3b2a },
  banker: { skin: '#f0c9a8', hair: 0x222222, hairStyle: 'slick', shirt: '#2b3a55', longSleeve: true, necktie: 0xd7263d, pants: 0x2b3a55, longPants: true, glasses: 0x999999, shoe: 0x111111 },
  engineer: { skin: '#ffe1cc', hair: 0x222222, hairStyle: 'short', shirt: '#9fc4dd', collar: 0xffffff, pants: 0x4a5a7a, longPants: true, glasses: 0x333333, freckle: true, shoe: 0xffffff },
  ponzi: { skin: '#e9c3a0', hair: 0x111111, hairStyle: 'slick', shirt: '#c8a02f', longSleeve: true, necktie: 0xc8402f, pants: 0x2b2622, longPants: true, shades: true, shoe: 0x111111 },
  shipping: { skin: '#d9a47e', hair: 0x2b2b2b, hat: 'captain', shirt: '#ffffff', pants: 0x22374f, longPants: true, stache: '#333333', shoe: 0x111111 },
  builder: { skin: '#e8b892', hair: 0x222222, hairStyle: 'slick', shirt: '#7a2e2a', longSleeve: true, pants: 0x2b2622, longPants: true, beard: '#2b2622', scale: 1.08, shoe: 0x111111 },
  boss: { skin: '#e2b490', hair: 0x222222, hairStyle: 'slick', shirt: '#2b2622', shirt2: '#c8a02f', pattern: 'aloha', pants: 0x2b2622, longPants: true, shades: true, stache: '#111111', shoe: 0x111111 },
  vendor: { skin: '#e9c3a0', hair: 0x2b1d18, hairStyle: 'bun', shirt: '#5f9e6a', apron: 0xffffff, pants: 0x4a4a5a, longPants: true, shoe: 0x5f9e6a },
  monk: { skin: '#e9c3a0', hair: 0x9a9a9a, hairStyle: 'bald', shirt: '#8a6a4a', pants: 0x5a4a3a, longPants: true, glasses: 0x333333, wrinkle: true, shoe: 0x222222, pose: 'pray' },
  taxi: { skin: '#d9a47e', hair: 0x222222, hairStyle: 'short', hat: 'cap', hatCol: 0xf2c14e, shirt: '#ffffff', shirt2: '#2b7f86', pattern: 'stripe', pants: 0x3a3a3a, longPants: true, shoe: 0x222222 },
  phone: { skin: '#ffe1cc', hair: 0x3a2218, hairStyle: 'pony', tie: 0xffb000, shirt: '#2b2622', pants: 0x2b2622, skirt: true, lash: true, shoe: 0x222222 },
  landlady: { skin: '#f6d2b8', hair: 0x555555, hairStyle: 'perm', shirt: '#b98cd6', shirt2: '#ffffff88', pattern: 'flower', pants: 0x4a4a5a, longPants: true, wrinkle: true, happyEyes: true, shoe: 0x6b4a3a },
  whale: { skin: '#e2b490', hair: 0x111111, hairStyle: 'slick', shirt: '#ffffff', shirt2: '#c8a02f', pattern: 'stripe', necktie: 0xc8402f, pants: 0x2b2622, longPants: true, happyEyes: true, scale: 1.1, shoe: 0x111111 },
  mama: { skin: '#ffe1cc', hair: 0x2b1d18, hairStyle: 'bun', shirt: '#3b4f7a', shirt2: '#ffffff88', pattern: 'flower', apron: 0xffffff, pants: 0x3b4f7a, skirt: true, lash: true, longSleeve: true, shoe: 0x6b4a3a },
  fortune: { skin: '#e2b490', hair: 0x222222, hairStyle: 'bald', hat: 'cap', hatCol: 0x2b2622, shirt: '#3b3b6a', longSleeve: true, pants: 0x2b2622, longPants: true, glasses: 0x111111, beard: '#333333', wrinkle: true, shoe: 0x111111 },
  busker: { skin: '#e2b490', hair: 0xcccccc, hairStyle: 'bald', shirt: '#e6e2d8', pants: 0x4a4a4a, longPants: true, stache: '#dddddd', brow: '#cccccc', wrinkle: true, happyEyes: true, shoe: 0x333333 },
  yulan: { skin: '#e9c3a0', hair: 0x888888, hairStyle: 'bun', hat: 'cap', hatCol: 0xe8789a, shirt: '#7fb3d6', shirt2: '#ffffff88', pattern: 'flower', pants: 0x4a4a5a, longPants: true, wrinkle: true, happyEyes: true, shoe: 0x6b4a3a },
  shoe: { skin: '#d9a47e', hair: 0x222222, hairStyle: 'short', hat: 'cap', hatCol: 0x6b4a3a, shirt: '#9a8a6a', pants: 0x3a3a3a, longPants: true, apron: 0x6b4a3a, shoe: 0x222222 },
  ped0: { skin: '#f6d2b8', hair: 0x2b1d18, hairStyle: 'short', shirt: '#ffffff', collar: 0x1f4f9a, pants: 0x1f3a6a, longPants: true, backpack: 0x6b4a3a, shoe: 0x111111 },
  ped1: { skin: '#ffe1cc', hair: 0x3a2218, hairStyle: 'twin', tie: 0xffffff, shirt: '#ffffff', collar: 0x2b3a55, pants: 0x2b3a55, skirt: true, lash: true, backpack: 0x2b7f86, shoe: 0x111111 },
  ped2: { skin: '#e8be9c', hair: 0x222222, hairStyle: 'slick', shirt: '#dfe6ee', longSleeve: true, necktie: 0x2b3a55, pants: 0x4a4a5a, longPants: true, glasses: 0x333333, shoe: 0x111111 },
  ped3: { skin: '#f0c9a8', hair: 0x2b1d18, hairStyle: 'perm', shirt: '#e8789a', shirt2: '#ffffff99', pattern: 'dots', pants: 0x5a4a6a, skirt: true, lash: true, shoe: 0xffffff },
  ped4: { skin: '#e2b490', hair: 0xdddddd, hairStyle: 'bald', hat: 'cap', hatCol: 0x5f9e6a, shirt: '#ffffff', pants: 0x5a5a4a, longPants: true, wrinkle: true, stache: '#dddddd', shoe: 0x333333 },
  ped5: { skin: '#d9a47e', hair: 0x111111, hairStyle: 'spiky', shirt: '#f2c14e', shirt2: '#c8402f', pattern: 'aloha', pants: 0x3a4a6a, longPants: true, shoe: 0xffffff },
  analyst: { skin: '#f0c9a8', hair: 0x222222, hairStyle: 'slick', shirt: '#e8e4da', longSleeve: true, vest: 0x4a4a5a, necktie: 0x1f4f9a, pants: 0x4a4a5a, longPants: true, glasses: 0x2b2622, shoe: 0x111111 },
  guru: { skin: '#e2b490', hair: 0x111111, hairStyle: 'perm', shirt: '#d7263d', shirt2: '#f2c14e', pattern: 'aloha', pants: 0xf4efe4, longPants: true, shades: true, stache: '#111111', scale: 1.05, shoe: 0xffffff },
  prof: { skin: '#e9c3a0', hair: 0xdddddd, hairStyle: 'bald', shirt: '#8a6a4a', longSleeve: true, vest: 0x6b4a3a, pants: 0x4a4a4a, longPants: true, glasses: 0x6b4a3a, beard: '#e8e8e8', wrinkle: true, shoe: 0x5a3b2a },
  driver: { skin: '#d9a47e', hair: 0x222222, hairStyle: 'short', hat: 'cap', hatCol: 0x2b2622, shirt: '#ffffff', longSleeve: true, pants: 0x2b2622, longPants: true, glasses: 0x111111, shoe: 0x111111 },
  rival: { skin: '#f0c9a8', hair: 0x2b1d18, hairStyle: 'spiky', shirt: '#ffffff', necktie: 0x2b7f86, pants: 0x3a3a4a, longPants: true, glasses: 0x2b2622, shoe: 0x222222 },
  chess: { skin: '#e2b490', hair: 0xdddddd, hairStyle: 'bald', shirt: '#ffffff', pants: 0x5a6a5a, longPants: true, beard: '#eeeeee', wrinkle: true, happyEyes: true, brow: '#dddddd', shoe: 0x333333 },
};
// role：消息來源類型；rel：可信度（玩家看不到，只能從戰績推敲）
const NPCS = [
  { id: 'broker', name: '營業員小美', look: 'broker', road: 'E', s: 11, side: 1, off: 3.7, role: 'broker', rel: 0.5, appear: () => false },
  { id: 'oldhand', name: '老張伯', look: 'oldhand', road: 'E', s: 8.4, side: 1, off: 2.75, role: 'oldhand', rel: 0.62, sit: true },
  { id: 'aunt1', name: '王媽媽', look: 'auntie1', road: 'E', s: 11.4, side: 1, off: 2.75, role: 'auntie', rel: 0.36, sit: true, day: true },
  { id: 'aunt2', name: '林阿姨', look: 'auntie2', road: 'E', s: 12.9, side: 1, off: 2.75, role: 'auntie', rel: 0.4, sit: true, day: true },
  { id: 'aunt3', name: '陳太太', look: 'auntie3', road: 'E', s: 14.4, side: 1, off: 2.75, role: 'crowd', sit: true, day: true, dry: true },
  { id: 'kiosk', name: '報攤老闆', look: 'kiosk', road: 'E', s: 3.3, side: -1, off: 3.2, role: 'kiosk', rel: 0.3 },
  { id: 'reporter', name: '記者小周', look: 'reporter', road: 'E', s: -11, side: -1, off: 2.8, role: 'reporter', rel: 0.75 },
  { id: 'banker', name: '林襄理', look: 'banker', road: 'E', s: -11, side: 1, off: 2.8, role: 'banker', rel: 0.8 },
  { id: 'engineer', name: '工程師阿哲', look: 'engineer', road: 'E', s: -28, side: 1, off: 2.8, role: 'engineer', rel: 0.85, sectors: ['電子'] },
  { id: 'ponzi', name: '金滿堂阿龍', look: 'ponzi', road: 'E', s: -28, side: -1, off: 2.8, role: 'ponzi' },
  { id: 'shipping', name: '航運老謝', look: 'shipping', road: 'E', s: 46, side: 1, off: 2.8, role: 'shipping', rel: 0.8, sectors: ['航運', '塑化'] },
  { id: 'builder', name: '陳董', look: 'builder', road: 'E', s: -46, side: -1, off: 2.8, role: 'builder', rel: 0.7, sectors: ['營建', '紡織'] },
  { id: 'boss', name: '阿財哥', look: 'boss', road: 'E', s: 28, side: 1, off: 2.8, role: 'boss' },
  { id: 'vendor', name: '菜販阿珠', look: 'vendor', road: 'E', s: 28, side: -1, off: 2.8, role: 'auntie', rel: 0.32, day: true },
  { id: 'whale', name: '大戶阿忠', look: 'whale', road: 'E', s: 44.4, side: -1, off: 3.7, role: 'whale', rel: 0.72, night: true, appear: () => false },
  { id: 'mama', name: '居酒屋老闆娘', look: 'mama', road: 'E', s: 47.6, side: -1, off: 3.7, role: 'mama', rel: 0.6, night: true, appear: () => false },
  { id: 'monk', name: '廟公', look: 'monk', road: 'M', s: TEMPLE_S, side: 1, off: 2.8, role: 'temple' },
  { id: 'taxi', name: '運將阿輝', look: 'taxi', road: 'M', s: 30, side: -1, off: 2.8, role: 'taxi', rel: 0.45 },
  { id: 'phone', name: '通訊行小姐', look: 'phone', road: 'E', s: -62, side: 1, off: 2.8, role: 'phone' },
  { id: 'landlady', name: '房東太太', look: 'landlady', road: 'E', s: 62, side: -1, off: 2.8, role: 'home' },
  { id: 'fortune', name: '算命仙', look: 'fortune', road: 'M', s: -58.5, side: 1, off: 3.2, role: 'fortune', sit: true },
  { id: 'busker', name: '拉二胡的阿伯', look: 'busker', road: 'M', s: 66, side: -1, off: 2.85, role: 'busker', sit: true },
  { id: 'yulan', name: '賣玉蘭花的阿嬤', look: 'yulan', road: 'E', s: 77, side: 1, off: 2.8, role: 'yulan' },
  { id: 'shoe', name: '擦鞋阿南', look: 'shoe', road: 'E', s: -69, side: -1, off: 2.9, role: 'shoeshine', rel: 0.55, sit: true },
  { id: 'analyst', name: '陳博士', look: 'analyst', road: 'E', s: 15.9, side: 1, off: 3.0, role: 'analyst', rel: 0.7, appear: ph => ph !== 'night' && irregular('analyst', 0.4), appearP: 0.4, appearNote: '研究部分析師陳博士在證券行門口講盤' },
  { id: 'guru', name: '股市明燈', look: 'guru', road: 'M', s: -16.6, side: -1, off: 4.4, role: 'guru', rel: 0.3, appear: ph => ph !== 'night' && irregular('guru', 0.35), appearP: 0.35, appearNote: '投顧老師「股市明燈」在城中公園報明牌' },
  { id: 'prof', name: '林教授', look: 'prof', road: 'E', s: 30.6, side: 1, off: 2.8, role: 'prof', rel: 0.8, appear: ph => ph !== 'night' && irregular('prof', 0.3), appearP: 0.3, appearNote: '大學經濟系林教授在茶藝館喝茶' },
  { id: 'driver', name: '老蔡', look: 'driver', road: 'E', s: -14.2, side: 1, off: 2.2, role: 'driver', rel: 0.8, appear: ph => ph === 'night' && irregular('driver', 0.35) },
  { id: 'rival', name: '同期的阿昌', look: 'rival', road: 'E', s: 14, side: -1, off: 2.8, role: 'rival', day: true },
  { id: 'chess', name: '下棋阿伯', look: 'chess', road: 'M', s: -13, side: -1, off: 5.6, role: 'oldhand', rel: 0.55, sit: true },
];
// 行人：在比較空的街段來回走，跟他們聊天會聽到小道消息或彩蛋提示
const PED_NAMES = ['上班族小林', '高中生小琪', '公務員老吳', '燙髮的陳小姐', '散步的阿公', '送貨的阿強', '補習班老師', '剛下班的護士', '大學生阿凱', '騎樓下的阿姨', '跑業務的小張', '收報紙的阿伯'];
[['M', 20, 40, 1, 2.6], ['M', 44, 62, 1, 2.5], ['M', 34, 52, -1, 2.6], ['M', 58, 78, -1, 3.1], ['M', -20, -55, 1, 2.6], ['M', -22, -50, -1, 2.5],
 ['M', -55, -78, -1, 2.6], ['E', 50, 74, 1, 2.6], ['E', 65, 80, -1, 2.5], ['E', -32, -58, 1, 2.6], ['E', -50, -65, -1, 2.6], ['E', 16, 25, 1, 2.5]].forEach(([road, a, b, side, off], i) => {
  NPCS.push({ id: 'ped' + i, name: PED_NAMES[i], look: 'ped' + (i % 6), road, s: a, side, off, role: 'ped', walk: { road, a, b, side, off, v: 1.1 + (i % 4) * 0.15 } });
});
const NPC_BY = {};
function buildNPCs() {
  NPCS.forEach((n, i) => {
    n.idx = i + 1;
    const L = Object.assign({}, LOOKS[n.look]); if (L.hold === 'basket') L.hold = mkBasket; else delete L.hold;
    n.ch = new Character(L); scene.add(n.ch.root);
    const sl = slot(n.road, n.s, n.side, n.off); n.dir = sl.dir; n.fwd0 = n.off < 3 ? sl.fwd.clone().negate() : sl.fwd.clone().negate();
    if (n.role === 'crowd' || n.sit) n.fwd0 = tangentize(PLACE_BY.broker ? slot('E', n.s, 1, 6).dir.sub(n.dir) : sl.fwd.clone(), n.dir);
    if (['fortune', 'busker', 'shoe'].includes(n.id)) n.fwd0 = tangentize(slot(n.road, n.s, n.side, 0.5).dir.sub(n.dir), n.dir);
    if (n.walk) n.fwd0 = tangentize(roadPoint(n.road, n.s + 1).sub(roadPoint(n.road, n.s)), n.dir);
    if (n.id === 'chess') n.fwd0 = tangentize(slot('M', -13, -1, 2).dir.sub(n.dir), n.dir);
    n.fwd = n.fwd0.clone(); if (n.sit) n.ch.mode = 'sit';
    NPC_BY[n.id] = n;
  });
}

/* ---------- 玩家 ---------- */
const PL = { dir: new V3(), fwd: new V3(), camF: new V3(), speed: 0, ch: null, camPitch: 0.5, camDist: 7, lastDrag: -9 };
const INPUT = { keys: {}, joy: { x: 0, y: 0, on: false } };
function setPlayerAt(dir, face) { PL.dir.copy(dir).normalize(); const f = face ? face.clone().sub(PL.dir) : roadPoint('E', 1).sub(PL.dir); PL.fwd.copy(tangentize(f, PL.dir)); PL.camF.copy(PL.fwd); }
const _ax = new V3(), _q2 = new THREE.Quaternion();
const BODY = 0.23;   // 人物的半徑：碰到東西時身體和它保持的距離
// 只檢查附近的東西；走超過 1 公尺才重新挑一次
const NEARC = { at: null, c: [], s: [] };
function nearby(nd) {
  if (!NEARC.at || angDist(NEARC.at, nd) > 1) {
    NEARC.at = (NEARC.at || new V3()).copy(nd);
    NEARC.c = COLLIDERS.filter(c => angDist(nd, c.d) < c.r + 4); NEARC.s = SOLID.filter(s => angDist(nd, s.d) < s.r + 4);
  }
  return NEARC;
}
function pushRound(nd, d0, r) { const d = angDist(nd, d0); if (d < r && d > 1e-4) { const away = tangentize(nd.clone().sub(d0), nd); _ax.crossVectors(nd, away).normalize(); nd.applyAxisAngle(_ax, (r - d) / R); } }
function pushOut(nd) {
  const L = nearby(nd);
  for (const c of L.c) pushRound(nd, c.d, c.r + BODY);
  for (const s of L.s) {   // 房子、廟、攤車：從最近的那一面推出去
    const g = s.prop ? BODY : 0.3; _cs.copy(nd).multiplyScalar(R).applyMatrix4(s.inv); const x = s.hw + g - Math.abs(_cs.x), f = s.z1 + g - _cs.z, b = _cs.z - s.z0 + g; if (x <= 0 || f <= 0 || b <= 0) continue;
    const k = Math.min(x, f, b); if (k === x) nd.addScaledVector(s.ax[0], Math.sign(_cs.x || 1) * x / R); else nd.addScaledVector(s.ax[2], (k === f ? f : -b) / R); nd.normalize();
  }
  for (const n of NPCS) if (n.ch.root.visible) pushRound(nd, n.dir, 0.48);
  return nd.normalize();
}
// 走到可行走範圍的邊緣時，拉回邊緣上（沿著邊滑），而不是整個停住
function toEdge(nd) {
  if (walkable(nd)) return nd; let best = null, bd = 0.6;
  const tryP = p => { const d = angDist(p, nd); if (d < bd && walkable(p)) { bd = d; best = p; } };
  for (const k of ['E', 'M']) { const n = ROADS[k].n, a = Math.asin(clamp(nd.dot(n), -1, 1)), m = (WALK_W - 0.004) / R; if (Math.abs(a) > m && Math.abs(a) < m + 0.05) tryP(nd.clone().addScaledVector(n, Math.sin(Math.sign(a) * m) - nd.dot(n)).normalize()); }
  for (const o of OPEN) { const d = angDist(nd, o.d); if (d > o.r && d < o.r + 1) { _ax.crossVectors(nd, o.d).normalize(); tryP(nd.clone().applyAxisAngle(_ax, (d - o.r + 0.004) / R)); } }
  return best;
}
// 從 up 往 d 走 len：回傳走到的位置，走不進去就回傳 null
function stepTo(up, d, len) {
  _ax.crossVectors(up, d).normalize(); _q2.setFromAxisAngle(_ax, len / R); let nd = toEdge(pushOut(up.clone().applyQuaternion(_q2))); if (!nd) return null;
  nd = pushOut(nd); return !walkable(nd) || (carHit(nd) && !carHit(up)) ? null : nd;   // 走不進車身（萬一已經卡在車裡，允許往外走）
}
const clearAt = p => walkable(p) && !carHit(p) && angDist(pushOut(p.clone()), p) < 0.015;
// 前面被擋住時，在前方小範圍的格子裡找一條走得通的路（燈桿、花車、路人都繞得開）；整面牆找不到路就回傳 null
const DG = 0.2, DX0 = -4, DX1 = 10, DY = 10;
function findDetour(up, d) {
  const l = new V3().crossVectors(up, d).normalize(), W = DX1 - DX0 + 1, H = DY * 2 + 1, id = (x, y) => (x - DX0) * H + y + DY, at = (x, y) => up.clone().addScaledVector(d, x * DG / R).addScaledVector(l, y * DG / R).normalize();
  const cost = new Float32Array(W * H).fill(1e9), from = new Int16Array(W * H).fill(-1), okc = new Int8Array(W * H), done = new Uint8Array(W * H), open = [[0, 0]]; cost[id(0, 0)] = 0; okc[id(0, 0)] = 1;
  const free = (x, y) => { const k = id(x, y); if (!okc[k]) okc[k] = clearAt(at(x, y)) ? 1 : -1; return okc[k] > 0; };
  while (open.length) {
    let b = 0; for (let i = 1; i < open.length; i++) if (cost[id(...open[i])] < cost[id(...open[b])]) b = i;
    const [x, y] = open.splice(b, 1)[0], k = id(x, y); if (done[k]) continue; done[k] = 1; if (cost[k] > 19) return null;   // 要繞太遠就算了
    if (x >= 8 || (x >= 4 && Math.abs(y) <= 1 && free(x + 1, y) && free(x + 2, y))) { const pts = []; for (let q = k; from[q] >= 0; q = from[q]) pts.unshift(at((q / H | 0) + DX0, q % H - DY)); return pts.length ? pts : null; }
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      const nx = x + dx, ny = y + dy; if ((!dx && !dy) || nx < DX0 || nx > DX1 || Math.abs(ny) > DY || !free(nx, ny) || (dx && dy && (!free(x + dx, y) || !free(x, y + dy)))) continue;
      const c = cost[k] + (dx && dy ? 1.42 : 1) + (dx < 0 ? 0.6 : 0), n = id(nx, ny); if (c < cost[n] - 1e-4) { cost[n] = c; from[n] = k; open.push([nx, ny]); }
    }
  }
  return null;
}
const seeTo = (a, b) => { const n = Math.ceil(angDist(a, b) / 0.12); for (let i = 1; i <= n; i++) if (!clearAt(a.clone().lerp(b, i / n).normalize())) return false; return true; };
function moveInput() {
  const k = INPUT.keys; let x = 0, y = 0;
  const manual = !!(k.KeyW || k.KeyS || k.KeyA || k.KeyD || k.ArrowUp || k.ArrowDown || k.ArrowLeft || k.ArrowRight || INPUT.joy.on), auto = autoInput(manual); if (auto) return auto;
  if (k.KeyW || k.ArrowUp) y += 1; if (k.KeyS || k.ArrowDown) y -= 1; if (k.KeyA || k.ArrowLeft) x -= 1; if (k.KeyD || k.ArrowRight) x += 1;
  let run = !!(k.ShiftLeft || k.ShiftRight);
  if (INPUT.joy.on) { x = INPUT.joy.x; y = INPUT.joy.y; run = Math.hypot(x, y) > 0.92; }
  return { x, y, run };
}
function movePlayer(dt) {
  const inp = (GAME.busy || GAME.mode !== 'ground') ? { x: 0, y: 0, run: false } : moveInput();
  const up = PL.dir, rt = new V3().crossVectors(PL.camF, up);
  const md = PL.camF.clone().multiplyScalar(inp.y).addScaledVector(rt, inp.x), mag = Math.min(1, md.length());
  const target = mag > 0.05 ? (inp.run && canRun() ? 8.5 : 5) * mag * loadK() : 0;
  PL.speed = lerp(PL.speed, target, 1 - Math.exp(-dt * 9));
  if (mag > 0.05) { md.normalize(); PL.fwd.lerp(md, 1 - Math.exp(-dt * 12)); tangentize(PL.fwd, up); }
  if (PL.speed > 0.05) {
    const base = mag > 0.05 ? md : PL.fwd.clone();
    const len = PL.speed * dt, turn = a => base.clone().applyAxisAngle(up, a), gain = (p, d) => p ? _cs2.copy(p).sub(up).dot(d) * R / len : 0;
    let nd = null; const push = mag > 0.05 && len > 1e-4, D = PL.det;
    if (D && (!push || base.dot(D.f) < 0.75 || GAME.t - D.t > 2.5)) PL.det = null;
    if (PL.det) {   // 正在繞路：朝著看得到的最遠一點走
      while (D.p.length && angDist(up, D.p[0]) < 0.12) D.p.shift();
      if (D.p.length > 1 && seeTo(up, D.p[1])) D.p.shift();
      if (D.p.length) { const d = tangentize(D.p[0].clone().sub(up), up).normalize(), p = stepTo(up, d, Math.min(len, angDist(up, D.p[0]) + 0.02)); if (gain(p, d) > 0.25) nd = p; }
      if (!nd) PL.det = null;
    }
    if (!nd) {
      nd = stepTo(up, base, len); const g0 = gain(nd, base);
      if (g0 < 0.8 && push) {
        if (GAME.t - (PL.detT || -9) > 0.2) { const pts = findDetour(up, base); if (pts) PL.det = { p: pts, f: base.clone(), t: GAME.t }; else PL.detT = GAME.t; }
        if (g0 < 0.15 && !PL.det) for (const a of [0.7, -0.7, 1.2, -1.2]) { const p = stepTo(up, turn(a), len * 0.8); if (gain(p, base) > 0.15) { nd = p; break; } }   // 貼著牆滑
      }
    }
    if (nd && mag > 0.05 && angDist(nd, up) > len * 0.5) { _cs2.copy(nd).sub(up).normalize(); if (_cs2.dot(base) < 0.97) { PL.fwd.lerp(_cs2, 1 - Math.exp(-dt * 10)); tangentize(PL.fwd, up); } }   // 繞路時面向實際走的方向
    if (nd) { const q = new THREE.Quaternion().setFromUnitVectors(up.clone(), nd); PL.dir.copy(nd); PL.fwd.applyQuaternion(q); PL.camF.applyQuaternion(q); tangentize(PL.fwd, PL.dir); tangentize(PL.camF, PL.dir); }
  }
  if (GAME.mode === 'ground' && carHit(PL.dir)) { const before = PL.dir.clone(); carPushOut(PL.dir); const q = new THREE.Quaternion().setFromUnitVectors(before, PL.dir); PL.fwd.applyQuaternion(q); PL.camF.applyQuaternion(q); tangentize(PL.fwd, PL.dir); tangentize(PL.camF, PL.dir); }
  if (mag > 0.05 && !PL.det && GAME.t - PL.lastDrag > 1.2 && inp.y > -0.3) { const side = PL.fwd.dot(rt); PL.camF.applyAxisAngle(up, -side * dt * 1.2); tangentize(PL.camF, up); }
}
function placeChar(ch, dir, fwd, h = 0) { const right = new V3().crossVectors(dir, fwd); _m.makeBasis(right, dir, fwd); _m.setPosition(dir.clone().multiplyScalar(R + h)); _m.decompose(ch.root.position, ch.root.quaternion, _s); ch.root.scale.setScalar(ch.L.scale || 1); }

/* ---------- 相機 ---------- */
const CAM = { look: new V3(), mapPos: new V3(0, 0, 1), mapUp: new V3(0, 1, 0), mapDist: R * 3.4, blend: 0 };
const _cg = { pos: new V3(), look: new V3(), up: new V3() }, _cm = { pos: new V3(), look: new V3(), up: new V3() };
const _cs = new V3(), _cs2 = new V3();
// 鏡頭和阿德之間如果卡著一塊直立招牌，就把鏡頭壓低從招牌下面看過去
function clearPitch(d, p0) {
  _cs.crossVectors(PL.camF, PL.dir); const L = [];
  for (const s of HANGS) { _cs2.copy(s).sub(PL.dir).multiplyScalar(R); const t = -_cs2.dot(PL.camF), l = Math.abs(_cs2.dot(_cs)); if (l < 0.85 && t > -0.2 && t < d + 1) L.push(t); }
  if (!L.length) return p0;
  for (let p = p0; p > 0.1; p -= 0.05) { const w = Math.cos(p) * d, h = 1.1 + Math.sin(p) * d; if (!L.some(t => { if (t > w + 0.7) return false; const y = 1.3 + (h - 1.3) * Math.min(1, t / w); return y > 2.45 && y < 6.2; })) return p; }
  return 0.1;
}
// 廟埕、公園、銅像旁邊：從頭部到鏡頭這條線不能穿過房子或樹冠，擋到就換個高度或拉近
const _zp = new V3(), _zv = new V3(), _za = new V3(), _zb = new V3();
function segClear(a, b, near, crowns, tight) {
  for (const s of near) {
    _zp.copy(a).applyMatrix4(s.inv); _zv.copy(b).applyMatrix4(s.inv).sub(_zp); let t0 = 0, t1 = 1; const g = s.g || (tight ? 0.03 : 0.22);
    for (const [o, v, lo, hi] of [[_zp.x, _zv.x, -s.hw - g, s.hw + g], [_zp.y, _zv.y, -1, s.y1 + g], [_zp.z, _zv.z, s.z0 - g, s.cam + g]]) { if (Math.abs(v) < 1e-6) { if (o < lo || o > hi) t0 = 2; continue; } let u = (lo - o) / v, w = (hi - o) / v; if (u > w) [u, w] = [w, u]; t0 = Math.max(t0, u); t1 = Math.min(t1, w); }
    if (t0 <= t1) return false;
  }
  for (const c of crowns) for (let i = 1; i <= 10; i++) { _zp.copy(a).lerp(b, i / 10).sub(c.c); const y = _zp.dot(c.up), h = Math.sqrt(Math.max(0, _zp.lengthSq() - y * y)); if ((h * h) / (c.r * c.r) + (y * y) / (c.h * c.h) < 1) return false; }
  return true;
}
const CAMTRY = []; for (const k of [1, 0.8, 0.62, 0.46, 0.34]) for (let i = -9; i <= 12; i++) CAMTRY.push([k, i * 0.09, Math.abs(i * 0.09) + (1 - k) * 1.3]); CAMTRY.sort((a, b) => a[2] - b[2]);
// 背貼著高牆、又站在樹下：鏡頭改到頭頂上方，或貼近往前看
const CAMTIGHT = [[3.4, 1.5], [2.6, 1.48], [2, 1.45], [2.2, 0.2], [1.8, 0], [1.5, 1.4], [1.4, 0.1], [1.2, 1.35]];
function zoneCam(d0, p0) {
  const up = PL.dir; let z = null; for (let i = 2; i < OPEN.length; i++) if (angDist(up, OPEN[i].d) < OPEN[i].r + 0.6) z = OPEN[i]; if (!z) return null;
  const near = SOLID.concat(CAMBOX).filter(s => !s.nocam && s.d.dot(up) > 0.86), cr = CROWNS.filter(c => c.up.dot(up) > 0.86); _za.copy(up).multiplyScalar(R + 1.5);
  const ok = (d, p) => { _zb.copy(up).multiplyScalar(R + 1.1 + Math.sin(p) * d).addScaledVector(PL.camF, -Math.cos(p) * d); const h = _zb.length() - R; if (h < 1.75) { _zv.copy(_zb).normalize(); if (roadDist(_zv) > WALK_W + 0.1 && angDist(_zv, z.d) > z.r + 0.1) return false; }   // 低角度時不要退到圍籬外面
    return h > 0.7 && segClear(_za, _zb, near, cr, tight); }; let tight = false, r = null;
  for (const [k, dp] of CAMTRY) { const d = d0 * k, p = p0 + dp; if (p >= -0.12 && p <= 1.35 && ok(d, p)) { r = [d, p]; break; } }
  if (!r) { tight = true; r = CAMTIGHT.find(q => ok(q[0], q[1])) || [1.2, 1.35]; r = [r[0], r[1]]; }
  r.hit = q => !ok(q[0], q[1]); return r;
}
function groundCam(out) {
  const up = PL.dir, base = up.clone().multiplyScalar(R); let d = PL.camDist, p = PL.camPitch;
  const zc = zoneCam(d, p), zt = performance.now(), ze = Math.min(0.2, (zt - (PL.zt || 0)) / 1000); PL.zt = zt;
  if (zc) {
    if (!PL.zc) PL.zc = [d, p]; const k = 1 - Math.exp(-ze * (zc.hit(PL.zc) ? 26 : 7)); PL.zc[0] = lerp(PL.zc[0], zc[0], k); PL.zc[1] = lerp(PL.zc[1], zc[1], k); [d, p] = PL.zc;
    out.pos.copy(base).addScaledVector(up, 1.1 + Math.sin(p) * d).addScaledVector(PL.camF, -Math.cos(p) * d); out.look.copy(base).addScaledVector(up, 1.3).addScaledVector(PL.camF, 1.2); out.up.copy(up); return;
  }
  if (PL.zc) { const k = 1 - Math.exp(-ze * 6); PL.zc[0] = lerp(PL.zc[0], d, k); PL.zc[1] = lerp(PL.zc[1], p, k); if (Math.abs(PL.zc[0] - d) + Math.abs(PL.zc[1] - p) < 0.05) PL.zc = null; else [d, p] = PL.zc; }
  PL.duck = lerp(PL.duck || 0, p - clearPitch(d, p), 0.07); p -= PL.duck;
  for (let it = 0; it < 8; it++) {
    out.pos.copy(base).addScaledVector(up, 1.1 + Math.sin(p) * d).addScaledVector(PL.camF, -Math.cos(p) * d);
    const h = out.pos.length() - R; if (camOpen(out.pos.clone().normalize(), h)) break; d *= 0.8;
  }
  out.look.copy(base).addScaledVector(up, 1.3).addScaledVector(PL.camF, 1.2); out.up.copy(up);
  // 雙手抱著東西時鏡頭往右讓一點，看得到手上的東西
  PL.side = lerp(PL.side || 0, typeof CARRY !== 'undefined' && CARRY && !CARRY.hand && d > 3 ? 1 : 0, 0.05); if (PL.side > 0.01) { _cs.crossVectors(PL.camF, up); const q = _cs2.copy(out.pos).addScaledVector(_cs, 1.1 * PL.side); if (roadDist(q.clone().normalize()) < 2.7) out.pos.copy(q); out.look.addScaledVector(_cs, 0.25 * PL.side); }
}
function updateCamera(dt) {
  if (GAME.mode === 'interior') return interiorCamera(dt);
  const k = 1 - Math.exp(-dt * 7);
  if (GAME.mode === 'title') { const a = GAME.t * 0.07; const c = new V3(Math.sin(a), 0.35, Math.cos(a)).normalize(); camera.position.copy(c).multiplyScalar(R * 2.9); camera.up.set(0, 1, 0); camera.lookAt(0, R * 0.55, 0); return; }
  const tgt = GAME.mode === 'map' ? 1 : 0; CAM.blend += (tgt - CAM.blend) * (1 - Math.exp(-dt * 3.2)); if (Math.abs(tgt - CAM.blend) < 0.002) CAM.blend = tgt;
  groundCam(_cg); _cm.pos.copy(CAM.mapPos).multiplyScalar(CAM.mapDist); _cm.look.set(0, 0, 0); _cm.up.copy(CAM.mapUp);
  const e = CAM.blend * CAM.blend * (3 - 2 * CAM.blend);
  if (e < 0.001) { camera.position.lerp(_cg.pos, 1 - Math.exp(-dt * 10)); camera.up.lerp(_cg.up, k).normalize(); CAM.look.lerp(_cg.look, 1 - Math.exp(-dt * 14)); }
  else { const r = lerp(_cg.pos.length(), _cm.pos.length(), e); camera.position.copy(_cg.pos.clone().normalize().lerp(_cm.pos.clone().normalize(), e).normalize().multiplyScalar(r)); camera.up.copy(_cg.up.clone().lerp(_cm.up, e).normalize()); CAM.look.copy(_cg.look.clone().lerp(_cm.look, e)); }
  camera.lookAt(CAM.look);
}
function toggleMap() {
  if (GAME.busy || GAME.mode === 'interior') return;
  if (GAME.mode === 'map') { GAME.mode = 'ground'; return; }
  GAME.mode = 'map'; CAM.mapPos.copy(PL.dir); CAM.mapUp.copy(tangentize(new V3(0, 1, 0), PL.dir)); if (!isFinite(CAM.mapUp.x)) CAM.mapUp.set(0, 0, 1);
}
function mapDrag(dx, dy) { const right = new V3().crossVectors(CAM.mapUp, CAM.mapPos).normalize(); CAM.mapPos.applyAxisAngle(CAM.mapUp, -dx * 0.006); CAM.mapPos.applyAxisAngle(right, dy * 0.006); CAM.mapUp.applyAxisAngle(right, dy * 0.006); tangentize(CAM.mapUp, CAM.mapPos.normalize()); }

/* ---------- 輸入 ---------- */
function anyModal() { return ['trade', 'notes', 'help', 'sum', 'ext', 'saves', 'ending', 'life'].some(id => !$(id).classList.contains('hide')); }
function closeModals() { ['trade', 'notes', 'help', 'saves', 'life'].forEach(id => $(id).classList.add('hide')); GAME.busy = false; }
function bindInput() {
  addEventListener('keydown', e => {
    if (GAME.mode === 'title') return;
    if (e.repeat && ['KeyE', 'Enter', 'Space'].includes(e.code)) return;
    INPUT.keys[e.code] = true;
    if (DLG.active) { if (['KeyE', 'Enter', 'Space'].includes(e.code)) { e.preventDefault(); DLG.advance(); } if (DLG.choices) DLG.key(e.code); return; }
    if (!$('ext').classList.contains('hide')) { if (['Enter', 'Space', 'KeyE', 'Escape'].includes(e.code)) { e.preventDefault(); $('extOk').click(); } return; }
    if (!$('sum').classList.contains('hide')) { if (['Enter', 'Space', 'KeyE', 'Escape'].includes(e.code)) { e.preventDefault(); $('sumOk').click(); } return; }
    if (anyModal()) { if (e.code === 'Escape' || (e.code === 'KeyK' && !$('trade').classList.contains('hide')) || (e.code === 'KeyN' && !$('notes').classList.contains('hide'))) closeModals(); return; }
    if (GAME.busy) return;
    if (e.code === 'KeyE' || e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); interact(); }
    if (e.code === 'KeyP') togglePause();
    if (e.code === 'KeyO') openSaves();
    if (e.code === 'KeyQ') quickSave();
    if (e.code === 'KeyK') openTrade(); if (e.code === 'KeyN') openNotes(); if (e.code === 'KeyT') skipPhase(); if (e.code === 'KeyM') toggleMap(); if (e.code === 'KeyH') openHelp();
    if (e.code === 'Escape' && GAME.mode === 'map') toggleMap();
  });
  addEventListener('keyup', e => { INPUT.keys[e.code] = false; }); addEventListener('blur', () => INPUT.keys = {});
  const ptrs = new Map(); let pinch0 = 0;
  canvas.addEventListener('pointerdown', e => { try { canvas.setPointerCapture(e.pointerId); } catch (er) { } ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch0 = Math.hypot(a.x - b.x, a.y - b.y); } });
  canvas.addEventListener('pointermove', e => {
    const p = ptrs.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y); zoom((pinch0 - d) * 0.02); pinch0 = d; return; }
    if (GAME.mode === 'map') mapDrag(dx, dy); else if (GAME.mode === 'ground') { PL.camF.applyAxisAngle(PL.dir, -dx * 0.006); tangentize(PL.camF, PL.dir); PL.camPitch = clamp(PL.camPitch + dy * 0.004, 0.1, 1.3); PL.lastDrag = GAME.t; }
  });
  const up = e => ptrs.delete(e.pointerId); canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', e => { e.preventDefault(); zoom(e.deltaY * 0.004); }, { passive: false });
  const joy = $('joy'), knob = $('joyK'); let jid = null, jc = null;
  const jmove = e => { if (e.pointerId !== jid) return; let dx = e.clientX - jc.x, dy = e.clientY - jc.y; const l = Math.hypot(dx, dy), m = 50; if (l > m) { dx *= m / l; dy *= m / l; } knob.style.transform = `translate(${dx}px,${dy}px)`; INPUT.joy.x = dx / m; INPUT.joy.y = -dy / m; };
  joy.addEventListener('pointerdown', e => { jid = e.pointerId; try { joy.setPointerCapture(jid); } catch (er) { } const r = joy.getBoundingClientRect(); jc = { x: r.left + r.width / 2, y: r.top + r.height / 2 }; INPUT.joy.on = true; jmove(e); });
  joy.addEventListener('pointermove', jmove);
  const jend = e => { if (e.pointerId !== jid) return; jid = null; INPUT.joy.on = false; INPUT.joy.x = INPUT.joy.y = 0; knob.style.transform = ''; };
  joy.addEventListener('pointerup', jend); joy.addEventListener('pointercancel', jend);
  const tap = (id, fn) => $(id).addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); fn(); });
  tap('tAct', () => { if (DLG.active) DLG.advance(); else interact(); }); tap('tTrade', openTrade);
  $('bMap').onclick = toggleMap; $('bSkip').onclick = skipPhase; $('bPause').onclick = togglePause; $('bNote').onclick = openNotes; $('bTrade').onclick = openTrade; $('bMenu').onclick = openHelp; $('bSave').onclick = openSaves; $('bSound').onclick = cycleSound;
  $('prompt').onclick = interact;
  document.querySelectorAll('[data-close]').forEach(b => b.onclick = closeModals);
  $('dialog').addEventListener('click', e => { if (e.target.closest('#dlgCh')) return; DLG.advance(); });
}
function zoom(d) { if (GAME.mode === 'map') CAM.mapDist = clamp(CAM.mapDist + d * 10, R * 1.6, R * 5); else PL.camDist = clamp(PL.camDist + d * 2, 3.5, 13); }

/* ---------- 互動 ---------- */
let NEAR = null;
const EGGS = [{ id: 'bull', name: '城中金牛', verb: '摸摸城中金牛' }, { id: 'bear', name: '城中黑熊', verb: '拍拍城中黑熊' }];
function findNear() {
  if (GAME.mode !== 'ground' || GAME.busy) return null;
  for (const e of EGGS) if (EGG_SPOTS[e.id] && angDist(PL.dir, EGG_SPOTS[e.id]) < 2.6) return Object.assign({ egg: true }, e);
  let best = null, bd = 2.4;
  for (const n of NPCS) { if (!n.ch.root.visible || n.role === 'crowd') continue; const d = angDist(PL.dir, n.dir); if (d < bd) { bd = d; best = n; } }
  return doorNear(best);
}
function interact() { if (GAME.busy || !NEAR) return; if (NEAR.act) return NEAR.act(); if (NEAR.egg) return eggAct(NEAR.id); talkTo(NEAR); }
async function talkTo(n) {
  GAME.busy = true; n.facing = true; sfx('blip');
  try { if (!(await moreHook(n)) && !(await lifeHook(n))) await (TALK[n.role] || TALK.rumor)(n); }
  finally { DLG.hide(); n.facing = false; GAME.busy = false; saveGame(); refreshHUD(); }
}
function toast(html) { const el = document.createElement('div'); el.className = 'toast'; el.innerHTML = html; $('toasts').appendChild(el); while ($('toasts').children.length > (innerWidth <= 640 || innerHeight <= 500 ? 2 : 3)) $('toasts').firstChild.remove(); setTimeout(() => el.remove(), 3300); }
