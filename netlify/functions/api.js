const { neon } = require('@neondatabase/serverless');
const crypto = require('crypto');
let _sql;
const sql = (...a) => {
  if (!process.env.DATABASE_URL) fail(500, 'Netlify 환경변수 DATABASE_URL이 없어요. 설정 후 Deploys에서 다시 배포해 주세요.');
  return (_sql = _sql || neon(process.env.DATABASE_URL))(...a);
};
const SECRET = process.env.APP_SECRET;

// ---------- 게임 설정 (가격·생산량·연구 효과는 서버가 기준) ----------
const GENS = [
  { name: '계산기', base: 15, rate: 0.2, unit: null },
  { name: '주판', base: 120, rate: 1.5, unit: null },
  { name: '분수 피자집', base: 1300, rate: 10, unit: 'frac' },
  { name: '소수 저울', base: 14000, rate: 60, unit: 'dec' },
  { name: '도형 공방', base: 160000, rate: 340, unit: 'prism' },
  { name: '비율 연구소', base: 1.8e6, rate: 2000, unit: 'ratio' },
  { name: '부피 창고', base: 2e7, rate: 12000, unit: 'cuboid' },
  { name: '비례 공장', base: 2.5e8, rate: 70000, unit: 'prop' },
  { name: '나눔 시장', base: 3e9, rate: 4e5, unit: 'split' },
  { name: '원 놀이공원', base: 4e10, rate: 2.5e6, unit: 'circle' },
  { name: '원기둥 타워', base: 6e11, rate: 1.5e7, unit: 'cyl' },
  { name: '수학 도시', base: 1e13, rate: 1e8, unit: null },
];
const costOf = (i, owned) => Math.floor(GENS[i].base * Math.pow(1.15, owned));
const MILESTONES = [10, 25, 50, 100, 200];   // 일꾼이 이만큼 모이면 그 일꾼 생산 ×2 (자동)

