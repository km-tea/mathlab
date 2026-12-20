const { neon } = require('@neondatabase/serverless');
const crypto = require('crypto');
let _sql;
const sql = (...a) => {
  if (!process.env.DATABASE_URL) fail(500, 'Netlify 환경변수 DATABASE_URL이 없어요. 설정 후 Deploys에서 다시 배포해 주세요.');
  return (_sql = _sql || neon(process.env.DATABASE_URL))(...a);
};
const SECRET = process.env.APP_SECRET;

// ---------- 게임 설정: 피라미드 건설 (코인·업그레이드·문제 보상은 서버가 기준) ----------
const UPG = {
  shovel: { name: '튼튼한 삽', desc: '진흙을 더 빨리 파요', base: 30 },
  bucket: { name: '큰 양동이', desc: '진흙을 한 번에 더 많이 옮겨요', base: 40 },
  mold: { name: '빠른 블럭 틀', desc: '모래 블럭을 더 빨리 만들어요', base: 50 },
  cart: { name: '블럭 수레', desc: '블럭을 한 번에 더 많이 들어요', base: 60 },
  shoes: { name: '가벼운 신발', desc: '더 빨리 걸어요', base: 40 },
  stone: { name: '석공 도구', desc: '블럭 하나당 받는 코인이 늘어요', base: 80 },
  luck: { name: '행운의 부적', desc: '보너스 문제가 더 자주 나와요', base: 70 },
};
const MAXL = 10, MUD_PER = 3;
const upCost = (id, l) => Math.round(UPG[id].base * Math.pow(1.7, l));
const need = stage => { const n = 6 + 2 * stage; return n * (n + 1) / 2; };   // 단계마다 피라미드가 커짐
const P = s => { const u = s.up; return {
  digT: 0.6 * Math.pow(0.88, u.shovel), mudCap: 6 + 3 * u.bucket, blockT: 2 * Math.pow(0.88, u.mold),
  cartCap: 2 + u.cart, speed: 170 * (1 + 0.08 * u.shoes), coinBlock: 5 + 3 * u.stone, pBonus: 0.15 + 0.03 * u.luck }; };
const newState = () => ({ v: 2, coins: 0, up: Object.fromEntries(Object.keys(UPG).map(k => [k, 0])), placed: 0, stage: 0, total: 0, ok: {}, streak: 0, tok: 6, t: Date.now(), lastPid: '' });
const norm = o => (!o || o.v !== 2 ? newState() : { ...newState(), ...o, up: { ...newState().up, ...o.up } });
// 서버가 인정하는 블럭 쌓기 속도: 업그레이드로 낼 수 있는 이론상 최대 생산 속도 (걷는 시간은 빼고 계산)
function tick(s, now = Date.now()) {
  const p = P(s), rate = Math.min(1 / (p.digT * MUD_PER), 1 / p.blockT) * 1.5;
  s.tok = Math.min(12, s.tok + Math.max(0, now - s.t) / 1000 * rate); s.t = now; return s;
}
const pub = s => ({ coins: s.coins, up: s.up, placed: s.placed, stage: s.stage, total: s.total, need: need(s.stage), streak: s.streak, P: P(s),
  costs: Object.fromEntries(Object.keys(UPG).map(k => [k, s.up[k] >= MAXL ? null : upCost(k, s.up[k])])), now: Date.now() });

// ---------- 보안 도구 ----------
const hmac = x => crypto.createHmac('sha256', SECRET).update(x).digest('base64url');
const sign = o => { const p = Buffer.from(JSON.stringify(o)).toString('base64url'); return p + '.' + hmac(p); };
const verify = t => {
  if (!t || !t.includes('.')) return null;
  const [p, s] = t.split('.'); const e = hmac(p);
  if (s.length !== e.length || !crypto.timingSafeEqual(Buffer.from(s), Buffer.from(e))) return null;
  const o = JSON.parse(Buffer.from(p, 'base64url')); return o.exp > Date.now() ? o : null;
};
const hashPw = pw => { const salt = crypto.randomBytes(16).toString('hex'); return salt + ':' + crypto.scryptSync(pw, salt, 32).toString('hex'); };
const checkPw = (pw, h) => { const [salt, hex] = h.split(':'); return crypto.timingSafeEqual(crypto.scryptSync(pw, salt, 32), Buffer.from(hex, 'hex')); };

