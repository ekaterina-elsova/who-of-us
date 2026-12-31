export function assignTitles(stats, history) {
  const wins = (p, mode) =>
    history.filter((t) => t.m === mode && t.votes[p.id]?.delta > 0).length;
  for (const p of stats) p.title = "";
  for (const [title, score] of [
    ["Главный детектив компании", (p) => p.counts[0]],
    ["Самый загадочный", (p) => p.counts[1]],
    ["Любимчик компании", (p) => p.counts[2]],
    [
      "Знаток компании",
      (p) => history.reduce((s, t) => s + (t.votes[p.id]?.hits || 0), 0),
    ],
    ["Гроза выдумщиков", (p) => wins(p, 3)],
    ["Чтец мыслей", (p) => wins(p, 4)],
    [
      "Мастер риска",
      (p) =>
        history.filter((t) => t.votes[p.id]?.double && t.votes[p.id].delta > 0)
          .length,
    ],
    ["Следопыт", (p) => wins(p, 0)],
  ]) {
    const best = Math.max(...stats.map(score));
    const winner = stats.find((p) => !p.title && best > 0 && score(p) === best);
    if (winner) winner.title = title;
  }
  const other = [
    "Душа компании",
    "Звезда вечеринки",
    "Герой вечера",
    "Магнит удачи",
    "Мастер интриги",
    "Легенда тусовки",
    "Скрытый талант",
    "Секретный агент",
  ];
  for (const p of stats) if (!p.title) p.title = other.shift();
}
