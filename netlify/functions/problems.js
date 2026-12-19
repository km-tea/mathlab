const crypto = require('crypto');
const R = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const pick = a => a[R(0, a.length - 1)];
const gcd = (a, b) => (b ? gcd(b, a % b) : a);
const fr = (n, d) => { const g = gcd(n, d); n /= g; d /= g; return d === 1 ? String(n) : `${n}/${d}`; };
const num = x => String(+(+x).toFixed(3));
const comma = n => n.toLocaleString('en-US');
const shuffle = a => a.map(x => [Math.random(), x]).sort((x, y) => x[0] - y[0]).map(x => x[1]);
const mk = (q, ans, cands, fb) => {
  ans = String(ans);
  const w = [...new Set(cands.map(String))].filter(x => x !== ans && !/NaN|undefined|Infinity|^-/.test(x));
  for (let i = 0; w.length < 3 && i < 300; i++) { const x = String(fb()); if (x !== ans && !w.includes(x)) w.push(x); }
  return { q, ans, wrong: w.slice(0, 3) };
};
const sfx = (arr, s) => arr.map(x => x + s);

const UNITS = {
  frac: { label: '분수의 나눗셈', make(l) {
    const m = 3 + l * 2, t = R(0, 3), fb = () => fr(R(1, 30), R(2, 9));
    if (t === 0) { const b = R(2, m), d = R(2, m), a = R(1, b + (l > 1 ? 3 : -1)), c = R(1, d - 1);
      return mk(`${fr(a, b)} ÷ ${fr(c, d)} = ?`, fr(a * d, b * c), [fr(a * c, b * d), fr(b * c, a * d), fr(a * d + 1, b * c), fr(a * d, b * c + 1)], fb); }
    if (t === 1) { const b = R(2, m + 3), a = R(1, b + 2), n = R(2, 3 + l * 3);
      return mk(`${fr(a, b)} ÷ ${n} = ?`, fr(a, b * n), [fr(a * n, b), fr(a, b + n), fr(a + n, b), fr(a * n, b * n)], fb); }
    if (t === 2) { const d = R(2, m), c = R(1, d - 1), n = R(2, 5 + l * 5);
      return mk(`${n} ÷ ${fr(c, d)} = ?`, fr(n * d, c), [fr(n * c, d), fr(d, n * c), fr(n * d, c + 1), fr(n, c * d)], fb); }
    const b = R(2, m), d = R(2, m), a = R(1, b + 2), c = R(1, d - 1);
    return mk(`넓이가 ${fr(a, b)} m²인 직사각형의 가로가 ${fr(c, d)} m입니다. 세로는 몇 m일까요?`, fr(a * d, b * c) + 'm',
      sfx([fr(a * c, b * d), fr(b * c, a * d), fr(a * d + 1, b * c)], 'm'), () => fb() + 'm');
  } },
  dec: { label: '소수의 나눗셈', make(l) {
    const t = R(0, l === 1 ? 2 : 3);
    if (t === 0) { const b = pick(l === 3 ? [0.25, 0.75, 1.5, 2.5, 0.15, 1.25] : [0.2, 0.4, 0.5, 0.6, 0.8, 1.2]), r = l === 1 ? R(2, 20) : l === 2 ? R(11, 60) / 10 : R(11, 99) / 10;
      return mk(`${num(r * b)} ÷ ${b} = ?`, num(r), [num(r * 10), num(r / 10), num(r + 0.1), num(r * 2)], () => num(R(11, 300) / 10)); }
    if (t === 1) { const b = pick([0.5, 0.25, 0.2, 0.4, 0.8, 1.6, 2.5]), N = R(2, 10 + l * 20);
      return mk(`${N} ÷ ${b} = ?`, num(N / b), [num(N * b), num(N / b * 10), num(N / b / 10), num(N / b + 1)], () => num(R(11, 900) / 10)); }
    if (t === 2) { const b = pick([0.2, 0.3, 0.4, 0.5, 0.6, 0.8, 1.5]), k = R(3, 10 + l * 10);
      return mk(`길이가 ${num(k * b)} m인 끈을 ${b} m씩 자르면 모두 몇 도막이 될까요?`, k + '도막', [(k + 1) + '도막', (k - 1) + '도막', (k * 10) + '도막', num(k / 10) + '도막'], () => R(2, 120) + '도막'); }
    const d = pick([3, 6, 7, 9]); let N = R(10, 60); while (N % d === 0) N++;
    const v = N / d;
    return mk(`${N} ÷ ${d}의 몫을 반올림하여 소수 첫째 자리까지 나타내면?`, v.toFixed(1), [(Math.floor(v * 10) / 10).toFixed(1), (Math.ceil(v * 10) / 10).toFixed(1), v.toFixed(2), Math.round(v)], () => (R(10, 200) / 10).toFixed(1));
  } },
  prism: { label: '각기둥과 각뿔', make(l) {
    const n = R(3, [12, 20, 30][l - 1]), P = R(0, 1) === 0, nm = P ? `${n}각기둥` : `${n}각뿔`, kind = P ? '각기둥' : '각뿔';
    const f = P ? n + 2 : n + 1, e = P ? 3 * n : 2 * n, v = P ? 2 * n : n + 1, t = R(0, l === 1 ? 3 : 4), fb = () => R(3, 90) + '개';
    if (t < 3) { const [lab, val] = [['면의 수', f], ['모서리의 수', e], ['꼭짓점의 수', v]][t];
      return mk(`${nm}의 ${lab}는 몇 개일까요?`, val + '개', sfx([f, e, v, val + 1, val - 1, val + 2], '개'), fb); }
    const [lab, val, ans] = t === 3 ? ['모서리', e, n] : ['꼭짓점', v, n];
    return mk(`${lab}가 ${val}개인 ${kind}은 몇 ${kind}일까요?`, ans + kind, [(ans + 1) + kind, (ans - 1) + kind, (ans + 2) + kind, (val) + kind], () => R(3, 20) + kind);
  } },
  ratio: { label: '비와 비율', make(l) {
    const t = R(0, 4), fbp = () => R(1, 99) + '%';
    if (t === 0) { const B = pick(l === 1 ? [10, 20, 25, 50] : l === 2 ? [4, 5, 8, 20, 25] : [8, 16, 40, 80, 125]), A = R(1, B - 1), p = A / B * 100;
      return mk(`비교하는 양이 ${A}, 기준량이 ${B}일 때 비율을 백분율로 나타내면?`, num(p) + '%', [num((B - A) / B * 100) + '%', num(A / B) + '%', num(p * 10) + '%', num(B / A * 100) + '%'], fbp); }
    if (t === 1) { const B = pick([2, 4, 5, 8, 10, 20, 25, 40, 50]), A = R(1, B * (l > 1 ? 2 : 1) - 1);
      return mk(`${A} : ${B}의 비율을 소수로 나타내면?`, num(A / B), [num(B / A), num(A / B * 10), num(A / B / 10), num(A / B * 100)], () => num(R(1, 300) / 100)); }
    if (t === 2) { const P = R(5, 100) * 100, p = pick(l === 1 ? [10, 20, 50] : [5, 10, 15, 20, 25, 30, 40]);
      return mk(`정가가 ${comma(P)}원인 물건을 ${p}% 할인하여 팔 때, 판매 가격은?`, comma(P * (100 - p) / 100) + '원', [comma(P * p / 100) + '원', comma(P * (100 + p) / 100) + '원', comma(P - p) + '원'], () => comma(R(5, 100) * 100) + '원'); }
    if (t === 3) { const p = pick([5, 8, 10, 12, 15, 20, 25]), W = pick([100, 200, 300, 400, 500]);
      return mk(`소금 ${W * p / 100} g이 녹아 있는 소금물 ${W} g의 진하기는 몇 %일까요?`, p + '%', [num(W * p / 100 / (W - W * p / 100) * 100) + '%', (100 - p) + '%', num(p / 10) + '%', (p * 2) + '%'], fbp); }
    const B = pick([20, 25, 40, 50, 80, 200]), A = R(1, Math.floor(B * 1.5));
    return mk(`${A}은(는) ${B}의 몇 %일까요?`, num(A / B * 100) + '%', [num(B / A * 100) + '%', num(A / B) + '%', num(A / B * 10) + '%', num((B - A) / B * 100) + '%'], fbp);
  } },
  cuboid: { label: '직육면체의 부피와 겉넓이', make(l) {
    const D = () => R(2, [9, 14, 22][l - 1]), a = D(), b = D(), c = D(), t = R(0, l === 1 ? 2 : 4), S = 2 * (a * b + b * c + c * a);
    if (t === 0) return mk(`가로 ${a} cm, 세로 ${b} cm, 높이 ${c} cm인 직육면체의 부피는?`, a * b * c + ' cm³', sfx([a * b + c, a + b + c, a * b * c * 2, a * b * c + a], ' cm³'), () => R(10, 3000) + ' cm³');
    if (t === 1) return mk(`가로 ${a} cm, 세로 ${b} cm, 높이 ${c} cm인 직육면체의 겉넓이는?`, S + ' cm²', sfx([a * b * c, S / 2, a * b + b * c + c * a + a, 2 * (a + b + c)], ' cm²'), () => R(20, 1500) + ' cm²');
    if (t === 2) { const e = R(2, [8, 12, 20][l - 1]);
      return R(0, 1) ? mk(`한 모서리의 길이가 ${e} cm인 정육면체의 부피는?`, e ** 3 + ' cm³', sfx([e * e * 6, e * 3, e * e, e ** 3 + e], ' cm³'), () => R(8, 8000) + ' cm³')
        : mk(`한 모서리의 길이가 ${e} cm인 정육면체의 겉넓이는?`, 6 * e * e + ' cm²', sfx([e ** 3, e * e * 4, e * e, 12 * e], ' cm²'), () => R(24, 2400) + ' cm²'); }
    if (t === 3) { const k = R(2, 9);
      return R(0, 1) ? mk(`${k} m³ = □ cm³`, comma(k * 1e6) + ' cm³', [comma(k * 1e3), comma(k * 1e4), comma(k * 1e5), comma(k * 1e7)].map(x => x + ' cm³'), () => comma(R(2, 99) * 1000) + ' cm³')
        : mk(`${comma(k * 1e6)} cm³ = □ m³`, k + ' m³', [k * 10, k * 100, num(k / 10), num(k / 100)].map(x => x + ' m³'), () => R(1, 99) + ' m³'); }
    return mk(`부피가 ${a * b * c} cm³이고 가로가 ${a} cm, 세로가 ${b} cm인 직육면체의 높이는?`, c + ' cm', sfx([a * b, a * b * c / a, a + b, c + 1, c * 2], ' cm'), () => R(1, 30) + ' cm');
  } },
  prop: { label: '비례식', make(l) {
    let a = R(1, 9), b = R(1, 9); const k = R(2, l * 4 + 3), t = R(0, 4), fb = () => R(2, 90);
    if (t === 0) return mk(`${a} : ${b} = ${a * k} : □`, b * k, [b * k + a, a * b, b + k, a * k / b | 0, b * k - 1], fb);
    if (t === 1) return mk(`${a} : ${b} = □ : ${b * k}`, a * k, [a * k + b, a * b, a + k, a * k - 1], fb);
    if (t === 2) { while (gcd(a, b) !== 1 || a === b) { a = R(1, 9); b = R(1, 9); }
      const kk = R(2, 5), x = l > 1 ? num(a * kk / 10) : a * kk, y = l > 1 ? num(b * kk / 10) : b * kk;
      return mk(`${x} : ${y}를 가장 간단한 자연수의 비로 나타내면?`, `${a} : ${b}`, [`${b} : ${a}`, `${a + 1} : ${b}`, `${a} : ${b + 1}`, `${a * kk} : ${b}`, `${a} : ${b * kk}`], () => `${R(1, 9)} : ${R(1, 9)}`); }
    if (t === 3) return mk(`사진의 가로와 세로의 비가 ${a} : ${b}입니다. 가로가 ${a * k} cm이면 세로는 몇 cm일까요?`, b * k + ' cm', sfx([b * k + a, a * b, a * k * b, b * k - 1], ' cm'), () => R(2, 90) + ' cm');
    const outer = R(0, 1) === 0;
    return mk(`비례식 ${a} : ${b} = ${a * k} : ${b * k}에서 ${outer ? '외항' : '내항'}의 곱은?`, a * b * k, [outer ? b * a * k * k / k + a : a * k * a, a * a * k, b * b * k, a + b * k, a * k + b * k], fb);
  } },
  split: { label: '비례배분', make(l) {
    const it = pick(['사탕', '구슬', '색종이', '스티커', '연필', '쿠키']), c3 = l === 3;
    let parts; do { parts = [R(1, 6), R(1, 6)]; if (c3) parts.push(R(1, 6)); } while (new Set(parts).size === 1);
    const S = parts.reduce((x, y) => x + y), k = R(2, l * 4 + 6), N = k * S, nm = ['가', '나', '다'], ratio = parts.join(' : '), who = nm.slice(0, parts.length).join(', ');
    const t = R(0, 2), fb = () => R(2, N);
    if (t === 0) { const i = R(0, parts.length - 1);
      return mk(`${it} ${N}개를 ${who}에게 ${ratio}로 나누어 줄 때, ${nm[i]}는 몇 개를 받을까요?`, k * parts[i], [k * parts[(i + 1) % parts.length], Math.round(N / parts[i]), k * parts[i] + k, N - k * parts[i]], fb); }
    if (t === 1) { const d = Math.max(...parts) - Math.min(...parts);
      return mk(`${it} ${N}개를 ${who}에게 ${ratio}로 나누어 줄 때, 가장 많이 받는 사람과 가장 적게 받는 사람의 ${it} 수의 차는?`, k * d, [d, k * S, k * d + k, N - k * d], fb); }
    const i = R(0, parts.length - 1);
    return mk(`${who}에게 ${it}를 ${ratio}로 나누어 주었더니 ${nm[i]}가 ${k * parts[i]}개를 받았습니다. 나누어 준 ${it}는 모두 몇 개일까요?`, N, [N + k, N - k, k * parts[i] * S, k * parts[i] + S], fb);
  } },
  circle: { label: '원의 넓이', make(l) {
    const PI = 3.14, r = R(2, [20, 40, 70][l - 1]), d = r * 2, t = R(0, 5), fb = () => num(R(100, 9000) / 100);
    if (t === 0) return mk(`지름이 ${d} cm인 원의 원주는 몇 cm일까요? (원주율 3.14)`, num(d * PI) + ' cm', sfx([r * PI, d * d * PI, r * r * PI, d * PI * 2].map(num), ' cm'), () => fb() + ' cm');
    if (t === 1) return mk(`반지름이 ${r} cm인 원의 원주는 몇 cm일까요? (원주율 3.14)`, num(2 * r * PI) + ' cm', sfx([r * PI, r * r * PI, 4 * r * r * PI, r * 2].map(num), ' cm'), () => fb() + ' cm');
    if (t === 2) return mk(`반지름이 ${r} cm인 원의 넓이는 몇 cm²일까요? (원주율 3.14)`, num(r * r * PI) + ' cm²', sfx([2 * r * PI, d * d * PI, r * PI, r * r].map(num), ' cm²'), () => fb() + ' cm²');
    if (t === 3) return mk(`지름이 ${d} cm인 원의 넓이는 몇 cm²일까요? (원주율 3.14)`, num(r * r * PI) + ' cm²', sfx([d * d * PI, d * PI, 2 * r * PI, r * PI].map(num), ' cm²'), () => fb() + ' cm²');
    if (t === 4) return mk(`원주가 ${num(d * PI)} cm인 원의 지름은 몇 cm일까요? (원주율 3.14)`, d + ' cm', sfx([r, d * PI, r * PI, d + 2, d * 2], ' cm'), () => R(2, 60) + ' cm');
    return mk(`넓이가 ${num(r * r * PI)} cm²인 원의 반지름은 몇 cm일까요? (원주율 3.14)`, r + ' cm', sfx([d, r * r, r + 2, num(r * r * PI / 2)], ' cm'), () => R(2, 40) + ' cm');
  } },
  cyl: { label: '원기둥·원뿔·구', make(l) {
    const PI = 3.14, r = R(1, [9, 14, 24][l - 1]), h = R(2, [15, 25, 40][l - 1]), t = R(0, l === 1 ? 1 : 2), fb = () => num(R(100, 9000) / 100);
    if (t === 0) return mk(`밑면의 반지름이 ${r} cm, 높이가 ${h} cm인 원기둥의 전개도에서 옆면의 가로는 몇 cm일까요? (원주율 3.14)`, num(2 * r * PI) + ' cm', sfx([r * PI, h, r * r * PI, 2 * r].map(num), ' cm'), () => fb() + ' cm');
    if (t === 1) return mk(`밑면의 반지름이 ${r} cm, 높이가 ${h} cm인 원기둥의 옆면의 넓이는 몇 cm²일까요? (원주율 3.14)`, num(2 * r * PI * h) + ' cm²', sfx([r * r * PI * h, r * PI * h, 2 * r * PI, 2 * r * h].map(num), ' cm²'), () => fb() + ' cm²');
    return mk(`밑면의 반지름이 ${r} cm, 높이가 ${h} cm인 원기둥의 겉넓이는 몇 cm²일까요? (원주율 3.14)`, num(2 * PI * r * r + 2 * PI * r * h) + ' cm²', sfx([2 * PI * r * h, 2 * PI * r * r, PI * r * r + 2 * PI * r * h, PI * r * r * h].map(num), ' cm²'), () => fb() + ' cm²');
  } },
};

const hashQ = (key, q) => key + ':' + crypto.createHash('md5').update(q).digest('hex').slice(0, 10);
function genUnique(key, level, seen) {
  for (let i = 0; i < 60; i++) { const p = UNITS[key].make(level), h = hashQ(key, p.q); if (!seen.has(h)) return { p, h, cycled: false }; }
  const p = UNITS[key].make(level); return { p, h: hashQ(key, p.q), cycled: true };
}
module.exports = { UNITS, genUnique, R, shuffle };
