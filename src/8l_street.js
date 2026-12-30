/* =========================================================
   street：下雨的積水與雨傘、夜晚的路燈與車燈、路上的紙屑、路人的反應（都是場景反應，不影響任務）
   ========================================================= */

/* ---------- 車燈：車頭的光照在路面上，煞車時尾燈變亮 ---------- */
const BEAM_MAT = new THREE.MeshBasicMaterial({ color: 0xffe6a8, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, vertexColors: true });
const POOL_MAT = new THREE.MeshBasicMaterial({ color: 0xffd58a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, vertexColors: true });
const HEAD_MAT = new THREE.MeshBasicMaterial({ color: 0xfff4cc }), TAIL_OFF = new THREE.MeshBasicMaterial({ color: 0x7a1c18 }), TAIL_ON = new THREE.MeshBasicMaterial({ color: 0xff3b2a });
function carLights(g, len, hw) {
  const pos = [], col = [], NZ = 7, NX = 6, P = (i, j) => { const u = i / NZ, z = len / 2 + 0.15 + u * 5, x = (j / NX - 0.5) * (hw * 2.6 + u * 2.4), y = Math.sqrt(Math.max(1, (R + 0.06) ** 2 - x * x - z * z)) - (R + 0.04), a = (1 - u) ** 1.4 * Math.sin(Math.PI * clamp(j / NX, 0.001, 0.999)); return [[x, y, z], a]; };
  for (let i = 0; i < NZ; i++) for (let j = 0; j < NX; j++) for (const [a, b] of [[i, j], [i + 1, j], [i, j + 1], [i, j + 1], [i + 1, j], [i + 1, j + 1]]) { const [p, k] = P(a, b); pos.push(...p); col.push(k, k, k); }
  const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); bg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); BEAM_MAT.side = THREE.DoubleSide; const beam = new THREE.Mesh(bg, BEAM_MAT); beam.renderOrder = 3; g.add(beam);
  const tail = new THREE.Group(); for (const s of [-1, 1]) { const h = new THREE.Mesh(GEO.box, HEAD_MAT); h.scale.set(0.24, 0.13, 0.04); h.position.set(s * hw, 0.6, len / 2 + 0.03); g.add(h); const t = new THREE.Mesh(GEO.box, TAIL_OFF); t.scale.set(0.24, 0.12, 0.04); t.position.set(s * hw, 0.62, -len / 2 - 0.02); tail.add(t); }
  g.add(tail); g.userData.tail = tail;
}
// 貼在球面上的圓片（路燈光圈、水窪共用）
function sphereDisc(dir, rad, rings, seg, h, shape, out) {
  const f = tangentize(Math.abs(dir.y) > 0.9 ? new V3(1, 0, 0) : new V3(0, 1, 0), dir), r = new V3().crossVectors(dir, f), at = (i, k) => { const u = i / rings, a = k / seg * Math.PI * 2, q = rad * u * (shape ? shape(a) : 1), sx = shape ? 1.5 : 1, d = dir.clone().addScaledVector(f, Math.cos(a) * q / R).addScaledVector(r, Math.sin(a) * q * sx / R).normalize(); return [d.clone().multiplyScalar(R + groundH(d) + h), 1 - u, d]; };
  for (let i = 0; i < rings; i++) for (let k = 0; k < seg; k++) for (const [a, b] of [[i, k], [i + 1, k], [i + 1, k + 1], [i, k], [i + 1, k + 1], [i, k + 1]]) { const [p, e, d] = at(a, b); out.p.push(p.x, p.y, p.z); out.e.push(e); out.n.push(d.x, d.y, d.z); }
}
let POOLS = null, PUDDLE = null, RIPPLE = null, DROPS = null, LITTER = null; const PUDS = [];

