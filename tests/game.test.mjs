import test from "node:test";
import assert from "node:assert/strict";
import { create, join, act, view, reveal } from "../src/game.mjs";
import { defaults } from "../src/questions.mjs";
function room(n, ms = [0]) {
  const r = create(
    { ms, n: 1, polls: 1, bank: defaults, title: "Тест" },
    "123456",
  );
  for (let i = 0; i < n; i++) {
    const key = i ? String(i) : "host";
    const p = join(r, key, { name: "Игрок " + i, look: 1 });
    if (p.tasks.length)
      act(r, key, { type: "answers", data: [["Секрет " + i]], ready: true });
  }
  return r;
}
const start = (r) => act(r, r.host, { type: "start" });
test("Один не стартует, вдвоём нужны совместимые механики", () => {
  assert.throws(() => start(room(1, [1])));
  assert.throws(() => start(room(2)));
  const r = room(2, [1]);
  start(r);
  assert.equal(r.phase, "vote");
  reveal(r);
  assert.equal(r.phase, "reveal");
});
test("8 игроков, закрытая анкета, общий экран и повтор голосования", () => {
  const r = room(8);
  assert.throws(() => join(r, "9", { name: "Девятый", look: 1 }));
  assert(!JSON.stringify(view(r, r.host)).includes("Секрет 2"));
  assert(!JSON.stringify(view(r, r.screen)).includes("Секрет"));
  start(r);
  const t = r.round;
  for (const key of [r.host, r.screen, "2"]) {
    const v = view(r, key);
    assert(!v.t.correct && !v.t.author && !v.t.votes && !v.history);
  }
  const a = { type: "vote", id: t.id, choice: t.correct, double: true };
  assert.throws(() => act(r, r.screen, a));
  for (const p of r.players) {
    if (p.id === t.author) continue;
    act(r, p.key, a);
    assert.throws(() => act(r, p.key, a));
  }
  assert.equal(r.phase, "reveal");
  for (const p of r.players) assert.equal(p.score, p.id === t.author ? 0 : 200);
  reveal(r);
  assert.equal(r.history.length, 1);
  act(r, r.host, { type: "next", id: t.id });
  assert.throws(() => act(r, r.host, a));
});
test("Ошибка ×2, бонус автора, таймер и восстановление", () => {
  const r = room(3);
  start(r);
  const t = r.round,
    p = r.players.find((p) => p.id !== t.author);
  act(r, p.key, { type: "vote", id: t.id, choice: p.id, double: true });
  t.until = 0;
  assert.throws(() =>
    act(r, r.host, { type: "vote", id: t.id, choice: t.author }),
  );
  reveal(r);
  assert.equal(p.score, -100);
  assert.equal(r.players.find((y) => y.id === t.author).score, 100);
  assert.deepEqual(
    view(JSON.parse(JSON.stringify(r)), r.host),
    view(r, r.host),
  );
});
test("Первый телефон ведёт, зритель не голосует, фото видно только в раунде", () => {
  const r = room(3, [1]),
    [host, b, c] = r.players;
  assert.equal(r.host, host.key);
  assert.equal(view(r, r.screen).host, false);
  const snap = "data:image/jpeg;base64,YQ==";
  r.c.gallery = true;
  for (const player of r.players) act(r, player.key, { type: "snap", snap });
  assert(!JSON.stringify(view(r, r.screen)).includes(snap));
  start(r);
  while (r.round.author !== b.id) {
    reveal(r);
    act(r, r.host, { type: "next", id: r.round.id });
  }
  const id = r.round.id,
    vote = { type: "vote", choice: b.id, id };
  assert.equal(view(r, "ghost").t.snap, snap);
  assert.equal(view(r, "ghost").t.author, undefined);
  assert.equal(view(r, b.key).t.mine, true);
  for (const k of [b.key, "ghost", r.screen])
    assert.throws(() => act(r, k, vote));
  act(r, host.key, vote);
  act(r, c.key, vote);
  assert.equal(r.phase, "reveal");
  assert.equal(view(r, r.screen).t.author, b.id);
  assert.equal(host.score, 100);
});
test("Да или нет — ответ скрыт до раскрытия, голосуют только остальные", () => {
  const r = create(
    { ms: [4], n: 1, polls: 1, title: "Тест", bank: defaults },
    "111111",
  );
  for (const key of ["a", "b"]) {
    const p = join(r, key, { name: key, look: 0 });
    assert.throws(() =>
      act(r, key, { type: "answers", ready: true, data: [["Может быть"]] }),
    );
    act(r, key, { type: "answers", ready: true, data: [["Нет"]] });
  }
  start(r);
  const t = view(r, r.screen).t;
  assert.deepEqual(t.options, ["Да", "Нет"]);
  assert.equal(t.correct, undefined);
  const other = r.players.find((p) => p.id !== t.author);
  act(r, other.key, { type: "vote", id: t.id, choice: "Нет" });
  assert.equal(other.score, 100);
  assert.equal(view(r, r.screen).t.correct, "Нет");
});
test("Каждый взрослый набор подключается отдельно", () => {
  for (const adult of [[false], [true]]) {
    const r = create(
      { ms: [4], n: 2, polls: 1, title: "Тест", bank: defaults, adult },
      "111111",
    );
    const p = join(r, "a", { name: "А", look: 1 });
    for (let i = 0; i < 1; i++)
      assert.equal(
        p.tasks.some((t) => t.tier === i),
        adult[i],
      );
  }
});
test("Фоторежим работает без текстовых вопросов", () => {
  const r = create(
    { ms: [], gallery: true, n: 1, polls: 1, title: "Фото", bank: [] },
    "111111",
  );
  for (const key of ["a", "b", "c"]) {
    join(r, key, { name: key, look: 1 });
    assert.throws(() => start(r));
    act(r, key, { type: "snap", snap: "data:image/jpeg;base64,YQ==" });
  }
  start(r);
  assert.equal(r.total, 3);
  assert.ok(r.round.snap);
});