const { UNITS, genUnique, R, shuffle } = require('./problems');
const pickUnit = u => (UNITS[u] ? u : Object.keys(UNITS)[R(0, Object.keys(UNITS).length - 1)]);
async function issue(uid, key, level, kind, extra = {}) {
  const seen = new Set((await sql`SELECT h FROM seen WHERE user_id=${uid} AND h LIKE ${key + ':%'}`).map(r => r.h));
  const g = genUnique(key, level, seen);               // 이미 푼 문제는 건너뜀
  if (g.cycled) await sql`DELETE FROM seen WHERE user_id=${uid} AND h LIKE ${key + ':%'}`;
  const p = g.p, id = crypto.randomBytes(6).toString('hex'), choices = shuffle([p.ans, ...p.wrong]);
  const token = sign({ id, uid, kind, ...extra, unit: key, level, h: g.h, q: p.q, choices, proof: hmac('ans:' + id + ':' + p.ans), exp: Date.now() + 10 * 60e3 });
  return { token, q: p.q, choices, unit: key, level, cycled: g.cycled, kind, ...extra };
}

// ---------- 공통 ----------
const res = (code, o) => ({ statusCode: code, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(o) });
const fail = (code, msg) => { const e = new Error(msg); e.code = code; throw e; };
async function loadState(uid) {
  const r = await sql`SELECT state FROM players WHERE user_id=${uid}`;
  if (r.length) return norm(r[0].state);
  const s = newState();
  await sql`INSERT INTO players(user_id,state) VALUES(${uid},${JSON.stringify(s)}) ON CONFLICT DO NOTHING`;
  return s;
}
const saveState = (uid, s) => sql`UPDATE players SET state=${JSON.stringify(s)}, updated_at=now() WHERE user_id=${uid}`;

