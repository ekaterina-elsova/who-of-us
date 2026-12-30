import { withPacks } from "./packs.mjs";
import { randomUUID, randomInt } from "node:crypto";
import { problem, valid } from "./questions.mjs";
function check(ok, msg = "Действие недоступно") {
  if (!ok) throw Error(msg);
}
function shuffle(a) {
  a = [...a];
  for (let i = a.length - 1; i > 0; i--) {
    let j = randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
// Cycle through enabled categories, falling back when a custom set runs out.
function rotation(bank) {
  const categories = [...new Set(bank.map((t) => t.cat))];
  return [
    ...shuffle(
      categories.filter((cat) =>
        bank.some((t) => t.cat === cat && t.tier != null),
      ),
    ),
    ...shuffle(
      categories.filter(
        (cat) => !bank.some((t) => t.cat === cat && t.tier != null),
      ),
    ),
  ];
}
function pick(left, order, common) {
  const index = order.findIndex((cat) => left.some((t) => t.cat === cat));
  const cat = order.splice(index, 1)[0];
  order.push(cat);
  return (
    left.find((t) => t.cat === cat && t.common === common) ||
    left.find((t) => t.cat === cat)
  );
}
export function create(c, code) {
  c = withPacks(c);
  const err = problem(c);
  check(!err, err);
  const ms = c.ms.filter((m) => m !== 1),
    plan = [],
    pool = shuffle(c.bank),
    order = rotation(c.bank);
  for (let i = 0; ms.length && i < c.n; i++) {
    const m = ms[i % ms.length],
      left = pool.filter((x) => x.m === m);
    const x = pick(left, order, i % 2 === (c.individual ? 1 : 0));
    pool.splice(pool.indexOf(x), 1);
    plan.push(x.common ? x : { m, tier: x.tier, cat: x.cat });
  }
  return {
    code,
    c,
    plan,
    host: null,
    screen: randomUUID(),
    players: [],
    phase: "lobby",
    history: [],
    updated: Date.now(),
  };
}
export function join(r, key, a) {
  check(
    r.phase === "lobby" && r.players.length < 8,
    "Комната заполнена или игра уже началась",
  );
  check(key && key !== r.screen && key !== "ghost");
  check(!r.players.some((x) => x.key === key));
  check(
    typeof a.name === "string" && a.name.trim() && a.name.length <= 18,
    "Введите имя до 18 символов",
  );
  check(
    !r.players.some(
      (p) => p.name.toLowerCase() === a.name.trim().toLowerCase(),
    ),
    "Имя занято",
  );
  check(Number.isInteger(a.look) && a.look >= 0 && a.look < 6);
  check(
    !a.photo ||
      (typeof a.photo === "string" &&
        a.photo.length < 80000 &&
        /^data:image\/jpeg;base64,[a-zA-Z0-9+/=]+$/.test(a.photo)),
    "Проверьте фото",
  );
  const pool = shuffle(r.c.bank.filter((x) => !x.common));
  const tasks = r.plan.map((x) =>
    x.q
      ? x
      : pool.splice(
          pool.findIndex(
            (y) =>
              y.m === x.m && y.tier === x.tier && (!x.cat || x.cat === y.cat),
          ),
          1,
        )[0],
  );
  const p = {
    key,
    id: randomUUID(),
    name: a.name.trim(),
    look: a.look,
    photo: a.photo || "",
    tasks,
    answers: tasks.map(() => []),
    ready: !tasks.length && !r.c.gallery,
    score: 0,
    used: false,
  };
  if (!r.players.length) r.host = key;
  r.players.push(p);
  return p;
}
function start(r, pair) {
  const ps = r.players,
    c = r.c;
  check(
    !c.gallery || (ps.length >= 3 && ps.every((p) => p.snap)),
    "Для фотораунда нужно минимум три игрока и фото от каждого",
  );
  check(
    ps.some((p) => p.key === r.host) &&
      ps.length >= 2 &&
      ps.every((p) => p.ready),
    "Нужно минимум двое готовых игроков. Дождитесь всех",
  );
  check(
    ps.length > 2 || !c.ms.some((m) => m === 0 || m === 2) || pair,
    "Подтвердите игру без историй",
  );
  const ids = ps.map((p) => p.id),
    queue = [];
  for (const p of ps)
    p.tasks.forEach(({ m, q, options }, i) => {
      if ((m === 0 || m === 2) && ps.length < 3) return;
      if (m === 2) {
        if (p !== ps[0]) return;
        const entries = shuffle(
          ps.map((player) => ({
            text: player.answers[i][0].trim(),
            id: player.id,
          })),
        );
        queue.push({
          m,
          q,
          match: true,
          options: entries.map((x) => x.text),
          owners: entries.map((x) => x.id),
        });
        return;
      }
      const a = p.answers[i];
      queue.push({
        m,
        q,
        author: p.id,
        story: m === 0 ? a[0] : "",
        options:
          m === 4
            ? ["Да", "Нет"]
            : m === 0
              ? ids
              : shuffle(m === 3 ? a : options),
        correct: m === 0 ? p.id : m === 3 ? a[2] : a[0],
      });
    });
  if (c.gallery && ps.length >= 3)
    for (const p of ps)
      if (p.snap)
        queue.push({
          m: 0,
          q: "Чьё это фото?",
          snap: p.snap,
          options: ids,
          correct: p.id,
          author: p.id,
        });
  if (c.ms.includes(1)) {
    const polls = shuffle(c.bank.filter((x) => x.m === 1));
    const order = rotation(polls);
    for (let i = 0; i < c.polls; i++) {
      const t = pick(polls, order, true);
      polls.splice(polls.indexOf(t), 1);
      queue.push({ m: 1, q: t.q, options: ids });
    }
  }
  check(queue.length, "Для историй нужен третий участник");
  r.queue = shuffle(queue);
  r.total = queue.length;
  next(r);
}
function next(r) {
  if (!r.queue.length) {
    r.phase = "done";
    r.end = Date.now();
    return;
  }
  let i = r.queue.findIndex(
    (x) => !x.author || x.author !== r.history.at(-1)?.author,
  );
  const current = r.queue.splice(Math.max(0, i), 1)[0];
  r.round = {
    ...current,
    id: randomUUID(),
    until:
      Date.now() +
      (current.match ? Math.max(45, 10 * r.players.length) * 1000 : 30000),
    votes: {},
  };
  r.phase = "vote";
}
export function reveal(r) {
  if (r.phase !== "vote") return;
  const t = r.round;
  let votes = 0,
    hits = 0;
  for (const p of r.players) {
    const v = t.votes[p.id];
    if (!v || p.id === t.author || t.m === 1) continue;
    votes++;
    if (t.match) {
      const norm = (s) => s.trim().replace(/\s+/g, " ").toLowerCase();
      v.hits = v.choice.filter(
        (id, i) =>
          id !== p.id &&
          norm(t.options[i]) === norm(t.options[t.owners.indexOf(id)]),
      ).length;
      v.delta = 100 * v.hits;
      p.score += v.delta;
      continue;
    }
    const hit = v.choice === t.correct;
    if (hit) hits++;
    v.delta = hit ? (v.double ? 200 : 100) : v.double ? -100 : 0;
    p.score += v.delta;
  }
  t.bonus = t.m === 0 && votes > 0 && !hits;
  if (t.bonus) r.players.find((p) => p.id === t.author).score += 100;
  r.phase = "reveal";
  r.history.push(t);
}
export function act(r, key, a) {
  const p = r.players.find((p) => p.key === key),
    host = r.host === key,
    t = r.round;
  check(p);
  if (r.phase === "lobby") {
    if (a.type === "snap") {
      check(r.c.gallery === true, "Фотораунд выключен");
      check(
        !a.snap ||
          (typeof a.snap === "string" &&
            a.snap.length < 325000 &&
            /^data:image\/jpeg;base64,[a-zA-Z0-9+/=]+$/.test(a.snap)),
        "Проверьте размер фото",
      );
      p.snap = a.snap || "";
      p.ready = !!p.snap && (!p.tasks.length || p.ready);
      return;
    }
    if (a.type === "answers") {
      check(
        Array.isArray(a.data) &&
          a.data.length === p.tasks.length &&
          a.data.every(
            (x) =>
              Array.isArray(x) &&
              x.length <= 3 &&
              x.every((y) => typeof y === "string" && y.length <= 280),
          ),
      );
      check(
        !a.ready || p.tasks.every((x, i) => valid(x, a.data[i])),
        "Заполните все поля разными ответами",
      );
      p.answers = a.data;
      check(!a.ready || !r.c.gallery || p.snap, "Сначала добавьте фото");
      p.ready = !!a.ready;
      return;
    }
    check(host);
    if (a.type === "remove") {
      r.players = r.players.filter((x) => x.key === key || x.id !== a.id);
      return;
    }
    if (a.type === "start") {
      start(r, a.pair);
      return;
    }
  }
  check(t && t.id === a.id, "Раунд уже сменился");
  if (host && a.type === "next" && r.phase === "reveal") {
    next(r);
    return;
  }
  check(
    a.type === "vote" &&
      r.phase === "vote" &&
      Date.now() < t.until &&
      !t.votes[p.id] &&
      (t.match
        ? Array.isArray(a.choice) &&
          a.choice.length === r.players.length &&
          new Set(a.choice).size === r.players.length &&
          r.players.every((x) => a.choice.includes(x.id)) &&
          a.choice[t.owners.indexOf(p.id)] === p.id
        : t.options.includes(a.choice)) &&
      p.id !== t.author,
    "Голос уже принят или время вышло",
  );
  const double = !t.match && !!a.double && t.m !== 1 && t.author !== p.id;
  check(!double || !p.used);
  if (double) p.used = true;
  t.votes[p.id] = { choice: a.choice, double };
  if (Object.keys(t.votes).length === r.players.length - Number(!!t.author))
    reveal(r);
}
export function view(r, key) {
  const p = r.players.find((x) => x.key === key),
    host = !!key && key === r.host,
    t = r.round;
  check(
    p || key === r.screen || host || (key === "ghost" && r.phase !== "lobby"),
    "Вход недоступен",
  );
  const state = {
    code: r.code,
    title: r.c.title,
    ghost: key === "ghost",
    display: key === r.screen,
    winter: !!r.c.winter,
    phase: r.phase,
    host,
    screen: host ? r.screen : undefined,
    me: p?.id,
    used: p?.used,
    players: r.players.map(({ id, name, photo, look, score, ready }) => ({
      id,
      name,
      photo,
      look,
      score,
      ready,
    })),
    total: r.total,
    index: r.history.length + Number(r.phase === "vote"),
    end: r.end,
  };
  if (r.phase === "lobby")
    return {
      ...state,
      gallery: !!r.c.gallery,
      snap: p?.snap,
      tasks: p?.tasks,
      answers: p?.answers,
      pair: r.c.ms.some((m) => m === 0 || m === 2),
      only: r.c.ms.every((m) => m === 0 || m === 2) && !r.c.gallery,
    };
  if (r.phase === "done")
    return {
      ...state,
      history: p
        ? r.history.map(({ snap, ...t }) => t)
        : r.history.map(({ m, votes, author, bonus, correct, match }) => ({
            match,
            m,
            votes,
            author,
            bonus,
            correct,
          })),
    };
  if (r.phase === "reveal") return { ...state, t };
  return {
    ...state,
    t: {
      id: t.id,
      q: t.q,
      m: t.m,
      snap: t.snap,
      mine: p?.id === t.author && !!p,
      story: t.story,
      author: t.m >= 2 ? t.author : undefined,
      options: t.options,
      until: t.until,
      count: Object.keys(t.votes).length,
      match: t.match,
      ownIndex: t.match && p ? t.owners.indexOf(p.id) : undefined,
      chosen: t.votes[p?.id]?.choice,
    },
  };
}
