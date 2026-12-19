const { neon } = require('@neondatabase/serverless');
const crypto = require('crypto');
let _sql;
const sql = (...a) => {
  if (!process.env.DATABASE_URL) fail(500, 'Netlify 환경변수 DATABASE_URL이 없어요. 설정 후 Deploys에서 다시 배포해 주세요.');
  return (_sql = _sql || neon(process.env.DATABASE_URL))(...a);
};
const SECRET = process.env.APP_SECRET;

// ---------- 게임 설정 (가격·생산량은 서버가 기준) ----------
const GENS = [
  { name: '계산기', base: 15, rate: 0.2 },
  { name: '주판', base: 120, rate: 1.5 },
  { name: '분수 피자집', base: 1300, rate: 10 },
  { name: '도형 공방', base: 14000, rate: 60 },
  { name: '그래프 탑', base: 160000, rate: 340 },
  { name: '비율 연구소', base: 1800000, rate: 2000 },
];
const costOf = (i, owned) => Math.floor(GENS[i].base * Math.pow(1.15, owned));
const rateOf = s => s.gens.reduce((a, n, i) => a + n * GENS[i].rate, 0);
const newState = () => ({ coins: 0, gens: GENS.map(() => 0), t: Date.now(), boostUntil: 0, streak: 0, lastPid: '' });
function tick(s, now = Date.now()) {            // 접속 안 한 시간도 최대 8시간까지 계산
  const from = Math.max(s.t, now - 8 * 3600e3);
  const sec = Math.max(0, (now - from) / 1000);
  const boosted = Math.max(0, Math.min(now, s.boostUntil) - from) / 1000;
  s.coins += rateOf(s) * (sec + boosted);
  s.t = now;
  return s;
}
const pub = s => ({ coins: s.coins, gens: s.gens, boostUntil: s.boostUntil, streak: s.streak, t: s.t, rate: rateOf(s), now: Date.now() });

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

// ---------- 문제 생성 (6학년 수학) ----------
const R = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const gcd = (a, b) => (b ? gcd(b, a % b) : a);
const fr = (n, d) => { const g = gcd(n, d); n /= g; d /= g; return d === 1 ? String(n) : `${n}/${d}`; };
const num = x => String(+x.toFixed(3));
const shuffle = a => a.map(x => [Math.random(), x]).sort((x, y) => x[0] - y[0]).map(x => x[1]);
const mk = (q, ans, cands, fb) => {
  ans = String(ans);
  const w = [...new Set(cands.map(String))].filter(x => x !== ans);
  while (w.length < 3) { const x = String(fb()); if (x !== ans && !w.includes(x)) w.push(x); }
  return { q, ans, wrong: w.slice(0, 3) };
};
const UNITS = {
  frac: { label: '분수의 나눗셈', make(l) {
    const m = 3 + l * 2, b = R(2, m), d = R(2, m), a = R(1, b + (l > 1 ? 3 : -1) || 1), c = R(1, d - 1 || 1);
    return mk(`${fr(a, b)} ÷ ${fr(c, d)} = ?`, fr(a * d, b * c),
      [fr(a * c, b * d), fr(b * c, a * d), fr(a * d + 1, b * c), fr(a * d, b * c + 1)], () => fr(R(1, 20), R(2, 9)));
  } },
  dec: { label: '소수의 나눗셈', make(l) {
    const bs = l === 3 ? [0.25, 0.75, 1.5, 2.5] : [0.2, 0.4, 0.5, 0.6, 0.8];
    const b = bs[R(0, bs.length - 1)], r = l === 1 ? R(2, 20) : l === 2 ? R(11, 60) / 10 : R(11, 99) / 10;
    return mk(`${num(r * b)} ÷ ${b} = ?`, num(r), [num(r * 10), num(r / 10), num(r + 0.1), num(r * 2)], () => num(R(11, 300) / 10));
  } },
  ratio: { label: '비와 비율', make(l) {
    const bs = l === 1 ? [10, 20, 25, 50] : l === 2 ? [4, 5, 8, 20, 25] : [8, 16, 40, 80, 125];
    const B = bs[R(0, bs.length - 1)], A = R(1, B - 1), p = A / B * 100;
    return mk(`비교하는 양이 ${A}, 기준량이 ${B}일 때 비율을 백분율로 나타내면?`, num(p) + '%',
      [num((B - A) / B * 100) + '%', num(A / B) + '%', num(p * 10) + '%', num(B / A * 100) + '%'], () => R(1, 99) + '%');
  } },
  split: { label: '비례배분', make(l) {
    const a = R(1, 5), b = R(1, 5), c = l === 3 ? R(1, 5) : 0, k = R(2, l * 4 + 4), N = k * (a + b + c);
    const ratio = c ? `${a} : ${b} : ${c}` : `${a} : ${b}`;
    return mk(`사탕 ${N}개를 ${ratio}로 나눌 때, 맨 앞 몫은 몇 개일까요?`, k * a,
      [k * b, k * (a + b + c) - k * a, k * a + k, Math.round(N / a)], () => R(2, N));
  } },
};

// ---------- 공통 ----------
const res = (code, o) => ({ statusCode: code, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(o) });
const fail = (code, msg) => { const e = new Error(msg); e.code = code; throw e; };
async function loadState(uid) {
  const r = await sql`SELECT state FROM players WHERE user_id=${uid}`;
  if (r.length) return r[0].state;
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
      const out = { user: u, gens: GENS, units: Object.fromEntries(Object.entries(UNITS).map(([k, v]) => [k, v.label])) };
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
      const unit = UNITS[body.unit] ? body.unit : 'frac', level = [1, 2, 3].includes(+body.level) ? +body.level : 1;
      const p = UNITS[unit].make(level), id = crypto.randomBytes(6).toString('hex');
      const choices = shuffle([p.ans, ...p.wrong]);
      // 정답은 토큰에 들어 있지 않고, 서버 비밀키로 만든 증표(proof)만 들어 있어 학생이 알아낼 수 없음
      const token = sign({ id, uid, unit, level, q: p.q, choices, proof: hmac('ans:' + id + ':' + p.ans), exp: Date.now() + 5 * 60e3 });
      return res(200, { token, q: p.q, choices, unit, level });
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
        const mult = [1, 1.6, 2.5][p.level - 1];
        reward = Math.round(Math.max(100, rateOf(s) * 45) * mult * (1 + Math.min(s.streak, 10) * 0.1));
        s.coins += reward; s.streak++;
        const now = Date.now(); s.boostUntil = Math.min(Math.max(s.boostUntil, now) + 60e3, now + 10 * 60e3);
      } else s.streak = 0;
      await saveState(uid, s);
      await sql`INSERT INTO answers(user_id,unit,level,question,picked,answer,correct) VALUES(${uid},${p.unit},${p.level},${p.q},${body.choice},${answer},${correct})`;
      return res(200, { correct, answer, reward, state: pub(s) });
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
        const st = u.state ? tick(u.state) : null, units = {};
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
