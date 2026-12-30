import test from "node:test";
import assert from "node:assert/strict";
import { defaults, validate, modes } from "../src/questions.mjs";
import { extra, withPacks } from "../src/packs.mjs";
import { create, join, act } from "../src/game.mjs";
test("250 уникальных вопросов, пять категорий по десять на каждую механику", () => {
  const all = [...defaults, ...extra.flat()];
  assert.equal(all.length, 250);
  assert.equal(new Set(all.map((t) => t.q.trim().toLowerCase())).size, 250);
  const cats = Object.groupBy(all, (x) => x.cat);
  assert.equal(Object.keys(cats).length, 5);
  for (const pack of Object.values(cats)) {
    assert.equal(pack.length, 50);
    for (const [m] of modes.entries())
      assert.equal(pack.filter((t) => t.m === m).length, 10);
    for (const t of pack) {
      assert.equal(validate(t), undefined, t.q);
      assert.ok(t.q.includes("?"));
    }
  }
});
test("Каждый из 31 вариантов выбора категорий работает независимо, без повторов", () => {
  for (let mask = 1; mask < 32; mask++) {
    const c = {
      bank: defaults.filter((t) => mask & (t.cat === "Праздники" ? 2 : 1)),
      company: !!(mask & 4),
      adult: [!!(mask & 8), !!(mask & 16)],
      n: 10,
      polls: 10,
      title: "Проверка",
    };
    const enabled = [
      "Для друзей",
      "Праздники",
      "Палево компании",
      "18+",
      "18+ жёсткое",
    ].filter((_, i) => mask & (1 << i));
    const { bank } = withPacks(c);
    assert.deepEqual(new Set(bank.map((t) => t.cat)), new Set(enabled));
    for (const m of [0, 1, 2, 3, 4]) {
      const r = create({ ...c, ms: [m] }, "123456");
      for (let i = 0; i < 3; i++) {
        const p = join(r, String(i), { name: String(i), look: i });
        if (m !== 1) {
          assert.equal(new Set(p.tasks.map((t) => t.q)).size, 10);
          assert.deepEqual(
            new Set(p.tasks.map((t) => t.cat)),
            new Set(enabled),
          );
        }
      }
      if (m === 1) {
        act(r, r.host, { type: "start" });
        const questions = [r.round, ...r.queue].map((t) => t.q);
        assert.equal(new Set(questions).size, 10);
        assert.deepEqual(
          new Set(questions.map((q) => bank.find((x) => x.q === q).cat)),
          new Set(enabled),
        );
      }
    }
  }
});