test("Чей ответ — одна общая выдача, тайна авторов, перестановка одинаковых ответов", () => {
  const r = create(
    { ms: [2], n: 1, polls: 1, title: "Пары", bank: defaults },
    "123456",
  );
  for (const key of ["a", "b", "c"]) {
    const p = join(r, key, { name: key, look: 1 });
    assert.equal(p.tasks[0].q, r.players[0].tasks[0].q);
    act(r, key, {
      type: "answers",
      data: [[key === "a" ? "Дом" : key === "b" ? "СОН" : " сон "]],
      ready: true,
    });
  }
  start(r);
  assert.equal(r.total, 1);
  const t = view(r, r.screen).t;
  assert.equal(t.owners, undefined);
  assert.equal(t.ownIndex, undefined);
  assert.equal(t.options.length, 3);
  const [a, b, c] = r.players;
  const vote = (choice) => ({ id: t.id, type: "vote", choice });
  assert.throws(() => act(r, "a", vote([a.id, a.id, a.id])));
  const swapped = r.round.owners.map((id) =>
    id === a.id ? id : id === b.id ? c.id : b.id,
  );
  assert.throws(() => act(r, "b", vote(swapped)));
  act(r, "a", vote(swapped));
  assert.deepEqual(view(r, "a").t.chosen, swapped);
  assert.equal(view(r, "ghost").t.chosen, undefined);
  act(r, "b", vote(r.round.owners));
  act(
    r,
    "c",
    vote(
      r.round.owners.map((id) =>
        id === c.id ? id : id === a.id ? b.id : a.id,
      ),
    ),
  );
  assert.equal(r.phase, "reveal");
  assert.deepEqual(
    r.players.map((p) => p.score),
    [200, 200, 0],
  );
});
