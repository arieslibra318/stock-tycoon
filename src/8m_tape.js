/* =========================================================
   tape：看盤畫面的量比與券資比、軋空、除權息、股東會紀念品
   ========================================================= */
const HOT = 2.2, SHORTY = 30;   // 量比達到幾倍算爆量、券資比（%）多少以上算空單偏多
LIFE_KEEP.push('souv', 'souvDue', 'divSum');

/* ---------- 量比：盤中用「到目前為止的量」推估，越接近收盤越準；開盤前看昨天的 ---------- */
function vrNow(i) {
  const d = S.day, ph = PHASE(); if (!listed(i, d)) return null;
  if (ph === 'pre' || (ph === 'open' && MK.k < 1)) return d > 1 && listed(i, d - 1) && !isClosed(d - 1) ? { r: volRatio(i, d - 1), old: true, d: d - 1 } : null;
  if (isClosed(d)) return null;
  const t = ph === 'open' ? clamp(MK.k / TICKS, 0, 1) : 1, e = mulberry32((SEASON.seed + d * 977 + i * 31) >>> 0)() - 0.5;
  return { r: volRatio(i, d) * (1 + e * 0.7 * (1 - t)), old: false, d };
}
const isHot = i => { const v = vrNow(i); return !!v && v.r >= HOT; };
// 券資比是收盤後才公布的，盤中看到的是前一天的數字
function shortNow(i) { const ph = PHASE(), d = ph === 'post' || ph === 'night' ? S.day : S.day - 1; return SEASON.short[Math.max(0, d)][i]; }
function volCell(i) {
  const v = vrNow(i), q = shortNow(i); let h = '';
  if (v) h += `<span class="sec vr ${v.r >= HOT ? 'hot' : ''}">${v.old ? '昨量' : '量'} ${v.r.toFixed(1)} 倍</span>`;
  if (trMode === 'sht' && !isWatch(i)) h += `<span class="sec vr ${q >= SHORTY ? 'sq' : ''}">券資比 ${q.toFixed(0)}%</span>`;
  return h;
}
function tapeTags(i) {
  const c = corpOf(i), q = shortNow(i);
  return (isHot(i) ? '<span class="tagV">爆量</span>' : '') + (q >= SHORTY && !isWatch(i) ? `<span class="tagQ">券資比 ${q.toFixed(0)}%</span>` : '') + (c && S.day <= c.ex ? `<span class="tagD">${S.day === c.ex ? '今天' + exName(c) : `第 ${c.ex} 天${exName(c)}`}</span>` : '');
}
// 走勢圖下方的量柱
function chartVol() {
  const i = STOCKS.findIndex(s => s.id === chSel); if (i < 0 && chSel !== 'idx') return null;
  const live = PHASE() === 'open' && MK.path, d = S.day;
  if (chRange === 'today') {
    if (i < 0) return null; const n = live ? MK.k : TICKS, r = mulberry32((SEASON.seed * 3 + d * 53 + i * 7) >>> 0), v = [];
    for (let k = 0; k <= TICKS; k++) { const x = k / TICKS * 2 - 1, g = (1 + 1.8 * x * x) * (0.5 + r()); if (k <= n) v.push({ v: g, hot: false }); } return v;
  }
  const v = [{ v: 0 }];
  for (let k = 1; k <= d; k++) {
    if (k === d && (PHASE() === 'pre' || isClosed(d))) { v.push({ v: 0 }); continue; }
    v.push(i < 0 ? { v: volumeOf(k) * (k === d && live ? Math.max(0, MK.k) / TICKS : 1) } : { v: SEASON.vf[k][i] * (k === d && live ? Math.max(0, MK.k) / TICKS : 1), hot: listed(i, k) && !isClosed(k) && (k < d || !live) && volRatio(i, k) >= HOT });
  }
  return v;
}

