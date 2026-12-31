import { readdirSync, readFileSync, mkdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { randomInt, randomUUID } from "node:crypto";
const root = "Озвучка";
const folders = {
  start: "Начало игры",
  close: "Завершение раунда",
  end: "Финал",
  win: "Победа",
  wait: "Ожидание игроков",
  miss: "Особые события/Никто не угадал",
  all: "Особые события/Все угадали",
  unanimous: "Особые события/Единогласно",
  risk: "Особые события/Неудачное удвоение",
  lead: "Особые события/Смена лидера",
  ...Object.fromEntries(
    [
      "Чья история",
      "Кто из нас",
      "Чей ответ",
      "Правда или вымысел",
      "Да или нет",
      "Случайное фото",
    ].map((x, i) => ["mode" + i, "Начало раунда/" + x]),
  ),
};
const paths = new Map(),
  groups = {};
let refreshed = 0;
function duration(b) {
  const pos = b.indexOf("mvhd");
  if (pos < 4) return 0;
  const v = b[pos + 4],
    t = pos + (v ? 24 : 16);
  return Math.ceil(
    (1000 * (v ? Number(b.readBigUInt64BE(t + 4)) : b.readUInt32BE(t + 4))) /
      b.readUInt32BE(t),
  );
}
export function scan() {
  if (Date.now() - refreshed < 3000) return;
  refreshed = Date.now();
  for (const key of Object.keys(folders)) groups[key] = [];
  for (const [key, folder] of Object.entries({ ...folders, old: "" })) {
    const dir = join(root, folder);
    try {
      mkdirSync(dir, { recursive: true });
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        if (!entry.isFile() || !/[.]m4a$/i.test(entry.name)) continue;
        const category =
          key === "old"
            ? /^Начало/i.test(entry.name)
              ? "start"
              : /^Раундзакрыт/i.test(entry.name)
                ? "close"
                : /^Конец/i.test(entry.name)
                  ? "end"
                  : null
            : key;
        if (!category) continue;
        try {
          const file = join(dir, entry.name),
            stat = statSync(file);
          if (stat.size > 8000000) continue;
          const url =
            "/voice/" +
            Buffer.from(file + ":" + stat.mtimeMs).toString("base64url") +
            ".m4a";
          if (!paths.has(url)) {
            const ms = duration(readFileSync(file));
            if (!(ms > 0 && ms <= 30000)) continue;
            paths.set(url, { file, ms });
          }
          groups[category].push({ url, ms: paths.get(url).ms });
        } catch {}
      }
    } catch {}
  }
}
scan();
export function voiceFile(path) {
  return paths.get(path)?.file;
}
export function catalog() {
  scan();
  return Object.values(groups)
    .flat()
    .map((x) => x.url);
}
function draw(r, key) {
  const pool = groups[key] || [];
  if (!pool.length) return null;
  const history = (r.played ??= {});
  let used = history[key] ?? [];
  const last = used.at(-1);
  if (pool.every((c) => used.includes(c.url))) used = [];
  const options = pool.filter(
    (x) => !used.includes(x.url) && (pool.length === 1 || x.url !== last),
  );
  const clip = options[randomInt(options.length)];
  history[key] = [...used, clip.url];
  return clip;
}
function make(kind) {
  return { kind, id: randomUUID(), at: Date.now(), clips: [], length: 0 };
}
function add(r, event, key, delay) {
  const clip = draw(r, key);
  if (!clip) return delay;
  event.clips.push({ ...clip, delay });
  return delay + clip.ms;
}
export function intro(r) {
  scan();
  const finale = r.stage === r.stages.length;
  const event = make(finale ? "finale" : "intro");
  if (finale) {
    const end = add(r, event, "end", 550);
    event.podium = Math.max(4500, end + 350);
    event.winner = event.podium + 3400;
    event.length = Math.max(
      event.winner + 3000,
      add(r, event, "win", event.winner + 150) + 500,
    );
  } else {
    event.card =
      r.stage === 0 ? Math.max(5600, add(r, event, "start", 450) + 600) : 0;
    event.length = Math.max(
      event.card + 2800,
      add(r, event, "mode" + r.stages[r.stage].m, event.card + 350) + 350,
    );
  }
  return event;
}
export function summary(r) {
  scan();
  const e = make("summary");
  const end = add(r, e, "close", 450);
  e.length = Math.max(3950, end + 300);
  const leader = r.players.find(
    (p) => p.score === Math.max(...r.players.map((q) => q.score)),
  );
  if (
    leader &&
    r.before[leader.id] < Math.max(...Object.values(r.before)) &&
    randomInt(4) === 0
  )
    e.length = add(r, e, "lead", e.length);
  return e;
}
export function comment(r) {
  if (randomInt(4) !== 0) return;
  const t = r.round,
    vs = Object.values(t.votes);
  if (!vs.length) return;
  const key = t.bonus
    ? "miss"
    : vs.some((v) => v.delta < 0)
      ? "risk"
      : t.m === 1 &&
          vs.length === r.players.length &&
          new Set(vs.map((v) => v.choice)).size === 1
        ? "unanimous"
        : vs.length === r.players.length - Number(!!t.author) &&
            vs.every((v) => v.delta > 0 && (!t.match || v.delta === 100))
          ? "all"
          : null;
  if (!key) return;
  const event = make("comment");
  event.length = add(r, event, key, 400);
  if (event.clips.length) return event;
}
export function waiting(r) {
  const event = make("wait");
  event.length = add(r, event, "wait", 400);
  return event.clips.length ? event : null;
}