exports.handler = async event => {
  try {
    const path = event.path.replace(/^\/(\.netlify\/functions\/api|api)/, '') || '/';
    const body = event.body ? JSON.parse(event.body) : {};
    const route = event.httpMethod + ' ' + path;
    const q = event.queryStringParameters || {};

    if (!process.env.APP_SECRET) fail(500, 'Netlify 환경변수 APP_SECRET이 없어요.');
    if (route === 'GET /health') {   // 설정 점검용: 사이트주소/api/health
      const out = { DATABASE_URL: !!process.env.DATABASE_URL, APP_SECRET: true, TEACHER_CODE: !!process.env.TEACHER_CODE };
      try { out.users = (await sql`SELECT count(*)::int n FROM users`)[0].n; out.db = 'ok'; }
      catch (e) { out.db = e.code === '42P01' ? 'schema.sql 미실행(테이블 없음)' : '연결 실패: ' + String(e.message).slice(0, 100); }
      return res(200, out);
    }

    if (route === 'POST /register') {
      const { username, name, password, teacherCode } = body;
      if (!/^[a-zA-Z0-9가-힣_-]{2,20}$/.test(username || '')) fail(400, '아이디는 2~20자(한글·영문·숫자)로 만들어 주세요.');
      if (!name || name.length > 20) fail(400, '이름을 입력해 주세요.');
      if (!password || password.length < 4) fail(400, '비밀번호는 4자 이상이에요.');
      if (!process.env.TEACHER_CODE) fail(500, 'Netlify 환경변수 TEACHER_CODE가 없어요.');
      if (!teacherCode) fail(403, '학생 계정은 선생님이 만들어 줘요. 선생님께 아이디를 받아 주세요.');
      if (teacherCode !== process.env.TEACHER_CODE) fail(403, '교사 인증 코드가 맞지 않아요.');
      const role = 'teacher';
      const dup = await sql`SELECT 1 FROM users WHERE username=${username}`;
      if (dup.length) fail(409, '이미 있는 아이디예요.');
      const u = (await sql`INSERT INTO users(username,name,pass_hash,role) VALUES(${username},${name},${hashPw(password)},${role}) RETURNING id`)[0];
      return res(200, { token: sign({ uid: u.id, role, exp: Date.now() + 7 * 864e5 }) });
    }
    if (route === 'POST /login') {
      const r = await sql`SELECT id,pass_hash,role FROM users WHERE username=${body.username || ''}`;
      if (!r.length || !checkPw(body.password || '', r[0].pass_hash)) fail(401, '아이디 또는 비밀번호가 맞지 않아요.');
      return res(200, { token: sign({ uid: r[0].id, role: r[0].role, exp: Date.now() + 7 * 864e5 }) });
    }

    // ----- 여기부터 로그인 필요 -----
    const auth = verify((event.headers.authorization || '').replace('Bearer ', ''));
    if (!auth) fail(401, '다시 로그인해 주세요.');
    const uid = auth.uid;

    if (route === 'GET /me') {
      const u = (await sql`SELECT id,name,username,role FROM users WHERE id=${uid}`)[0];
      if (!u) fail(401, '다시 로그인해 주세요.');
      const out = { user: u, upg: UPG, maxL: MAXL, units: Object.fromEntries(Object.entries(UNITS).map(([k, v]) => [k, v.label])) };
      if (u.role === 'student') { const s = tick(await loadState(uid)); await saveState(uid, s); out.state = pub(s); }
      return res(200, out);
    }
    if (route === 'POST /sync') { const s = tick(await loadState(uid)); await saveState(uid, s); return res(200, pub(s)); }

    if (route === 'POST /stack') {          // 블럭 하나를 피라미드에 쌓음
      const s = tick(await loadState(uid));
      if (s.tok < 1) { await saveState(uid, s); return res(200, { ok: false, state: pub(s) }); }
      s.tok -= 1;
      const p = P(s); s.coins += p.coinBlock; s.placed++; s.total++;
      let done = false, bonus = 0, q = null;
      if (s.placed >= need(s.stage)) { bonus = need(s.stage) * p.coinBlock * 3; s.coins += bonus; s.stage++; s.placed = 0; done = true; }
      else if (Math.random() < p.pBonus) {
        const level = [1, 2, 3].includes(+body.level) ? +body.level : 1;
        q = await issue(uid, pickUnit(body.unit), level, 'bonus');
      }
      await saveState(uid, s);
      return res(200, { ok: true, gain: p.coinBlock, done, bonus, q, state: pub(s) });
    }

    if (route === 'POST /problem') {        // 업그레이드 구매용 문제 (코인이 충분할 때만 받을 수 있음)
      const id = body.upg; if (!UPG[id]) fail(400, '없는 업그레이드예요.');
      const s = tick(await loadState(uid)), lv = s.up[id];
      if (lv >= MAXL) fail(400, '이미 최고 단계예요.');
      if (s.coins < upCost(id, lv)) fail(400, '코인이 부족해요.');
      return res(200, await issue(uid, pickUnit(body.unit), lv < 3 ? 1 : lv < 7 ? 2 : 3, 'shop', { upg: id, lvl: lv }));
    }

    if (route === 'POST /answer') {
      const p = verify(body.token);
      if (!p || p.uid !== uid) fail(400, '문제가 만료됐어요. 새 문제를 받아 주세요.');
      if (!p.choices.includes(body.choice)) fail(400, '선택지가 올바르지 않아요.');
      const s = tick(await loadState(uid));
      if (s.lastPid === p.id) fail(400, '이미 푼 문제예요.');
      s.lastPid = p.id;
      const answer = p.choices.find(c => hmac('ans:' + p.id + ':' + c) === p.proof);
      const correct = body.choice === answer;
      let reward = 0, bought = false;
      if (correct) s.ok[p.unit] = (s.ok[p.unit] || 0) + 1;
      if (p.kind === 'bonus') {
        if (correct) { reward = Math.round(P(s).coinBlock * 8 * [1, 1.6, 2.5][p.level - 1] * (1 + Math.min(s.streak, 10) * 0.1)); s.coins += reward; s.streak++; }
        else s.streak = 0;
      } else if (correct) {                 // 문제를 맞혔을 때만 업그레이드 완성
        const lv = s.up[p.upg];
        if (lv !== p.lvl) fail(400, '이미 구매한 업그레이드예요.');
        const c = upCost(p.upg, lv);
        if (s.coins < c) fail(400, '코인이 부족해요.');
        s.coins -= c; s.up[p.upg]++; bought = true;
      }
      await saveState(uid, s);
      await sql`INSERT INTO answers(user_id,unit,level,question,picked,answer,correct) VALUES(${uid},${p.unit},${p.level},${p.q},${body.choice},${answer},${correct})`;
      await sql`INSERT INTO seen(user_id,h) VALUES(${uid},${p.h}) ON CONFLICT DO NOTHING`;
      return res(200, { correct, answer, reward, bought, state: pub(s) });
    }

    // ----- 교사 전용 -----
    if (route.includes(' /teacher')) {
      const me = (await sql`SELECT role FROM users WHERE id=${uid}`)[0];
      if (!me || me.role !== 'teacher') fail(403, '교사만 볼 수 있어요.');
    }
    if (route === 'GET /teacher') {
      const us = await sql`SELECT u.id,u.username,u.name,u.group_id,p.state FROM users u LEFT JOIN players p ON p.user_id=u.id WHERE u.role='student' ORDER BY u.username`;
      const as = await sql`SELECT user_id,unit,count(*)::int n,sum(correct::int)::int ok FROM answers GROUP BY user_id,unit`;
      const students = us.map(u => {
        const st = u.state ? tick(norm(u.state)) : null, units = {};
        as.filter(a => a.user_id === u.id).forEach(a => (units[a.unit] = { n: a.n, ok: a.ok }));
        return { id: u.id, username: u.username, name: u.name, groupId: u.group_id, stage: st ? st.stage : 0, total: st ? st.total : 0, seen: u.state ? u.state.t : null, units };
      });
      return res(200, { students, units: Object.fromEntries(Object.entries(UNITS).map(([k, v]) => [k, v.label])) });
    }
    if (route === 'POST /teacher/students') {
      const list = Array.isArray(body.students) ? body.students.slice(0, 60) : [];
      const taken = new Set((await sql`SELECT username FROM users`).map(r => r.username));
      const results = []; let seq = 1;
      for (const s of list) {
        const name = String(s.name || '').trim(); let username = String(s.username || '').trim(), password = String(s.password || '').trim();
        const bad = m => results.push({ name, username, ok: false, error: m });
        if (!name || name.length > 20) { bad('이름을 확인해 주세요'); continue; }
        if (!username) { while (taken.has('s' + String(seq).padStart(2, '0'))) seq++; username = 's' + String(seq).padStart(2, '0'); }
        if (!password) password = String(crypto.randomInt(1000, 10000));
        if (!/^[a-zA-Z0-9가-힣_-]{2,20}$/.test(username)) { bad('아이디 형식 오류'); continue; }
        if (password.length < 4) { bad('비밀번호는 4자 이상'); continue; }
        if (taken.has(username)) { bad('이미 있는 아이디'); continue; }
        try {
          await sql`INSERT INTO users(username,name,pass_hash,role) VALUES(${username},${name},${hashPw(password)},'student')`;
          taken.add(username); results.push({ name, username, password, ok: true });
        } catch (e) { bad('저장 실패'); }
      }
      return res(200, { results });
    }
    if (route === 'GET /teacher/wrong') {
      const r = await sql`SELECT unit,question,picked,answer,created_at FROM answers WHERE user_id=${+q.uid} AND NOT correct ORDER BY id DESC LIMIT 20`;
      return res(200, { wrong: r });
    }
    if (route === 'POST /teacher/reset-password') {
      if (!body.password || body.password.length < 4) fail(400, '비밀번호는 4자 이상이에요.');
      await sql`UPDATE users SET pass_hash=${hashPw(body.password)} WHERE id=${+body.id} AND role='student'`;
      return res(200, { ok: true });
    }
    fail(404, '없는 주소예요.');
  } catch (e) {
    if (!e.code || typeof e.code !== 'number') console.error(e);
    if (typeof e.code === 'number') return res(e.code, { error: e.message });
    const msg = e.code === '42P01' ? '데이터베이스 테이블이 없어요. Neon SQL Editor에서 schema.sql을 실행해 주세요.'
      : '서버 오류: ' + String(e.message || e).slice(0, 120);
    return res(500, { error: msg });
  }
};

exports._t = { P, need, upCost, tick, newState, norm, sign, verify, hmac };
