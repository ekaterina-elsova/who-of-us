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
    const key = i ? String(i) : r.host;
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