/* ---------- 雨天的水窪：反射天空，雨滴打出漣漪；車開過去會濺水 ---------- */
const PUD_U = { uTop: SKY_U.uTop, uHor: SKY_U.uHor, uSun: SKY_U.uSun, uSunC: SKY_U.uSunC, uTime: SKY_U.uTime, uA: { value: 0 }, uFogC: FOGU.uFogC, uFogN: FOGU.uFogN, uFogF: FOGU.uFogF };
function buildPuddles() {
  const r = mulberry32(3307), out = { p: [], e: [], n: [] };
  for (let i = 0; i < 90 && PUDS.length < 46; i++) {
    const rd = r() < 0.6 ? 'E' : 'M', s = -78 + r() * 156, sd = r() < 0.5 ? 1 : -1, off = r() < 0.6 ? 1.0 + r() * 0.35 : r() < 0.5 ? 2.35 + r() * 0.3 : r() * 0.7, rad = 0.3 + r() * 0.4, d = slot(rd, s, sd, off).dir;
    if (PUDS.some(q => angDist(q.d, d) < 1.6) || Math.abs(roadDist(d) - ROAD_W) < rad + 0.05) continue; const p1 = r() * 6, p2 = r() * 6;
    PUDS.push({ d, r: rad, t: -9 }); sphereDisc(d, rad, 3, 16, 0.014, a => 0.8 + 0.18 * Math.sin(a * 2 + p1) + 0.12 * Math.sin(a * 3 + p2), out);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(out.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(out.n, 3)); g.setAttribute('aE', new THREE.Float32BufferAttribute(out.e, 1));
  PUDDLE = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: PUD_U, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    vertexShader: 'attribute float aE; varying float vE,vF; varying vec3 vW,vN; void main(){ vE=aE; vW=position; vN=normal; vec4 mv=modelViewMatrix*vec4(position,1.0); vF=-mv.z; gl_Position=projectionMatrix*mv; }',
    fragmentShader: `uniform vec3 uTop,uHor,uSun,uSunC,uFogC; uniform float uTime,uA,uFogN,uFogF; varying float vE,vF; varying vec3 vW,vN;
      void main(){ vec3 up=normalize(vN), V=normalize(vW-cameraPosition); vec3 q=vW*9.0;
        vec3 w=vec3(sin(q.x+uTime*5.0)+sin(q.y*1.7-uTime*6.1), sin(q.y+uTime*4.3)+sin(q.z*1.6+uTime*5.7), sin(q.z-uTime*4.9)+sin(q.x*1.8+uTime*6.7))*0.035;
        vec3 N=normalize(up+w), Rv=reflect(V,N); float h=dot(Rv,up), fr=pow(1.0-clamp(-dot(V,N),0.0,1.0),2.0);
        vec3 c=mix(uHor,uTop,smoothstep(0.0,0.75,h))*0.92+uSunC*pow(max(dot(Rv,uSun),0.0),60.0)*0.7;
        float a=uA*smoothstep(0.0,0.16,vE)*mix(0.5,0.92,fr); gl_FragColor=vec4(mix(c,uFogC,smoothstep(uFogN,uFogF,vF)),a); }`,
  })); PUDDLE.renderOrder = 1; PUDDLE.visible = false; scene.add(PUDDLE);
  RIPPLE = new THREE.InstancedMesh(new THREE.RingGeometry(0.82, 1, 14).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xe8f2f8, transparent: true, opacity: 0.4, depthWrite: false, side: THREE.DoubleSide }), 40); RIPPLE.frustumCulled = false; RIPPLE.visible = false; RIPPLE.userData = [...Array(40)].map(() => ({ t: Math.random(), d: new V3(0, 0, 1), s: 0.2 })); scene.add(RIPPLE);
  const N = 60, dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3).fill(0), 3)); DROPS = new THREE.Points(dg, new THREE.PointsMaterial({ color: 0xdcebf4, size: 0.075, transparent: true, opacity: 0.9, depthWrite: false })); DROPS.frustumCulled = false; DROPS.userData = { i: 0, p: [...Array(N)].map(() => ({ p: new V3(), v: new V3(), l: 0 })) }; scene.add(DROPS);
}
function splash(dir, n = 10, pw = 1, along = null) {
  const U = DROPS.userData, f = tangentize(new V3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5), dir);
  for (let k = 0; k < n; k++) { const q = U.p[U.i = (U.i + 1) % U.p.length], t = f.clone().applyAxisAngle(dir, Math.random() * 6.28); q.p.copy(dir).multiplyScalar(R + groundH(dir) + 0.04); q.v.copy(t).multiplyScalar((0.6 + Math.random()) * pw).addScaledVector(dir, (1.2 + Math.random() * 1.6) * pw); if (along) q.v.addScaledVector(along, 0.8 * pw); q.l = 0.7; }
}
/* ---------- 路上的紙屑和落葉：車經過、人跑過、起風時會飛 ---------- */
function buildLitter() {
  const r = mulberry32(77), N = 34, m = LITTER = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.2, 0.27, 1, 1), new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), N); m.frustumCulled = false; m.userData = []; const c = new THREE.Color();
  for (let i = 0; i < N; i++) { const leaf = i % 3 === 0, d = slot(r() < 0.5 ? 'E' : 'M', -76 + r() * 152, r() < 0.5 ? 1 : -1, 0.4 + r() * 2.5).dir; m.userData.push({ d, h: 0.015, v: new V3(), vh: 0, a: r() * 6, sp: 0, tilt: 0, s: leaf ? 0.55 : 0.7 + r() * 0.5 }); m.setColorAt(i, c.setHex(leaf ? [0x9a7a3a, 0x7a8f3f, 0xb8892f][i % 9 / 3 | 0] : [0xf4efe0, 0xe9e0c4, 0xf6d9dc][i % 3])); }
  scene.add(m);
}
const _lm = new THREE.Matrix4(), _lq = new THREE.Quaternion(), _ls = new V3(), _lp = new V3();
function updateLitter(dt, wet) {
  const gust = !wet && Math.random() < dt * 0.12, w = SEASON && S.day ? SEASON.weather[Math.min(S.day, DAYS)] : 'sun', storm = w === 'storm' || w === 'typhoon';
  LITTER.userData.forEach((o, i) => {
    const near = angDist(o.d, PL.dir) < 26; if (near && !wet || storm) {
      for (const c of CARS) if (c.sp > 3 && c.pos && o.h < 0.3) { const d = angDist(c.pos, o.d); if (d < 1.9 + c.len / 3) { const s = tangentize(o.d.clone().sub(c.pos), o.d); o.v.addScaledVector(c.fw, c.sp * dt * 7).addScaledVector(isFinite(s.x) ? s : c.fw, c.sp * dt * 3); o.vh = Math.max(o.vh, 1 + Math.random() * 1.3); o.sp = 5 + Math.random() * 6; } }
      if (PL.speed > 6 && o.h < 0.1 && angDist(PL.dir, o.d) < 0.7) { o.v.addScaledVector(PL.fwd, 1.2); o.vh = 0.9; o.sp = 5; }
      if ((gust || storm && Math.random() < dt * 0.8) && o.h < 0.05) { o.v.addScaledVector(tangentize(new V3(1, 0.3, 0.2), o.d), 0.8 + Math.random() * 1.4); o.vh = 0.5 + Math.random() * 0.8; o.sp = 4; }
    }
    if (o.vh || o.h > 0.02 || o.v.lengthSq() > 1e-4) {
      o.vh -= 2.4 * dt; if (o.vh < -0.55) o.vh = -0.55; o.h += o.vh * dt; const l = o.v.length(); if (l > 5) o.v.multiplyScalar(5 / l); const nd = o.d.clone().addScaledVector(o.v, dt / R).normalize(); if (roadDist(nd) < 4.2) o.d.copy(nd); else o.v.multiplyScalar(-0.3); tangentize(_lp.copy(o.v), o.d);
      o.v.copy(_lp.multiplyScalar(o.v.length())); if (o.h <= 0.015) { o.h = 0.015; o.vh = 0; o.v.multiplyScalar(Math.exp(-dt * 7)); o.sp *= Math.exp(-dt * 9); if (l < 0.05) o.v.set(0, 0, 0); } else o.v.multiplyScalar(Math.exp(-dt * 0.9)); o.a += o.sp * dt; o.tilt = o.h > 0.03 ? o.tilt + o.sp * dt * 0.7 : 0;
    }
    const f = tangentize(Math.abs(o.d.y) > 0.9 ? new V3(1, 0, 0) : new V3(0, 1, 0), o.d).applyAxisAngle(o.d, o.a), rt = new V3().crossVectors(o.d, f); _lm.makeBasis(rt, f, o.d); _lq.setFromRotationMatrix(_lm); if (o.tilt) _lq.multiply(_bq.setFromAxisAngle(_b1.set(1, 0.4, 0).normalize(), o.tilt));
    _lm.compose(_lp.copy(o.d).multiplyScalar(R + groundH(o.d) + o.h), _lq, _ls.setScalar(near ? o.s : 0)); LITTER.setMatrixAt(i, _lm);
  }); LITTER.instanceMatrix.needsUpdate = true; LITTER.visible = GAME.mode !== 'interior';
}

