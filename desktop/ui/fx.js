/* Частицы поверх окна: снег, пепел, листья, дождь. Новые всегда появляются сверху, старые долетают до низа,
   поэтому смена темы происходит постепенно. Здесь же угадывание настроения песни. */
(() => {
  const TYPES = {
    snow: { n: 150, vy: [35, 85], wy: [150, 270], wx: [230, 390], sway: 22, size: [1.6, 4.6] },
    ash: { n: 90, vy: [22, 55], wy: [110, 210], wx: [200, 360], sway: 34, size: [1.4, 4.2] },
    leaves: { n: 26, vy: [45, 95], wy: [140, 240], wx: [260, 430], sway: 55, size: [8, 15] },
    rain: { n: 210, vy: [620, 900], wy: [950, 1300], wx: [380, 520], sway: 0, size: [11, 22] }
  };
  const LEAF = ['#d9822b', '#c4461f', '#e0b23a', '#9c5a24', '#b8321f'];
  /* снежинка радиусом 1: шесть лучей, у крупных с веточками */
  const STAR = new Path2D(), FLAKE = new Path2D();
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3, c = Math.cos(a), n = Math.sin(a);
    for (const path of [STAR, FLAKE]) { path.moveTo(0, 0); path.lineTo(c, n); }
    for (const side of [-.8, .8]) { FLAKE.moveTo(c * .52, n * .52); FLAKE.lineTo(c * .52 + Math.cos(a + side) * .36, n * .52 + Math.sin(a + side) * .36); }
  }
  const rnd = (a, b) => a + Math.random() * (b - a), pick = a => a[Math.random() * a.length | 0];
  let cv, g, W = 0, H = 0, list = [], types = [], windy = 0, wind = 0, raf = 0, last = 0;
  const owed = {}, born = {};
  // новая тема в первые секунды летит быстрее, чтобы не ждать, пока первые долетят до низа, потом успокаивается
  const RUSH = { snow: 6, ash: 8, leaves: 5, rain: 1 };
  const rush = (type, ms) => types.includes(type) ? 1 + (RUSH[type] - 1) * Math.exp(-(ms - born[type]) / 2000) : RUSH[type] > 1 ? 3 : 1; // старая тема тоже уходит быстрее

  function size() {
    if (!cv) return; const k = devicePixelRatio || 1; W = innerWidth; H = innerHeight;
    cv.width = Math.round(W * k); cv.height = Math.round(H * k); g.setTransform(k, 0, 0, k, 0, 0);
  }
  function make(type) {
    const t = TYPES[type], r = Math.random(), vy = rnd(...t.vy), wy = rnd(...t.wy), wx = rnd(...t.wx);
    const drift = wind * H * wx / wy; // при ветре летит наискосок, поэтому часть появляется левее окна
    return { type, x: rnd(-drift, W), y: rnd(-40, -10), s: t.size[0] + r * (t.size[1] - t.size[0]), vy, wy, wx, sway: t.sway * rnd(.4, 1), ph: rnd(0, 6.3), f: rnd(.6, 1.8), a: rnd(0, 6.3), va: rnd(-1.6, 1.6), c: pick(LEAF), ember: Math.random() < .12 };
  }
  function draw(p, dark, vx, vy) {
    const s = p.s;
    if (p.type === 'snow') {
      const r = Math.max(4, s * 2); // того же размера, что прежний кружок вместе с ореолом
      g.save(); g.translate(p.x, p.y); g.rotate(p.a * .5); g.scale(r, r);
      g.strokeStyle = dark ? '#fff' : '#6a97d1'; g.globalAlpha = .6 + .38 * s / 4.6; g.lineWidth = Math.max(1, r * .15) / r; g.lineCap = 'round';
      g.stroke(r < 5.5 ? STAR : FLAKE); g.restore();
    } else if (p.type === 'rain') {
      const l = Math.hypot(vx, vy) || 1;
      g.strokeStyle = dark ? '#a9cdf5' : '#3f73b5'; g.globalAlpha = .22 + .3 * (s - 11) / 11; g.lineWidth = 1.2;
      g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x - vx / l * s, p.y - vy / l * s); g.stroke();
    } else {
      g.save(); g.translate(p.x, p.y); g.rotate(p.a); g.scale(Math.max(.18, Math.abs(Math.cos(p.a * 1.3 + p.ph))), 1);
      if (p.type === 'ash') {
        g.globalAlpha = p.ember ? .95 : .7; g.fillStyle = p.ember ? '#ff8a3c' : dark ? '#b9b6b2' : '#55514d';
        g.beginPath(); g.moveTo(-s, -s * .2); g.lineTo(-s * .2, -s * .8); g.lineTo(s, -s * .1); g.lineTo(s * .3, s * .7); g.lineTo(-s * .5, s * .5); g.closePath(); g.fill();
      } else {
        g.globalAlpha = .88; g.fillStyle = p.c;
        g.beginPath(); g.moveTo(0, -s); g.quadraticCurveTo(s * .95, -s * .35, 0, s); g.quadraticCurveTo(-s * .95, -s * .35, 0, -s); g.fill();
        g.strokeStyle = 'rgba(60,25,0,.45)'; g.lineWidth = .8; g.beginPath(); g.moveTo(0, -s * .8); g.lineTo(0, s * 1.3); g.stroke();
      }
      g.restore();
    }
  }
  function frame(ms) {
    const dt = Math.min(.05, (ms - last) / 1000 || .016); last = ms;
    wind += (windy - wind) * Math.min(1, dt * .9);
    const area = Math.min(1.6, Math.max(.45, W * H / 1.5e6)), boost = {};
    for (const type in TYPES) boost[type] = rush(type, ms);
    for (const type of types) { // сколько появляется в секунду, чтобы на экране было примерно n штук
      const t = TYPES[type], speed = (t.vy[0] + t.vy[1]) / 2 * (1 - wind) + (t.wy[0] + t.wy[1]) / 2 * wind;
      owed[type] = Math.min(3, (owed[type] || 0) + dt * t.n * area * (1 + wind * .3) / Math.sqrt(types.length) * speed * boost[type] / H);
      while (owed[type] >= 1 && list.length < 900) { list.push(make(type)); owed[type]--; }
    }
    const dark = document.documentElement.classList.contains('dark'), time = ms / 1000;
    g.clearRect(0, 0, W, H);
    list = list.filter(p => {
      const vy = (p.vy + (p.wy - p.vy) * wind) * boost[p.type], vx = p.wx * wind + Math.sin(time * p.f + p.ph) * p.sway * (1 - wind * .5);
      p.x += vx * dt; p.y += vy * dt; p.a += p.va * dt * (1 + wind * 2);
      if (p.y > H + 30 || p.x > W + 30) return false;
      draw(p, dark, vx, vy); return true;
    });
    g.globalAlpha = 1;
    raf = list.length || types.length ? requestAnimationFrame(frame) : 0;
  }
  function set(next, mode) {
    const before = types; types = next.filter(t => TYPES[t]); windy = mode === 'wind' ? 1 : 0;
    for (const t of types) if (!before.includes(t)) born[t] = performance.now();
    if (!cv) {
      if (!types.length) return;
      cv = document.createElement('canvas'); cv.id = 'fx'; cv.setAttribute('aria-hidden', 'true'); document.body.append(cv); g = cv.getContext('2d'); size(); addEventListener('resize', size); wind = windy;
    }
    if (!raf && types.length) { last = performance.now(); raf = requestAnimationFrame(frame); }
  }

  /* Настроение: по словам в названии и тексте, жанру и темпу. Это догадка, а не понимание музыки.
     «=» перед словом: только целиком, иначе подходит любое слово с таким началом. */
  const WORDS = {
    sad: 'груст печал плач плак слез слёз сльоз одинок самотн боль болит біль прощ расста розста скуча сумн сумую тоска тоску дожд дощ =cry crying cries tears =tear =sad lonely alone goodbye hurt =miss missing rain broken sorry',
    dark: 'смерт =кровь =крови =кровью =ад пепел попіл огонь огне вогонь война війна злость ненавиж ненавид тьма темнот демон убью blood death dying =dead =hell fire burn hate =war demon darkness =kill rage',
    warm: 'любл любов люби кохан кохаю кохай сердц серц помнишь памят пам’ят воспомин нежн ніжн осен осін листья листоп love heart remember kiss autumn sweet dream',
    winter: 'снег снеж сніг зима зимн зимов мороз рождеств різдв новогод ёлк ялинк snow winter christmas xmas =santa frost jingle merry',
    party: 'танц танок туса вечерин весел радост радіс солнц сонц dance dancing party happy =sun =fun summer'
  };
  const GENRE = [['winter', /christmas|holiday|xmas/], ['sad', /blues|sad|emo/], ['dark', /metal|rock|punk|phonk|drill|trap|dubstep|industrial|hardcore/], ['warm', /ambient|lo-?fi|chill|jazz|acoustic|folk|classical|soul|r&b|country|indie/], ['party', /dance|house|pop|disco|edm|techno|electro|funk|reggae|latin/]];
  const RULES = Object.entries(WORDS).map(([m, s]) => [m, s.split(' ').map(w => w[0] === '=' ? [w.slice(1), true] : [w, false])]);
  function mood({ title = '', genre = '', text = '', fast = null, winter = false }) {
    const score = {};
    const count = (s, weight) => { for (const w of String(s).toLowerCase().match(/[\p{L}’]+/gu) || []) for (const [m, rules] of RULES) if (rules.some(([k, whole]) => whole ? w === k : w.startsWith(k))) score[m] = (score[m] || 0) + weight; };
    count(title, 5);
    const before = { ...score }; count(text, 1); // повторы в припеве не должны перевешивать название
    for (const m in score) score[m] = Math.min(score[m], (before[m] || 0) + 6);
    const byGenre = GENRE.find(([, re]) => re.test(String(genre).toLowerCase()))?.[0];
    if (byGenre) score[byGenre] = (score[byGenre] || 0) + 4;
    let best = Object.entries(score).sort((a, b) => b[1] - a[1])[0];
    if (best && best[1] < 2) best = null;
    const name = best?.[0] || (fast ? 'party' : null), sure = !!name;
    const m = name || 'calm';
    const [type, label] = { sad: ['rain', 'грустное'], dark: ['ash', 'тяжёлое'], warm: ['leaves', 'тёплое'], winter: ['snow', 'зимнее'], party: [winter ? 'snow' : 'leaves', 'бодрое'], calm: [winter ? 'snow' : 'leaves', 'спокойное'] }[m];
    const mode = fast ?? (m === 'party') ? 'wind' : 'calm';
    return { mood: m, type, label, mode, sure };
  }
  window.FX = { set, mood, count: () => list.reduce((n, p) => (n[p.type] = (n[p.type] || 0) + 1, n), {}) };
})();
