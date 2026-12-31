import friends from "./sets/friends.mjs";
import adult from "./sets/adult.mjs";

export const levels = ["18+"];
function build(rows, cat, tier) {
  return rows.flatMap((list, m) =>
    list.map((line, i) => {
      const [q, ...options] = line.split("|");
      return {
        q,
        options,
        cat,
        m,
        common: m === 2 || m === 1 || i % 2 === 0,
        tier,
      };
    }),
  );
}
export const standard = [...build(friends, "Для друзей")];
export const facts = standard.find((t) => t.m === 3);
export function roundModes(c) {
  const modes = c.ms.filter((m) => m !== 1);
  const repeat = modes.filter((m) => m !== 3);
  const plan = modes.slice();
  while (repeat.length && plan.length < c.n)
    plan.push(repeat[(plan.length - modes.length) % repeat.length]);
  return plan;
}
export const extra = [build(adult, levels[0], 0)];
export function withPacks(c) {
  if (!Array.isArray(c.bank)) return c;
  const enabled = [c.adult?.[0]];
  return {
    ...c,
    bank: [
      ...(c.ms?.includes(3) || c.bank.some((t) => t.m === 3) ? [facts] : []),
      ...c.bank
        .filter((x) => x?.m !== 3)
        .map((x) => ({
          ...x,
          tier: undefined,
          ...(x.m === 2 ? { common: true, options: [] } : {}),
        })),
      ...extra.flatMap((p, k) => (enabled[k] === true ? p : [])),
    ],
  };
}