/* ---------- 除權息與股東會 ---------- */
const exName = c => c.cash && c.stk ? '除權息' : c.stk ? '除權' : '除息';
const corpOf = i => SEASON.corp.find(c => c.i === i && S.day >= c.ann && S.day <= c.ex);
const divText = c => [c.cash ? `配息 ${+c.cash.toFixed(1)} 元` : '', c.stk ? `配股 ${+(c.stk * 10).toFixed(1)} 元` : ''].filter(Boolean).join('、');
let corpOpen = null;
function corpBox() {
  const L = SEASON.corp.filter(c => S.day >= c.ann && S.day <= c.ex); if (!L.length) return '';
  const open = corpOpen === null ? !NARROW() : corpOpen;
  return `<div class="sum corpBox"><button class="btn" data-corp>除權息・股東會行事曆（${L.length} 檔）${open ? '▴' : '▾'}</button>${open ? L.map(c => { const s = STOCKS[c.i]; return `<span><b>${s.name}</b>　${divText(c)}　${S.day < c.meet ? `<b>第 ${c.meet} 天</b>股東會（前一天收盤持有就有紀念品）　` : ''}<b>第 ${c.ex} 天</b>${exName(c)}（前一天收盤持有就能領）　近 5 年填息 <b>${c.past}</b> 次${S.day <= c.cover ? `　融券要在<b>第 ${c.cover} 天</b>收盤前回補` : ''}</span>`; }).join('') : ''}</div>`;
}
// 除權息前停止融券賣出（從最後回補日的隔天到除權息前一天）
const shortBan = i => SEASON.corp.find(c => c.i === i && S.day > c.cover && S.day < c.ex);
// 早上：發股利、寄股東會通知、提醒回補期限（換日時呼叫一次）
function corpMorning() {
  const d = S.day, own = id => ((S.hold[id] || {}).q || 0) + ((S.mar[id] || {}).q || 0);
  for (const c of SEASON.corp) {
    const s = STOCKS[c.i], q = own(s.id);
    if (c.meet === d && q) { S.souvDue = S.souvDue || {}; S.souvDue[s.id] = 1; meetingTip(c); }
    if (c.ex === d && q) {
      let cash = 0, more = 0; const ref = refOf(d)[c.i];
      for (const rec of [S.hold[s.id], S.mar[s.id]]) if (rec && rec.q) {
        const n = Math.floor(rec.q * c.stk + 1e-9), odd = rec.q * c.stk - n; cash += rec.q * LOT * c.cash + odd * LOT * ref; more += n;   // 不滿一張的配股折成現金
        rec.cost = (rec.cost - c.cash) / (1 + c.stk); rec.q += n;
      }
      S.cash += cash; S.divSum = (S.divSum || 0) + cash; S.fillW = S.fillW || {}; S.fillW[s.id] = SEASON.close[d - 1][c.i];
      toast(`<b>${s.name}${exName(c)}</b>：領到股利 ${money(Math.round(cash))} 元${more ? `，另外配股 ${more} 張` : ''}。股價從參考價 ${ref.toFixed(2)} 元起算，均價也跟著調整`); sfx('coin');
    }
    if (S.sht[s.id] && (c.cover === d || c.cover === d + 1)) toast(`<b>回補提醒</b>：${s.name}要${exName(c)}，融券最晚${c.cover === d ? '今天' : `第 ${c.cover} 天`}收盤前回補，不然會被強制回補`);
  }
}
// 股東會上公司講的展望：放進消息本，八成五會說中
function meetingTip(c) {
  const d = S.day; if (d + 1 > DAYS) return; const s = STOCKS[c.i], act = SEASON.ret[d + 1][c.i] >= 0 ? 1 : -1, dir = mulberry32((SEASON.seed + d * 71 + c.i) >>> 0)() < 0.85 ? act : -act;
  S.rumors.push({ kind: 'tip', stock: s.id, dir, text: dir > 0 ? `${s.name}董事長在股東會上說，接單比預期好，下半年很有信心。明天可能會漲。` : `${s.name}在股東會上坦白說，成本壓力不小，獲利會受影響。明天可能會跌。`, resolve: d + 1, day: d, npcName: '股東會' });
  dexSeen(s.id); $('noteBadge').classList.remove('hide');
}
// 收盤：到了最後回補日還沒回補的融券，用收盤價強制回補
function corpCover(d, p, msgs) {
  for (const c of SEASON.corp) {
    const s = STOCKS[c.i], t = S.sht[s.id]; if (c.cover !== d || !t) continue;
    const pl = (t.cost - p[c.i]) * t.q * LOT; S.cash += t.margin + t.proceeds - t.q * LOT * p[c.i] * (1 + FEE); delete S.sht[s.id]; delete (S.calls || {})[s.id + ':sht'];
    msgs.push(`${s.name}第 ${c.ex} 天${exName(c)}，你的融券 ${t.q} 張已依規定用收盤價 ${p[c.i].toFixed(2)} 元強制回補，${pl >= 0 ? '賺' : '賠'} ${money(Math.abs(Math.round(pl)))} 元`);
  }
}
// 填息：領完股利後，股價漲回除權息前的價位
function fillCheck(d) {
  for (const id in S.fillW || {}) {
    const i = STOCKS.findIndex(s => s.id === id); if (!S.hold[id] && !S.mar[id]) { delete S.fillW[id]; continue; }
    if (SEASON.close[d][i] >= S.fillW[id]) { toast(`<b class="up">填息成功！</b>${SBY[id].name}漲回除權息前的 ${S.fillW[id].toFixed(2)} 元，股利算是真的賺到了`); delete S.fillW[id]; achieve('fill'); }
  }
}

