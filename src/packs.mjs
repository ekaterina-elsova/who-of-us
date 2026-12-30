import friends from "./sets/friends.mjs";
import holidays from "./sets/holidays.mjs";
import company from "./sets/company.mjs";
import adult from "./sets/adult.mjs";
import hard from "./sets/hard.mjs";

export const levels = ["18+", "18+ жёсткое"];
export const companyName = "Палево компании";
function build(rows, cat, tier) {
  return rows.flatMap((list, m) =>
    list.map((line, i) => {
      const [q, ...options] = line.split("|");
      return { q, options, cat, m, common: m === 1 || i % 2 === 0, tier };
    }),
  );
}
export const standard = [
  ...build(friends, "Для друзей"),
  ...build(holidays, "Праздники"),
];
export const extra = [
  build(adult, levels[0], 0),
  build(hard, levels[1], 1),
  build(company, companyName, 2),
];
export function withPacks(c) {
  if (!Array.isArray(c.bank)) return c;
  const enabled = [c.adult?.[0], c.adult?.[1], c.company];
  return {
    ...c,
    bank: [
      ...c.bank.map((x) => ({ ...x, tier: undefined })),
      ...extra.flatMap((p, k) => (enabled[k] === true ? p : [])),
    ],
  };
}
