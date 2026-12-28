export const modes = [
  "Чья история?",
  "Кто из нас?",
  "Угадай ответ",
  "Правда или вымысел",
];
export const defaults = [
  [
    "Какой твой самый зашкварный поступок?",
    "Когда ты смеялся в самый неподходящий момент?",
    "Расскажи о странной покупке",
    "Что случилось с тобой в дороге?",
    "Какая у тебя смешная привычка?",
    "Какой сюрприз пошёл не по плану?",
    "В какую нелепицу ты верил в детстве?",
    "Как ты однажды всех удивил?",
    "Какое приключение началось с ошибки?",
    "Чем запомнился твой самый странный Новый год?",
  ],
  [
    "Кто первым уснёт на вечеринке?",
    "Кто проспит собственную свадьбу?",
    "Кто заведёт енота?",
    "Кто станет звездой караоке?",
    "Кто лучше всех хранит секреты?",
    "Кто случайно станет миллионером?",
    "Кто заблудится во дворе?",
    "Кто устроит спонтанную поездку?",
    "Кто первым нарядит ёлку?",
    "Кто съест все мандарины?",
  ],
  [
    "Где ты проведёшь отпуск?|В горах|У моря|Дома|В походе",
    "Какую силу выберешь?|Полёт|Невидимость|Телепортация",
    "Что закажешь ночью?|Пиццу|Роллы|Шаурму",
    "Какой питомец тебе подходит?|Кот|Пёс|Игуана",
    "Какой фильм включишь?|Комедию|Драму|Ужасы",
    "Что выберешь?|Чай|Кофе|Какао",
    "Где жить?|Город|Деревня|Остров",
    "Твой сезон?|Лето|Осень|Зима|Весна",
    "Что возьмёшь на остров?|Книгу|Гитару|Удочку",
    "Любимый праздник?|Новый год|День рождения|Масленица",
  ],
  [
    "Детство",
    "Привычки",
    "Путешествия",
    "Школа",
    "Друзья",
    "Работа",
    "Покупки",
    "Хобби",
    "Еда",
    "Новый год",
  ].map((x) => x + ". Напиши два факта и одну выдумку"),
].flatMap((a, m) =>
  a.map((s, i) => {
    const [q, ...options] = s.split("|");
    return {
      q,
      m,
      options,
      cat: i === 9 ? "Праздники" : "Для друзей",
      common: m === 1 || i % 2 === 0,
    };
  }),
);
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
    c.bank.length > 300 ||
    c.bank.some((x) => validate(x)) ||
    !Array.isArray(c.ms) ||
    !c.ms.length ||
    new Set(c.ms).size !== c.ms.length ||
    c.ms.some((m) => ![0, 1, 2, 3].includes(m)) ||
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
    a.every((s) => s.trim() && (t.m !== 2 || t.options.includes(s))) &&
    new Set(a.map((s) => s.trim().toLowerCase())).size === a.length
  );
}