/* ---------- 股東會紀念品 ---------- */
const SOUV = {
  fin: '純銀存錢筒', bnk: '小豬撲滿', ins: '折疊雨傘', tel: '造型電話卡', gas: '瓦斯公司圍裙', food: '泡麵碗', sug: '方糖罐', milk: '玻璃牛奶瓶', tex: '花布包巾', gar: '純棉毛巾',
  pla: '保鮮盒組', chm: '洗衣粉', stl: '不鏽鋼碗', cem: '水泥紙鎮', shp: '貨櫃模型', sea: '船錨鑰匙圈', con: '捲尺', est: '小房子時鐘', dept: '百貨禮券夾', ele: '計算機',
  pcb: '電路板書籤', mot: '迷你電風扇', fab: '晶圓造型杯墊', pkg: '收納盒', srv: '滑鼠墊', net: '網路線收納帶', bio: '護手霜', med: '急救包',
  ipo1: '電腦桌曆', ipo2: '小夜燈', ipo3: '矽晶圓吊飾', ipo4: '維他命盒', ipo5: '飛機模型', ipo6: '名片盒',
};
const souvN = () => Object.keys(S.souv || {}).length;
// 打開看盤畫面時，小美把代領的紀念品交給你
function claimSouv() {
  for (const id in S.souvDue || {}) {
    delete S.souvDue[id]; S.souv = S.souv || {}; const first = !S.souv[id]; S.souv[id] = (S.souv[id] || 0) + 1; sfx('done');
    toast(`小美幫你代領了${SBY[id].name}的股東會紀念品：<b>${SOUV[id] || '紀念杯'}</b>${first ? `（收集 ${souvN()} 種，擺在你家的架子上）` : '（又一份）'}`);
  }
  if (souvN() >= 5) achieve('souv');
}
function souvHTML() {
  const own = STOCKS.filter(s => (S.souv || {})[s.id]);
  return `<h4 style="margin:4px 0 6px">股東會紀念品（${own.length}/${STOCKS.length}）</h4>` + (own.length ? `<div class="souv">${own.map(s => `<span><b>${SOUV[s.id]}</b><small>${s.name}${S.souv[s.id] > 1 ? ` ×${S.souv[s.id]}` : ''}</small></span>`).join('')}</div>` : '<p class="note" style="margin-top:0">股東會前一天收盤時持有至少 1 張，就能領到那家公司的紀念品。哪一天開會看早報，或看盤畫面的行事曆。</p>') + (S.divSum ? `<p class="note">到目前為止共領到股利 ${money(Math.round(S.divSum))} 元。</p>` : '');
}