/* ---------- 雨傘 ---------- */
function mkUmb(col, col2) {
  const gb = new GB(), g = new THREE.Group(); gb.cyl(0.014, 0.014, 1.15, 0x4a4a4a, 0, 0.42, 0, 6); gb.cyl(0.02, 0.02, 0.12, 0x6b4a3a, 0, -0.12, 0, 6);
  for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2, b = (k + 1) / 8 * Math.PI * 2, G = new THREE.BufferGeometry(), v = [0, 1.06, 0, Math.sin(a) * 0.72, 0.78, Math.cos(a) * 0.72, Math.sin(b) * 0.72, 0.78, Math.cos(b) * 0.72]; G.setAttribute('position', new THREE.Float32BufferAttribute([...v, v[0], v[1] - 0.02, v[2], v[6], v[7] - 0.02, v[8], v[3], v[4] - 0.02, v[5]], 3)); G.computeVertexNormals(); gb.push(G, k % 2 ? col : col2, new THREE.Matrix4()); }
  const m = new THREE.Mesh(gb.geometry(), TOON_VC); m.castShadow = true; g.add(m); g.position.set(0.24, 0.62, 0.3); g.rotation.x = -0.12; return g;
}
const UMB_COL = [[0x2b2622, 0x3a3430], [0x2b3a55, 0x34486b], [0xc8402f, 0xf4efe4], [0x2b7f86, 0x359aa2], [0x6b4a7a, 0x7d5a8e]];
function umbrella(ch, on, i = 0) { if (on && !ch.umbG) { ch.umbG = mkUmb(...UMB_COL[i % UMB_COL.length]); ch.body.add(ch.umbG); } if (ch.umbG) ch.umbG.visible = on; ch.umb = on; }