// 연구(업그레이드): 코인 + 조건(일꾼 수 / 단원 정답 수)
const UPS = [];
GENS.forEach((g, i) => {
  UPS.push({ id: `g${i}a`, name: `${g.name} 연구 I`, desc: `${g.name} 생산 ×2`, cost: g.base * 40, req: { own: [i, 5] }, gen: i });
  UPS.push({ id: `g${i}b`, name: `${g.name} 연구 II`, desc: `${g.name} 생산 ×3`, cost: g.base * 2000, req: { own: [i, 25], ok: g.unit ? [g.unit, 15] : ['all', 40] }, after: `g${i}a`, gen: i });
});
UPS.push(
  { id: 'rew1', name: '정답 보상 강화 I', desc: '문제 정답 보상 ×1.5', cost: 5e3, req: { ok: ['all', 10] } },
  { id: 'rew2', name: '정답 보상 강화 II', desc: '문제 정답 보상 ×2', cost: 5e6, req: { ok: ['all', 50] }, after: 'rew1' },
  { id: 'rew3', name: '정답 보상 강화 III', desc: '문제 정답 보상 ×3', cost: 5e9, req: { ok: ['all', 200] }, after: 'rew2' },
  { id: 'bt1', name: '부스트 연장 I', desc: '정답 부스트 시간 +30초', cost: 2e4, req: { ok: ['all', 15] } },
  { id: 'bt2', name: '부스트 연장 II', desc: '정답 부스트 시간 +30초', cost: 2e7, req: { ok: ['all', 60] }, after: 'bt1' },
  { id: 'bt3', name: '부스트 연장 III', desc: '정답 부스트 시간 +60초', cost: 2e10, req: { ok: ['all', 150] }, after: 'bt2' },
  { id: 'bm', name: '부스트 증폭', desc: '부스트가 2배에서 3배로', cost: 1e6, req: { ok: ['all', 30] } },
  { id: 'all1', name: '연구소 확장 I', desc: '모든 생산 ×1.25', cost: 5e4, req: { ok: ['all', 20] } },
  { id: 'all2', name: '연구소 확장 II', desc: '모든 생산 ×1.25', cost: 5e7, req: { ok: ['all', 80] }, after: 'all1' },
  { id: 'all3', name: '연구소 확장 III', desc: '모든 생산 ×1.25', cost: 5e10, req: { ok: ['all', 250] }, after: 'all2' },
  { id: 'off1', name: '야간 근무 I', desc: '접속하지 않아도 최대 12시간 생산', cost: 1e5, req: { ok: ['all', 20] } },
  { id: 'off2', name: '야간 근무 II', desc: '접속하지 않아도 최대 24시간 생산', cost: 1e8, req: { ok: ['all', 100] }, after: 'off1' },
  { id: 'str1', name: '연속 정답 달인', desc: '연속 정답 보너스 상한 10 → 20', cost: 1e5, req: { ok: ['all', 40] } },
);
const has = (s, id) => s.ups.includes(id);
const okCount = (s, u) => (u === 'all' ? Object.values(s.ok).reduce((a, b) => a + b, 0) : s.ok[u] || 0);
function canBuy(s, u) {
  if (has(s, u.id)) return '이미 산 연구예요.';
  if (u.after && !has(s, u.after)) return '앞 단계 연구가 먼저 필요해요.';
  const r = u.req || {};
  if (r.own && s.gens[r.own[0]] < r.own[1]) return '일꾼이 더 필요해요.';
  if (r.ok && okCount(s, r.ok[0]) < r.ok[1]) return '문제를 더 맞혀야 해요.';
  return null;
}
const bmul = s => (has(s, 'bm') ? 3 : 2);
const boostSec = s => 60 + (has(s, 'bt1') ? 30 : 0) + (has(s, 'bt2') ? 30 : 0) + (has(s, 'bt3') ? 60 : 0);
const rewMult = s => (has(s, 'rew1') ? 1.5 : 1) * (has(s, 'rew2') ? 2 : 1) * (has(s, 'rew3') ? 3 : 1);
function rateOf(s) {
  let gm = 1 + 0.1 * s.medals;
  ['all1', 'all2', 'all3'].forEach(id => { if (has(s, id)) gm *= 1.25; });
  return gm * GENS.reduce((a, g, i) => {
    const n = s.gens[i]; if (!n) return a;
    let m = Math.pow(2, MILESTONES.filter(x => n >= x).length);
    if (has(s, `g${i}a`)) m *= 2;
    if (has(s, `g${i}b`)) m *= 3;
    return a + n * g.rate * m;
  }, 0);
}
const newState = () => ({ coins: 0, gens: GENS.map(() => 0), ups: [], ok: {}, life: 0, medals: 0, runs: 0, t: Date.now(), boostUntil: 0, streak: 0, lastPid: '' });
const norm = o => { const s = { ...newState(), ...o }; while (s.gens.length < GENS.length) s.gens.push(0); return s; };
function tick(s, now = Date.now()) {
  const capH = has(s, 'off2') ? 24 : has(s, 'off1') ? 12 : 8;
  const from = Math.max(s.t, now - capH * 3600e3);
  const sec = Math.max(0, (now - from) / 1000);
  const boosted = Math.max(0, Math.min(now, s.boostUntil) - from) / 1000;
  const e = rateOf(s) * (sec + boosted * (bmul(s) - 1));
  s.coins += e; s.life += e; s.t = now;
  return s;
}
const gainOf = s => Math.floor(Math.cbrt(s.life / 1e7));
const pub = s => ({ coins: s.coins, gens: s.gens, ups: s.ups, ok: s.ok, medals: s.medals, life: s.life, gain: gainOf(s), boostUntil: s.boostUntil, bmul: bmul(s), streak: s.streak, t: s.t, rate: rateOf(s), now: Date.now() });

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
      const out = { user: u, gens: GENS, ups: UPS, units: Object.fromEntries(Object.entries(UNITS).map(([k, v]) => [k, v.label])) };
      if (u.role === 'student') { const s = tick(await loadState(uid)); await saveState(uid, s); out.state = pub(s); }
      return res(200, out);
    }
    if (route === 'POST /sync') { const s = tick(await loadState(uid)); await saveState(uid, s); return res(200, pub(s)); }

    if (route === 'POST /buy') {
      const i = +body.gen, n = body.n === 10 ? 10 : 1;
      if (!GENS[i]) fail(400, '없는 일꾼이에요.');
      const s = tick(await loadState(uid));
      for (let k = 0; k < n; k++) {
        const c = costOf(i, s.gens[i]);
        if (s.coins < c) { if (k === 0) fail(400, '코인이 부족해요.'); break; }
        s.coins -= c; s.gens[i]++;
      }
      await saveState(uid, s); return res(200, pub(s));
    }

    if (route === 'POST /problem') {
      const keys = Object.keys(UNITS);
      const key = body.unit === 'mix' ? keys[R(0, keys.length - 1)] : UNITS[body.unit] ? body.unit : keys[0];
      const level = [1, 2, 3].includes(+body.level) ? +body.level : 1;
      const seen = new Set((await sql`SELECT h FROM seen WHERE user_id=${uid} AND h LIKE ${key + ':%'}`).map(r => r.h));
      const g = genUnique(key, level, seen);               // 이미 푼 문제는 건너뛰고 새 문제만 뽑음
      if (g.cycled) await sql`DELETE FROM seen WHERE user_id=${uid} AND h LIKE ${key + ':%'}`;   // 한 바퀴 다 풀면 다시 섞기
      const p = g.p, id = crypto.randomBytes(6).toString('hex'), choices = shuffle([p.ans, ...p.wrong]);
      const token = sign({ id, uid, unit: key, level, h: g.h, q: p.q, choices, proof: hmac('ans:' + id + ':' + p.ans), exp: Date.now() + 5 * 60e3 });
      return res(200, { token, q: p.q, choices, unit: key, level, cycled: g.cycled });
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
      let reward = 0;
      if (correct) {
        const mult = [1, 1.6, 2.5][p.level - 1], cap = has(s, 'str1') ? 20 : 10;
        reward = Math.round(Math.max(100, rateOf(s) * 45) * mult * (1 + Math.min(s.streak, cap) * 0.1) * rewMult(s));
        s.coins += reward; s.life += reward; s.streak++; s.ok[p.unit] = (s.ok[p.unit] || 0) + 1;
        const now = Date.now(); s.boostUntil = Math.min(Math.max(s.boostUntil, now) + boostSec(s) * 1000, now + 10 * 60e3);
      } else s.streak = 0;
      await saveState(uid, s);
      await sql`INSERT INTO answers(user_id,unit,level,question,picked,answer,correct) VALUES(${uid},${p.unit},${p.level},${p.q},${body.choice},${answer},${correct})`;
      await sql`INSERT INTO seen(user_id,h) VALUES(${uid},${p.h}) ON CONFLICT DO NOTHING`;
      return res(200, { correct, answer, reward, state: pub(s) });
    }

    if (route === 'POST /upgrade') {
      const u = UPS.find(x => x.id === body.id); if (!u) fail(400, '없는 연구예요.');
      const s = tick(await loadState(uid)), why = canBuy(s, u); if (why) fail(400, why);
      if (s.coins < u.cost) fail(400, '코인이 부족해요.');
      s.coins -= u.cost; s.ups.push(u.id);
      await saveState(uid, s); return res(200, pub(s));
    }

    if (route === 'POST /prestige') {
      const s = tick(await loadState(uid)), gain = gainOf(s);
      if (gain < 1) fail(400, '아직 메달을 받을 수 없어요.');
      s.medals += gain; s.runs++;
      Object.assign(s, { coins: 0, gens: GENS.map(() => 0), ups: [], life: 0, boostUntil: 0, t: Date.now() });
      await saveState(uid, s); return res(200, pub(s));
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
        return { id: u.id, username: u.username, name: u.name, groupId: u.group_id, coins: st ? st.coins : 0, rate: st ? rateOf(st) : 0, seen: u.state ? u.state.t : null, units };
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

exports._t = { rateOf, tick, UPS, GENS, canBuy, norm, newState, gainOf };