/* ---------- 早報、收盤摘要 ---------- */
function tapeNews(d) {
  const out = [];
  for (const c of SEASON.corp) {
    const n = STOCKS[c.i].name;
    if (d === c.ann) out.push(`${n}公布股利：${divText(c)}。第 ${c.meet} 天開股東會，第 ${c.ex} 天${exName(c)}；融券最晚第 ${c.cover} 天回補`);
    else if (d === c.ex) out.push(`${n}今天${exName(c)}，${divText(c)}，平盤價改為參考價 ${refOf(d)[c.i].toFixed(2)} 元`);
  }
  for (const q of SEASON.squeezes) { const n = STOCKS[q.i].name; if (q.ok && (d === q.t0 + 1 || d === q.t0 + 2) && SEASON.ret[d - 1][q.i] > 0.04) out.push(d === q.t0 + 1 ? `${n}空單搶著回補，昨天股價大漲，市場議論軋空行情` : `${n}軋空行情延燒，放空的人叫苦連天`); }
  return out;
}
function tapeLine(d) {
  if (isClosed(d)) return ''; const L = STOCKS.map((s, i) => i).filter(i => listed(i, d) && listed(i, d - 1));
  const hot = L.map(i => [i, volRatio(i, d)]).filter(x => x[1] >= HOT).sort((a, b) => b[1] - a[1]).slice(0, 3), sq = L.map(i => [i, SEASON.short[d][i]]).filter(x => x[1] >= SHORTY).sort((a, b) => b[1] - a[1]).slice(0, 2);
  let h = '';
  if (hot.length) h += `<p style="margin:6px 0;font-size:14px">今日爆量：${hot.map(([i, v]) => `<b>${STOCKS[i].name}</b> ${v.toFixed(1)} 倍（<span class="${cls(SEASON.ret[d][i])}">${pct(SEASON.ret[d][i])}</span>）`).join('、')}</p>`;
  if (sq.length) h += `<p style="margin:6px 0;font-size:14px">空單最多：${sq.map(([i, v]) => `<b>${STOCKS[i].name}</b> 券資比 ${v.toFixed(0)}%`).join('、')}</p>`;
  if (hot.length && (S.tapeHint || 0) < 4) { S.tapeHint = (S.tapeHint || 0) + 1; h += '<p class="note" style="margin:4px 0">爆量卻沒什麼漲跌，可能有人在偷偷吃貨，也可能只是假動作；連漲之後爆量收黑，多半是主力在出貨。</p>'; }
  else if (sq.length && (S.sqHint || 0) < 3) { S.sqHint = (S.sqHint || 0) + 1; h += '<p class="note" style="margin:4px 0">券資比高代表很多人在放空。空單多、又突然爆量，就要小心「軋空」：放空的人搶著買回來，股價反而大漲。</p>'; }
  return h;
}

/* ---------- 賣出時的成就：搭上主力的車、軋空列車 ---------- */
function tapeSold(id, mode, gain, since) {
  if (mode === 'sht' || gain < 0.1 || since == null) return; const i = STOCKS.findIndex(s => s.id === id), d = S.day;
  if (SEASON.pumps.some(p => p.stock === id && since >= p.day - 3 && since <= p.day && d <= p.day + 4)) achieve('tape');
  if (SEASON.squeezes.some(q => q.ok && q.i === i && since >= q.t0 - 3 && since <= q.t0 + 1 && d <= q.t0 + 5)) achieve('squeeze');
}
ACH.splice(3, 0, ['tape', '搭上主力的車', '在主力拉抬前買進，賺 10% 以上賣出'], ['squeeze', '軋空列車', '軋空行情中做多，賺 10% 以上賣出'], ['fill', '填息', '領完股利後，股價漲回除權息前的價位'], ['souv', '股東會常客', '收集 5 種股東會紀念品']);
