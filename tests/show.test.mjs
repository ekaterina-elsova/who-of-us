import test from "node:test";
import assert from "node:assert/strict";
import { create, join, act, view, advanceShow, reveal } from "../src/game.mjs";
import { defaults } from "../src/questions.mjs";
import { catalog, summary } from "../src/announcer.mjs";
function game() {
  const r = create(
    { ms: [1], n: 1, polls: 1, bank: defaults, title: "Игра" },
    "100000",
  );
  r.showEnabled = true;
  join(r, "a", { name: "А", look: 1 });
  join(r, "b", { name: "Б", look: 2 });
  act(r, "a", { type: "start" });
  return r;
}
test("Переходы синхронны, таймер начинается после заставки, сводка ждёт ведущего", () => {
  const r = game();
  assert.equal(r.phase, "show");
  assert.equal(view(r, "b").t, undefined);
  assert.deepEqual(view(r, "b").cue, view(r, r.screen).cue);
  assert.equal(advanceShow(r, r.cue.at + r.cue.length - 1), false);
  const restored = JSON.parse(JSON.stringify(r));
  assert(advanceShow(restored, r.cue.at + r.cue.length));
  assert.equal(restored.phase, "vote");
  assert(restored.round.until > Date.now() + 29000);
  reveal(restored);
  const next = () =>
    act(restored, "a", { type: "next", id: restored.round.id });
  next();
  assert.equal(restored.phase, "summary");
  assert.equal(advanceShow(restored, Date.now() + 90000), false);
  next();
  assert.equal(restored.cue.kind, "finale");
  assert(restored.cue.winner > restored.cue.podium);
  advanceShow(restored, restored.cue.at + restored.cue.length);
  assert.equal(restored.phase, "done");
});
test("Пропуск только у ведущего и только для текущей заставки", () => {
  const r = game(),
    a = { type: "skip", id: r.round.id };
  for (const key of ["b", r.screen, "ghost"])
    assert.throws(() => act(r, key, a));
  act(r, "a", a);
  assert.equal(r.phase, "vote");
  assert.throws(() => act(r, "a", a));
});
test("Реплики сводки не повторяются, пока есть неиспользованные файлы", () => {
  const r = game();
  r.before = Object.fromEntries(r.players.map((p) => [p.id, 0]));
  const first = summary(r).clips[0]?.url;
  if (!first) return;
  const clips = [first];
  while (
    r.played.close.length === clips.length &&
    clips.length <= catalog().length
  )
    clips.push(summary(r).clips[0].url);
  const n = clips.length - 1;
  for (let i = 1; i < n; i++) clips.push(summary(r).clips[0].url);
  if (!clips[0]) return;
  assert(catalog().includes(clips[0]));
  for (const i of [0, n]) assert.equal(new Set(clips.slice(i, i + n)).size, n);
  if (n > 1) assert.notEqual(clips[n - 1], clips[n]);
});
