import test from "node:test";
import assert from "node:assert/strict";
import { defaults, validate, modes } from "../src/questions.mjs";
import { extra, withPacks } from "../src/packs.mjs";
import { create, join, act } from "../src/game.mjs";
test("96 уникальных вопросов в двух категориях", () => {
  const all = [...defaults, ...extra.flat()];
  assert.equal(defaults.length, 55);
  assert.equal(extra.length, 1);
  assert.equal(extra[0].length, 41);
  assert.equal(
    new Set(
      all.map((t) =>
        t.q
          .toLowerCase()
          .replaceAll("ё", "е")
          .replace(/[^а-яa-z0-9]/g, ""),
      ),
    ).size,
    96,
  );
  for (const t of all) {
    assert.equal(validate(t), undefined, t.q);
    assert.doesNotMatch(t.q, /[-–—−]$/);
  }
});
test("Доступные комбинации наборов без повторов", () => {
  for (const mask of [1, 8, 9]) {
    const c = {
      bank: mask & 1 ? defaults : [],
      adult: [!!(mask & 8)],
      n: 10,
      polls: 10,
      title: "Проверка",
    };
    const enabled = [
      ...(mask & 1 ? ["Для друзей"] : []),
      ...(mask & 8 ? ["18+"] : []),
    ];
    const { bank } = withPacks(c);
    assert.deepEqual(new Set(bank.map((t) => t.cat)), new Set(enabled));
    for (const m of modes.keys()) {
      if (m === 3) {
        const r = create({ ...c, ms: [3], n: 5 }, "123456");
        assert.equal(r.plan.length, 1);
        assert.equal(r.plan[0].q, "Назовите факты о себе.");
        continue;
      }
      c.n = c.polls = Math.min(10, bank.filter((t) => t.m === m).length);
      const r = create({ ...c, ms: [m] }, "123456");
      for (let i = 0; i < 3; i++) {
        const p = join(r, String(i), { name: String(i), look: i });
        if (m !== 1) {
          assert.equal(new Set(p.tasks.map((t) => t.q)).size, c.n);
          assert.deepEqual(
            new Set(p.tasks.map((t) => t.cat)),
            new Set(enabled),
          );
        }
      }
      if (m === 1) {
        act(r, r.host, { type: "start" });
        const questions = [r.round, ...r.queue].map((t) => t.q);
        assert.equal(new Set(questions).size, c.polls);
        assert.deepEqual(
          new Set(questions.map((q) => bank.find((x) => x.q === q).cat)),
          new Set(enabled),
        );
      }
    }
  }
});