/* ---------- 路人的反應：看你一眼、被撞會踉蹌、下雨撐傘 ---------- */
const OUCH = ['唉唷！', '走路看路啦！', '趕什麼啦，少年仔！', '欸欸欸，小心！'];
function npcReact(n, d, dt) {
  if (d < 4.2 && (n.sit || !n.facing)) { const t = tangentize(PL.dir.clone().sub(n.dir), n.dir), y = Math.atan2(t.dot(_b1.crossVectors(n.dir, n.fwd)), t.dot(n.fwd)); n.ch.lookYaw = Math.abs(y) < 1.9 ? clamp(y, -1.05, 1.05) : null; } else n.ch.lookYaw = null;
  if (n.shyT > 0) n.shyT -= dt;
  if (n.walk) umbrella(n.ch, rainy() && !underRoof(n.dir), n.idx);
  if (d < 0.86 && PL.speed > 5.6 && !GAME.busy && !(n.ouT > GAME.t) && tangentize(n.dir.clone().sub(PL.dir), PL.dir).dot(PL.fwd) > 0.45) {
    n.ouT = GAME.t + 4; n.ch.stag = 0.6; n.shyT = 3; PL.speed *= 0.25; PL.ch.stag = 0.35; bump(`撞到${n.name}了！`, 1.1); if (n.role !== 'crowd') pedSay = { t: 2.6, n, txt: OUCH[Math.random() * OUCH.length | 0] };
  }
}
/* ---------- 每一幀 ---------- */
function buildStreetLife() {
  buildPuddles(); buildLitter(); const out = { p: [], e: [], n: [] }; for (const d of LAMPS) sphereDisc(d, 2.5, 4, 18, 0.03, null, out);
  const g = new THREE.BufferGeometry(), c = new Float32Array(out.p.length); out.e.forEach((e, i) => { c[i * 3] = c[i * 3 + 1] = c[i * 3 + 2] = e * e * (3 - 2 * e); }); g.setAttribute('position', new THREE.Float32BufferAttribute(out.p, 3)); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); POOL_MAT.side = THREE.DoubleSide;
  POOLS = new THREE.Mesh(g, POOL_MAT); POOLS.renderOrder = 2; scene.add(POOLS);
}
let streetDay = null, footT = 0, rainN = null, splT = -9;
function updateStreetLife(dt) {
  const gnd = GAME.mode === 'ground', wet = GAME.started && !!SEASON && rainy(), h = TIME.min / 60, night = GAME.mode === 'title' ? 0 : 1 - smooth(-0.05, 0.22, Math.sin(Math.PI * (h - 5.8) / 13)), dim = Math.max(night, wet ? 0.35 : 0);
  if (GAME.started) { const k = `${S.seed}-${S.season}-${S.day}`; if (k !== streetDay) { newStreetDay(); streetDay = k; } updateCargo(dt); }
  POOL_MAT.opacity = night * 0.72; POOLS.visible = gnd && night > 0.02; BEAM_MAT.opacity = dim * 0.6; HEAD_MAT.color.setHex(dim > 0.2 ? 0xfff6d8 : 0xd9d2b8);
  for (const c of CARS) { const t = c.g.userData.tail; if (!t) continue; const br = c.lastSp != null && c.sp < c.lastSp - 0.01 || c.sp < 0.3; c.lastSp = c.sp; for (const m of t.children) m.material = br ? TAIL_ON : TAIL_OFF; }
  // 地面濕度：慢慢變深、變乾
  GAME.wet = lerp(GAME.wet || 0, wet ? 1 : 0, 1 - Math.exp(-dt * 1.5)); const w = GAME.wet; for (const m of ROAD_MATS.asphalt) m.color.setScalar(1 - 0.36 * w); for (const m of ROAD_MATS.brick) m.color.setRGB(1 - 0.26 * w, 1 - 0.27 * w, 1 - 0.24 * w);
  PUDDLE.visible = w > 0.03 && GAME.mode !== 'interior'; PUD_U.uA.value = w; RIPPLE.visible = wet && gnd;
  if (RIPPLE.visible) RIPPLE.userData.forEach((o, i) => { o.t += dt * 1.9; if (o.t >= 1) { o.t = Math.random() * 0.2; const p = PUDS.length && Math.random() < 0.45 ? PUDS[Math.random() * PUDS.length | 0] : null, a = Math.random() * 6.28, q = p && angDist(p.d, PL.dir) < 9 ? [p.d, p.r * 0.6 * Math.random()] : [PL.dir, 0.6 + Math.random() * 6.5], f = PL.camF.clone().applyAxisAngle(PL.dir, a); o.d = q[0].clone().addScaledVector(f, q[1] / R).normalize(); o.s = underRoof(o.d) ? 0 : 0.1 + Math.random() * 0.14; } _lq.setFromUnitVectors(_b1.set(0, 1, 0), o.d); _lm.compose(_lp.copy(o.d).multiplyScalar(R + groundH(o.d) + 0.022), _lq, _ls.setScalar(Math.max(0.001, o.s * o.t * (o.t > 0.8 ? (1 - o.t) * 5 : 1)))); RIPPLE.setMatrixAt(i, _lm); }), RIPPLE.instanceMatrix.needsUpdate = true;
  const da = DROPS.geometry.attributes.position; DROPS.userData.p.forEach((q, i) => { if (q.l > 0) { q.l -= dt; q.v.addScaledVector(_b1.copy(q.p).normalize(), -9 * dt); q.p.addScaledVector(q.v, dt); da.setXYZ(i, q.p.x, q.p.y, q.p.z); } else da.setXYZ(i, 0, 0, 0); }); da.needsUpdate = true;
  if (gnd && w > 0.5) for (const p of PUDS) {
    if (angDist(p.d, PL.dir) < p.r + 0.1 && PL.speed > 1.2 && GAME.t - p.t > 0.32) { p.t = GAME.t; splash(PL.dir, 7, 0.55 + PL.speed * 0.05); sfx('splash'); }
    if (angDist(p.d, PL.dir) > 20) continue;
    for (const c of CARS) if (c.sp > 2.5 && c.pos && GAME.t - p.t > 0.4) { const l = carLocal(c, p.d); if (l && Math.abs(l.along) < c.len / 2 && Math.abs(l.lat) < c.hw + p.r * 0.7) { p.t = GAME.t; splash(p.d, 16, 1.25, c.fw); if (angDist(p.d, PL.dir) < 2.1 && GAME.t - splT > 8) { splT = GAME.t; sfx('splash'); PL.ch.stag = 0.4; hurt('rain', 14, '被車濺了一身水！'); } } }
  }
  if (GAME.started) umbrella(PL.ch, wet && gnd && !(CARRY && !CARRY.hand) && !underRoof(PL.dir), 1);
  updateLitter(dt, w > 0.5); streetSound(dt, wet, gnd);
}
function newStreetDay() {
  for (const n of NPCS) if (n.gift) { n.gift.remove(); n.gift = null; }
  for (const b of PR.list.slice()) if (!b.held) b.reset();   // 隔天店家都收拾好了
}
// 腳步聲、雨聲（音效打開時才有）
function streetSound(dt, wet, gnd) {
  if (!AU.ctx) return; const on = wet && S.sfx && GAME.mode !== 'title' && !GAME.paused;
  if (on && !rainN) { const s = AU.ctx.createBufferSource(), f = AU.ctx.createBiquadFilter(), g = AU.ctx.createGain(); s.buffer = AU.noise; s.loop = true; f.type = 'highpass'; f.frequency.value = 900; g.gain.value = 0; s.connect(f); f.connect(g); g.connect(AU.sfx); s.start(); rainN = { g, f }; }
  if (rainN) rainN.g.gain.setTargetAtTime(on ? (gnd ? underRoof(PL.dir) ? 0.09 : 0.16 : 0.03) : 0, AU.ctx.currentTime, 0.4);
  if (gnd && PL.speed > 1.2 && S.sfx) { footT -= dt * (0.9 + PL.speed * 0.36); if (footT < 0) { footT = 1; const t = AU.ctx.currentTime; noiseHit(t, 0.05, wet ? 1500 : roadDist(PL.dir) < ROAD_W ? 420 : 640, 0.13 + loadKg() * 0.01, wet ? 'bandpass' : 'lowpass'); } }
}
