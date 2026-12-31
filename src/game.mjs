import { intro, summary, comment, waiting } from "./announcer.mjs";
import { withPacks, roundModes, facts } from "./packs.mjs";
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
  return newLobby(withPacks(c), code);
}
function newLobby(c, code) {
  if (c.ms.includes(3))
    c = { ...c, bank: [facts, ...c.bank.filter((t) => t?.m !== 3)] };
  const err = problem(c);
  check(!err, err);
  const ms = roundModes(c),
    plan = [],
    pool = shuffle(c.bank),
    order = rotation(c.bank);
  for (let i = 0; i < ms.length; i++) {
    const m = ms[i],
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
  check(Number.isInteger(a.look) && a.look >= 0 && a.look < 10);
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
    ready: true,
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
    !c.gallery || ps.length >= 3,
    "Для фотораунда нужно минимум три игрока ",
  );
  check(
    ps.some((p) => p.key === r.host) && ps.length >= 2,
    "Нужно минимум двое готовых игроков. Дождитесь всех",
  );
  check(
    ps.length > 2 || !c.ms.some((m) => m === 0 || m === 2) || pair,
    "Подтвердите игру без историй",
  );
  const stages = r.plan
    .map(({ m }, i) => ({ m, i }))
    .filter(({ m }) => ps.length > 2 || (m !== 0 && m !== 2));
  if (c.ms.includes(1)) stages.push({ m: 1 });
  if (c.gallery) stages.push({ m: 5 });
  const order = [4, 2, 0, 3, 1, 5];
  stages.sort((a, b) => order.indexOf(a.m) - order.indexOf(b.m));
  check(stages.length, "Нужен третий участник");
  r.stages = stages;
  r.stage = -1;
  beginStage(r);
}
function beginStage(r) {
  r.stage++;
  if (r.showEnabled) {
    r.phase = "show";
    r.round = { id: randomUUID() };
    r.cue = intro(r);
    return;
  }
  openStage(r);
}
export function advanceShow(r, now = Date.now()) {
  if (r.phase === "sealed" && now >= r.round.until) {
    if (r.queue.length) next(r);
    else recap(r, 0);
    return true;
  }
  if (r.phase === "show" && now >= r.cue.at + r.cue.length) {
    openStage(r);
    return true;
  }
  if (
    r.phase === "collect" &&
    r.waitAt &&
    now >= r.waitAt &&
    r.players.filter((p) => !p.ready).length === 1
  ) {
    delete r.waitAt;
    r.cue = waiting(r);
    return true;
  }
  return false;
}
function openStage(r) {
  delete r.cue;
  const stage = r.stages[r.stage];
  if (!stage) {
    r.phase = "done";
    r.end = Date.now();
    return;
  }
  r.before = Object.fromEntries(r.players.map((p) => [p.id, p.score]));
  r.round = { id: randomUUID() };
  r.total = 0;
  r.queue = [];
  r.phase = "collect";
  if (r.showEnabled) r.waitAt = Date.now() + 35000;
  for (const p of r.players) {
    p.ready = false;
    p.snap = "";
  }
  if (stage.m === 1) buildQueue(r);
}
function buildQueue(r) {
  const ps = r.players,
    c = r.c,
    stage = r.stages[r.stage];
  const ids = ps.map((p) => p.id),
    queue = [];
  for (const p of ps)
    p.tasks.forEach(({ m, q, options }, i) => {
      if (i !== stage.i) return;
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
  if (stage.m === 5)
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
  if (stage.m === 1) {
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
  delete r.cue;
  delete r.waitAt;
  if (!r.queue.length) {
    if (r.stages) {
      r.phase = "summary";
      if (r.showEnabled) r.cue = summary(r);
      r.round = { id: randomUUID() };
      return;
    }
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
      (current.match ? Math.max(90, 20 * r.players.length) * 1000 : 30000),
    votes: {},
  };
  r.phase = "vote";
}
export function reveal(r) {
  if (r.phase !== "vote") return;
  const t = r.round;
  if (t.m === 1) {
    const choices = Object.values(t.votes).map((v) => v.choice);
    const counts = r.players.map(
      (p) => choices.filter((id) => id === p.id).length,
    );
    const top = Math.max(...counts);
    if (top > 0)
      r.players.forEach((p, i) => {
        if (counts[i] === top) p.score += 10;
      });
  }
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
      v.delta = Math.round((100 * v.hits) / (r.players.length - 1));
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
  if (t.m === 0 && r.stages) {
    r.history.push(t);
    r.phase = "sealed";
    r.round = { id: randomUUID(), until: Date.now() + 1050 };
    return;
  }
  r.phase = "reveal";
  if (r.showEnabled) r.cue = comment(r);
  r.history.push(t);
}
function recap(r, index) {
  r.phase = "recap";
  r.round = { id: randomUUID(), index };
}
export function act(r, key, a) {
  const p = r.players.find((p) => p.key === key),
    host = r.host === key,
    t = r.round;
  if (a.type === "lobby") {
    check(
      (host || key === r.screen) && r.phase !== "lobby" && t && t.id === a.id,
      "Вернуться в лобби может ведущий или общее табло",
    );
    const fresh = newLobby(r.c, r.code);
    fresh.screen = r.screen;
    for (const player of r.players)
      join(fresh, player.key, player).id = player.id;
    fresh.host = r.host;
    fresh.rematch = true;
    for (const field of [
      "cue",
      "waitAt",
      "stages",
      "stage",
      "before",
      "queue",
      "round",
      "end",
      "total",
      "absent",
      "claim",
    ])
      delete r[field];
    Object.assign(r, fresh);
    return;
  }
  check(p);
  if (r.phase === "show") {
    check(host && a.type === "skip" && a.id === t.id);
    openStage(r);
    return;
  }
  if (r.phase === "collect") {
    check(a.id === t.id, "Раунд уже сменился");
    const stage = r.stages[r.stage];
    if (a.type === "snap") {
      check(stage.m === 5);
      check(r.c.gallery === true, "Фотораунд выключен");
      check(
        !a.snap ||
          (typeof a.snap === "string" &&
            a.snap.length < 325000 &&
            /^data:image\/jpeg;base64,[a-zA-Z0-9+/=]+$/.test(a.snap)),
        "Проверьте размер фото",
      );
      p.snap = a.snap || "";
      p.ready = !!p.snap;
      if (r.players.every((x) => x.ready)) buildQueue(r);
      return;
    }
    if (a.type === "answers") {
      check(
        Array.isArray(a.data) &&
          stage.m !== 5 &&
          a.data.length === 1 &&
          a.data.every(
            (x) =>
              Array.isArray(x) &&
              x.length <= 3 &&
              x.every((y) => typeof y === "string" && y.length <= 280),
          ),
      );
      check(
        !a.ready || valid(p.tasks[stage.i], a.data[0]),
        "Заполните все поля разными ответами",
      );
      p.answers[stage.i] = a.data[0];
      p.ready = !!a.ready;
      if (r.players.every((x) => x.ready)) buildQueue(r);
      return;
    }
  }
  if (r.phase === "lobby") {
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
  if (host && a.type === "next" && r.phase === "recap") {
    if (t.index + 1 < r.total) recap(r, t.index + 1);
    else next(r);
    return;
  }
  if (host && a.type === "next" && r.phase === "summary") {
    beginStage(r);
    return;
  }
  if (host && a.type === "next" && r.phase === "reveal") {
    next(r);
    return;
  }
  if (a.type === "vote" && t?.m === 0 && a.choice === p.id)
    check(false, "За себя голосовать нельзя");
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
  check(p || key === r.screen || host || key === "ghost", "Вход недоступен");
  const state = {
    code: r.code,
    title: r.c.title,
    ghost: key === "ghost",
    display: key === r.screen,
    winter: !!r.c.winter,
    phase: r.phase,
    cue: r.cue,
    roundId: t?.id,
    rematch: r.rematch,
    host,
    screen: host ? r.screen : undefined,
    me: p?.id,
    used: p?.used,
    players: r.players.map(({ id, name, photo, look, score, ready }) => ({
      id,
      name,
      photo,
      look,
      score:
        (r.phase === "sealed" || (r.phase === "vote" && t.m === 0)) && r.before
          ? r.before[id]
          : score,
      ready,
    })),
    total: r.total,
    index: r.stages
      ? r.total - r.queue?.length
      : r.history.length + Number(r.phase === "vote"),
    stage: r.phase === "done" ? undefined : r.stage,
    stages: r.stages?.map((x) => x.m),
    before: r.phase === "summary" ? r.before : undefined,
    end: r.end,
  };
  if (r.phase === "sealed") return state;
  if (r.phase === "recap") {
    const card = r.history[r.history.length - r.total + t.index];
    return {
      ...state,
      index: t.index + 1,
      card: {
        author: card.author,
        snap: card.snap,
        story: card.story,
        q: card.q,
        bonus: card.bonus,
        hits: r.players
          .filter((x) => card.votes[x.id]?.choice === card.author)
          .map((x) => x.id),
      },
    };
  }
  if (r.phase === "summary" || r.phase === "show") return state;
  if (r.phase === "collect") {
    const { m, i } = r.stages[r.stage];
    return {
      ...state,
      gallery: m === 5,
      snap: p?.snap,
      tasks: p && m !== 5 ? [p.tasks[i]] : [],
      answers: p && m !== 5 ? [p.answers[i]] : [],
    };
  }
  if (r.phase === "lobby")
    return {
      ...state,
      gallery: !!r.c.gallery,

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
      count: t.m === 0 ? undefined : Object.keys(t.votes).length,
      match: t.match,
      ownIndex: t.match && p ? t.owners.indexOf(p.id) : undefined,
      chosen: t.votes[p?.id]?.choice,
    },
  };
}
