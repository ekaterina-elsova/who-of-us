export const modes = [
  "Чья история?",
  "Кто из нас?",
  "Угадай ответ",
  "Правда или вымысел",
  "Да или нет?",
];
export { standard as defaults } from "./packs.mjs";
export function validate(x) {
  if (
    !x ||
    !Number.isInteger(x.m) ||
    !modes[x.m] ||
    typeof x.q !== "string" ||
    !x.q.trim() ||
    x.q.length > 250 ||
    typeof x.cat !== "string" ||
    !x.cat.trim() ||
    x.cat.length > 50 ||
    typeof x.common !== "boolean" ||
    !Array.isArray(x.options)
  )
    return "Проверьте вопрос, категорию и режим";
  if (
    x.m === 2
      ? x.options.length < 3 ||
        x.options.length > 6 ||
        x.options.some(
          (o) => typeof o !== "string" || !o.trim() || o.length > 100,
        ) ||
        new Set(x.options.map((o) => o.trim().toLowerCase())).size !==
          x.options.length
      : x.options.length
  )
    return "Для угадывания нужны 3–6 разных вариантов. Для других режимов оставьте варианты пустыми";
}
export function problem(c) {
  if (
    !c ||
    typeof c.title !== "string" ||
    !c.title.trim() ||
    c.title.length > 60 ||
    !Array.isArray(c.bank) ||
    c.bank.length > 450 ||
    c.bank.some((x) => validate(x)) ||
    !Array.isArray(c.ms) ||
    (!c.ms.length && c.gallery !== true) ||
    new Set(c.ms).size !== c.ms.length ||
    c.ms.some((m) => ![0, 1, 2, 3, 4].includes(m)) ||
    ![c.n, c.polls].every((n) => Number.isInteger(n) && n >= 1 && n <= 10)
  )
    return "Проверьте название, режимы, вопросы и длину партии";
  const ms = c.ms.filter((m) => m !== 1);
  if (c.n < ms.length) return "Увеличьте число вопросов до " + ms.length;
  for (const m of c.ms) {
    const need =
      m === 1 ? c.polls : Math.ceil((c.n - ms.indexOf(m)) / ms.length);
    if (c.bank.filter((x) => x.m === m).length < need)
      return modes[m] + " Нужно вопросов: " + need;
  }
}
export function valid(t, a) {
  return (
    a.length === (t.m === 3 ? 3 : 1) &&
    a.every(
      (s) =>
        s.trim() &&
        (t.m === 4
          ? ["Да", "Нет"].includes(s)
          : t.m !== 2 || t.options.includes(s)),
    ) &&
    new Set(a.map((s) => s.trim().toLowerCase())).size === a.length
  );
}
