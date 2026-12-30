/* =========================================================
   carry：街頭委託的貨物——接過來、抱著走、親手交出去。每種東西只有一個要注意的地方
   ========================================================= */
// care：要注意什麼；tag：畫面上的提醒
const CARGO = { bento: { care: 'heat', tag: '趁熱送' }, news: { care: 'rain', tag: '別淋雨，走騎樓' }, oranges: { care: 'bump', tag: '很重，慢慢走' }, kaoliang: { care: 'bump', tag: '易碎，別用跑的' } };
const CGO = { bumpT: -9, sayT: -9, run: 0, body: null };
const cargoOf = () => { const e = errandToday(); return e && errandState() === 1 ? CARGO[e.cargo] : null; };
const rainy = () => { const w = SEASON && SEASON.weather[Math.min(S.day, DAYS)]; return w === 'rain' || w === 'storm' || w === 'typhoon'; };
const underRoof = p => { const d = roadDist(p); return d > OFF - 0.1 && d < 4.7 && !OPEN.some(o => angDist(p, o.d) < o.r); };   // 走在騎樓下就不會淋雨
// 目前狀況 0–100；便當看溫度（大約 90 分鐘變冷，快轉也算），其他看有沒有碰傷
const condOf = () => { const k = cargoOf(); return !k ? 100 : k.care === 'heat' ? clamp(100 - (TIME.min - (S.err.t0 == null ? TIME.min : S.err.t0)) / 1.2, 0, 100) : S.err.c == null ? 100 : S.err.c; };
const cargoText = () => { const k = cargoOf(); if (!k) return ''; const c = condOf(); return k.care === 'heat' ? (c > 25 ? '還熱著' : '冷掉了') : c >= 60 ? '完好' : k.care === 'rain' ? '濕掉了' : '碰傷了'; };
const cargoGood = () => { const k = cargoOf(), c = condOf(); return k.care === 'heat' ? c > 25 : c >= 60; };
function hurt(care, a, why) {
  const k = cargoOf(); if (!k || k.care !== care || !CARRY) return false; S.err.c = Math.max(0, condOf() - a);
  if (why && GAME.t - CGO.sayT > 3) { CGO.sayT = GAME.t; toast(`${why}（${CARRY.b.D.name}：${cargoText()}）`); } cargoHUD(); return true;
}
/* ---------- 接過來、交出去 ---------- */
const chest = (n, h = 0.72, f = 0.42) => n.dir.clone().multiplyScalar(R + (n.gh || 0) + h).addScaledVector(n.fwd, f);
function cargoBody() { const b = CGO.body = new Body(errandToday().cargo); b.temp = true; return b; }
async function receiveCargo(n) {
  S.err.c = 100; S.err.t0 = TIME.min; DLG.hide(); GAME.busy = true; const b = cargoBody(), a = chest(n); b.tw = true; n.ch.reach = PL.ch.reach = 0.7; sfx('blip'); matFrom(n.dir, n.fwd, 0).decompose(_b1, b.q, _s);
  await tween(0.55, u => { b.mesh.visible = true; b.pos.lerpVectors(a, PL.dir.clone().multiplyScalar(R + (PL.h || 0) + 0.62).addScaledVector(PL.fwd, 0.5), u * u * (3 - 2 * u)).addScaledVector(PL.dir, Math.sin(u * Math.PI) * 0.1); b.sync(); });
  b.tw = false; attach(b); thud(b.D.mat, 0.25); cargoHUD();
}
async function deliverCargo(n, e) {
  const from = NPC_BY[e.from], good = cargoGood();
  if (CARRY) {
    DLG.hide(); GAME.busy = true; const b = detach(), p0 = b.pos.clone(), p1 = chest(n, n.sit ? 0.6 : 0.72); b.tw = true; n.ch.reach = PL.ch.reach = 0.7;
    await tween(0.5, u => { b.pos.lerpVectors(p0, p1, u * u * (3 - 2 * u)).addScaledVector(n.dir, Math.sin(u * Math.PI) * 0.1); b.sync(); }); b.tw = false; thud(b.D.mat, 0.25); leaveGift(n, b);
  }
  CGO.body = null; S.err.st = 2; S.errN = (S.errN || 0) + 1; if (S.errN >= 5) achieve('errand'); bondUp(from, good ? 2 : 1); if (n.rel) bondUp(n, 1); sfx('done'); cargoHUD();
  if (!good) { S.cash += 1000; await say(n, { bento: '便當冷掉了，沒關係啦，還是謝謝你。', news: '報紙有點濕，晾一下還能看。', oranges: '有幾顆撞到了，不要緊，謝謝你。', kaoliang: '瓶口有點裂，還好酒沒漏光。' }[e.cargo] + '這 1,000 元走路工你收下。'); toast('委託完成！拿到走路工 1,000 元'); return; }
  await say(n, { bento: '哇，還熱騰騰的！我正餓著呢，謝謝你！', news: '一張都沒濕，謝謝你特地搬過來！', oranges: '這麼重你也扛得動！來，挑一顆柳丁帶走。', kaoliang: '好酒！一路拿過來都沒碰到，你手很穩喔！' }[e.cargo]);
  const d2 = S.day + 1, nx = d2 <= DAYS && !isClosed(d2) ? SEASON.ret[d2] : null; let i = -1;
  if (nx) nx.forEach((x, k) => { if (listed(k, d2) && Math.abs(x) > 0.02 && (i < 0 || Math.abs(x) > Math.abs(nx[i]))) i = k; });
  if (i >= 0) {
    const s = STOCKS[i], dir = nx[i] > 0 ? 1 : -1, text = `${s.name}明天會${dir > 0 ? '漲' : '跌，可以放空'}，這個消息很可靠。`;
    S.rumors.push({ kind: 'tip', stock: s.id, dir, text: `${from.name}的謝禮：${text}`, resolve: d2, day: S.day, npc: 'errand', npcName: '委託的謝禮' }); dexSeen(s.id); $('noteBadge').classList.remove('hide');
    await say(n, `對了，${from.name}要我轉告你：「${text}」`); toast('委託完成！謝禮記進消息本了');
  } else { S.cash += 5000; await say(n, `${from.name}還託我拿 5,000 元的走路工給你，收下吧。`); toast('委託完成！拿到走路工 5,000 元'); }
}
// 送到的東西當天就留在對方身邊
function leaveGift(n, b) {
  n.gift = b; const rt = new V3().crossVectors(n.dir, n.fwd); let d = null;
  for (const a of [0.75, -0.75, 0.95, -0.95]) { const q = n.dir.clone().addScaledVector(rt, a / R).normalize(); if (!COLLIDERS.some(c => angDist(c.d, q) < c.r + b.r * 0.6) && !solidAt(q, b.r * 0.6) && roadDist(q) > ROAD_W + 0.15) { d = q; break; } }
  b.put(d || n.dir.clone().addScaledVector(rt, 0.75 / R).normalize(), 0.2);
}
/* ---------- 路上：撞到人或牆、抱著酒瓶跑、淋雨 ---------- */
function bump(why) { if (GAME.t - CGO.bumpT < 0.9) return; CGO.bumpT = GAME.t; shake(0.035); buzz(30); thud('sack', 0.4); hurt('bump', 25, why); }
function updateCargo(dt) {
  const k = cargoOf();
  if (!k) { if (CGO.body) { if (CARRY) detach(); CGO.body.remove(); CGO.body = null; cargoHUD(); } return; }
  if (!CARRY) { if (GAME.busy) return; if (CGO.body) CGO.body.remove(); attach(cargoBody()); cargoHUD(); }   // 讀檔後把東西放回手上
  if (GAME.mode === 'ground' && !GAME.busy) {
    if (PL.speed > 6 && PL.real < PL.speed * 0.35) { CGO.stuck = (CGO.stuck || 0) + dt; if (CGO.stuck > 0.09) { CGO.stuck = 0; PL.speed *= 0.25; bump('撞到了！'); } } else CGO.stuck = 0;
    CGO.run = PL.speed > 6 ? CGO.run + dt : 0; if (CGO.run > 0.8) hurt('bump', dt * 7, '跑太快，晃得很厲害');
    if (rainy() && !GAME.paused && !underRoof(PL.dir)) hurt('rain', dt * 1.8, '淋到雨了，走騎樓下');
  }
  CGO.t = (CGO.t || 0) - dt; if (CGO.t < 0) { CGO.t = 0.5; cargoHUD(); }
}
function cargoHUD() {
  let el = $('cargo'); if (!el) { el = document.createElement('div'); el.id = 'cargo'; el.className = 'paper hide'; $('hud').appendChild(el); }
  const box = innerWidth <= 640 || innerHeight <= 500 ? $('tl') : $('hud'); if (el.parentNode !== box) box.appendChild(el);   // 手機右下角都是按鈕，貨物卡接在任務提示下面
  const k = cargoOf(), c = condOf(), h = k && CARRY ? `<b>手上：${CARRY.b.D.name}</b><div class="cgRow"><span class="cgBar"><i style="width:${Math.round(c)}%;background:${cargoGood() ? '#14965a' : '#d7263d'}"></i></span><span>${cargoText()}</span></div><small>${k.tag}</small>` : '';
  if (el._h !== h) { el._h = h; el.innerHTML = h; } el.classList.toggle('hide', !h);
}
