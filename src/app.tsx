import { cleanBank } from "./legacy.mjs";
import { levels, withPacks } from "./packs.mjs";
import React, { useState as state, useEffect as effect, useRef } from "react";
import { createRoot } from "react-dom/client";
import { io } from "socket.io-client";
import { Doll, looks } from "./dolls";
import { modes, defaults, problem, validate, valid } from "./questions.mjs";
import "@fontsource/exo-2/cyrillic-800-italic.css";
import "@fontsource/exo-2/latin-800-italic.css";
import "@fontsource/russo-one/cyrillic-400.css";
import "./style.css";
import { Crop, Gallery } from "./media";

const socket = io(),
  params = new URLSearchParams(location.search),
  external = location.hash.startsWith("#screen=");
let display = external;
let session,
  offset = 0,
  notify,
  config,
  base = location.origin;
const store = localStorage,
  read = (k, d) => JSON.parse(store.getItem(k) || "null") ?? d;
const sound = new Audio();
sound.loop = true;
sound.volume = 0.18;
let ctx;
function beep(f) {
  if (!ctx || ctx.state !== "running") return;
  const o = ctx.createOscillator(),
    g = ctx.createGain();
  o.connect(g);
  g.connect(ctx.destination);
  o.frequency.value = f;
  g.gain.value = 0.06;
  g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.22);
  o.start();
  o.stop(ctx.currentTime + 0.23);
}
function send(a, ok = () => {}) {
  if (!socket.connected) return notify("Нет связи. Дождитесь подключения");
  socket.timeout(7000).emit("action", a, (e, r) => {
    if (e) return notify("Сервер не ответил. Обновите страницу");
    if (r.error) {
      if (a.type === "enter" && a.key && !external) {
        display = false;
        store.removeItem("room" + a.code);
        session = null;
        if (store.lastParty === a.code) store.removeItem("lastParty");
      }
      return notify(r.error);
    }
    if (r.key && !external) {
      session = r;
      if (!r.ghost) store.setItem("room" + r.code, r.key);
      store.setItem("lastParty", r.code);
      history.replaceState(null, "", "/?room=" + r.code);
    }
    ok(r);
  });
}
function lookup(code, go) {
  send({ type: "check", code }, (v) =>
    v.watch ? send({ type: "enter", code }) : go(code),
  );
}
function Home({ go }) {
  const [code, set] = state(params.get("room") || "");
  function enter(e) {
    e.preventDefault();
    const key = store.getItem("room" + code);
    if (key) send({ type: "enter", code, key });
    else lookup(code, go);
  }
  return (
    <section className="home">
      <div className="logo">
        <h1>
          КТО
          <br />
          <span>ИЗ НАС?</span>
        </h1>
      </div>
      <div className="horizon">
        <i />
        <i />
      </div>
      <form onSubmit={enter}>
        <button type="button" className="hot" onClick={() => go("settings")}>
          ▶　Создать комнату
        </button>
        <div className="or">или</div>
        <input
          aria-label="Код комнаты"
          placeholder="Код комнаты"
          inputMode="numeric"
          pattern="[0-9]{6}"
          required
          maxLength={6}
          value={code}
          onChange={(e) => set(e.target.value.replace(/\D/g, ""))}
        />
        <button className="chrome">Войти</button>
        {store.lastParty && (
          <a href={"/?room=" + store.lastParty}>
            Вернуться в комнату {store.lastParty}
          </a>
        )}
        <button type="button" className="link" onClick={() => go("help")}>
          ⓘ　Как играть
        </button>
      </form>
    </section>
  );
}
function Help() {
  return (
    <>
      <h1>Как играть</h1>
      <ol>
        <li>
          Создайте комнату на компьютере. Подключитесь с телефонов по QR или
          коду. Первый вошедший игрок становится ведущим. Нужно 2–8 игроков.
        </li>
        <li>
          В «Да или нет?» угадывайте ответ конкретного игрока. В «Правде или
          вымысле» ищите ложь. Выберите персонажа и заполните анкету втайне от
          друзей. Ведущий тоже играет.
        </li>
        <li>
          Когда все готовы, ведущий запускает игру с телефона. До старта можно
          добавить фото для раунда «Чьё это фото?».
        </li>
        <li>
          На телефоне выберите автора истории, ответ друга или выдумку. В «Кто
          из нас?» голосуйте за любого игрока без очков.
        </li>
        <li>
          В «Чей ответ?» сопоставьте чужие ответы с именами. За каждую верную
          пару даётся 100 очков. На этот раунд есть 45–80 секунд, удвоение
          недоступно. В остальных раундах у вас 30 секунд. Угадали — получаете
          100 очков. Один раз можно рискнуть и получить 200 или потерять 100.
        </li>
        <li>
          В своём раунде можно отдыхать. Если никто не угадает автора истории
          или фото при наличии голосов, автор получит 100 очков.
        </li>
        <li>
          При выходе вернитесь через тот же браузер по коду или кнопке на
          главной. Новые гости после старта становятся зрителями. После
          раскрытия обсудите историю. Ведущий переключает раунды. Альбом
          доступен сутки после финала.
        </li>
      </ol>
    </>
  );
}
const initial = {
  title: "Вечеринка",
  ms: [0, 1, 2, 3, 4],
  adult: [false],

  gallery: false,
  n: 5,
  polls: 3,
  winter: false,
};
function Settings() {
  const [c, set] = state(config || initial),
    [bank, B] = state(() => {
      return cleanBank(read("bank", null), defaults);
    }),
    [edit, E] = state(false),
    [off, O] = state([]),
    [err, F] = state("");
  const patch = (x) => set({ ...c, ...x });
  const active = {
    ...c,
    bank: bank.filter((x) => !off.includes(x.cat) && !x.disabled),
  };
  const error = problem(withPacks(active));
  function save(b) {
    store.setItem("bank", JSON.stringify(b));
    B(b);
  }
  if (edit) return <Editor bank={bank} save={save} close={() => E(false)} />;
  return (
    <>
      <h1>Новая комната</h1>
      <label>
        Название вечеринки
        <input
          value={c.title}
          maxLength={60}
          onChange={(e) => patch({ title: e.target.value })}
        />
      </label>
      <h2>Режимы</h2>
      {modes.map((m, i) => (
        <label key={i}>
          <input
            type="checkbox"
            checked={c.ms.includes(i)}
            onChange={(e) =>
              patch({
                ms: e.target.checked
                  ? [...c.ms, i]
                  : c.ms.filter((x) => x !== i),
              })
            }
          />
          {m}
        </label>
      ))}
      <button
        className="photoToggle"
        aria-pressed={c.gallery}
        onClick={() => patch({ gallery: !c.gallery })}
      >
        {c.gallery ? "✓ " : ""}Случайное фото из галереи
      </button>
      {c.gallery && (
        <p>
          От 3 игроков. Каждый добавит один снимок до старта. Для игры только с
          фото отключите остальные режимы.
        </p>
      )}
      <h2>Категории</h2>
      <div className="row spicy">
        {levels.map((x, j) => (
          <button
            key={x}
            aria-pressed={c.adult[j]}
            onClick={() =>
              patch({ adult: c.adult.map((v, k) => (j === k ? !v : v)) })
            }
          >
            {c.adult[j] ? "✓ " : ""}
            {x}
          </button>
        ))}
      </div>
      {c.adult.some(Boolean) && (
        <p>
          Только для совершеннолетних.{" "}
          {c.adult[0] ? "18+ — секс, алкоголь и свидания. " : ""}
        </p>
      )}
      {[...new Set(bank.map((x) => x.cat))].map((x) => (
        <label key={x}>
          <input
            type="checkbox"
            checked={!off.includes(x)}
            onChange={(e) =>
              O(e.target.checked ? off.filter((y) => y !== x) : [...off, x])
            }
          />
          {x}
        </label>
      ))}
      <small>
        Вопросов для выбранных режимов —{" "}
        {withPacks(active).bank.filter((t) => c.ms.includes(t.m)).length}
      </small>
      <button onClick={() => E(true)}>Редактор вопросов · Excel</button>
      {["n", "polls"].map(
        (k, i) =>
          (i ? c.ms.includes(1) : c.ms.some((m) => m !== 1)) && (
            <label key={k}>
              {i ? "Общих голосований" : "Вопросов на игрока"}
              <select
                value={c[k]}
                onChange={(e) => patch({ [k]: +e.target.value })}
              >
                {Array.from({ length: 10 }, (_, i) => (
                  <option key={i}>{i + 1}</option>
                ))}
              </select>
            </label>
          ),
      )}
      <label>
        <input
          type="checkbox"
          checked={!!c.individual}
          onChange={(e) => patch({ individual: e.target.checked })}
        />
        Начать с индивидуального вопроса
      </label>
      <label>
        <input
          type="checkbox"
          checked={!!c.winter}
          onChange={(e) => patch({ winter: e.target.checked })}
        />
        Новогодняя тема
      </label>
      <p>
        {error ||
          "На четверых примерно " +
            ((c.ms.some((m) => m !== 1)
              ? Array.from({ length: c.n }, (_, i) =>
                  c.ms.filter((m) => m !== 1)[
                    i % c.ms.filter((m) => m !== 1).length
                  ] === 2
                    ? 1
                    : 4,
                ).reduce((a, b) => a + b, 0)
              : 0) +
              (c.ms.includes(1) ? c.polls : 0) +
              (c.gallery ? 4 : 0)) +
            " мин без анкеты и обсуждений"}
      </p>
      <button
        className="hot"
        disabled={!!error}
        onClick={() => {
          config = c;
          send({ type: "create", config: active });
        }}
      >
        Создать комнату
      </button>
    </>
  );
}
function Editor({ bank, save, close }) {
  const [i, I] = state(-1),
    [x, X] = state(defaults[0]),
    [preview, P] = state(null);
  const put = (b) => {
    if (b.length > 300) return notify("Максимум 300 вопросов");
    save(b);
    I(-1);
    P(null);
  };
  function start(j) {
    I(j);
    X(bank[j] || { cat: "Свои", q: "", m: 0, common: true, options: [] });
  }
  if (i >= 0)
    return (
      <>
        <h2>Вопрос</h2>
        <label>
          Категория
          <input
            maxLength={50}
            value={x.cat}
            onChange={(e) => X({ ...x, cat: e.target.value })}
          />
        </label>
        <select
          aria-label="Механика"
          value={x.m}
          onChange={(e) =>
            X({ ...x, m: +e.target.value, options: [], common: true })
          }
        >
          {modes.map((m, j) => (
            <option value={j} key={m}>
              {m}
            </option>
          ))}
        </select>
        <textarea
          aria-label="Задание"
          maxLength={250}
          value={x.q}
          onChange={(e) => X({ ...x, q: e.target.value })}
        />
        {x.m !== 2 && x.m !== 1 && (
          <label>
            <input
              type="checkbox"
              checked={x.common}
              onChange={(e) => X({ ...x, common: e.target.checked })}
            />
            Общий вопрос
          </label>
        )}
        <p>{validate(x)}</p>
        <button
          className="hot"
          disabled={!!validate(x)}
          onClick={() => {
            let b = bank.slice();
            b[i] = x;
            put(b);
          }}
        >
          Сохранить
        </button>
        {bank[i] && (
          <button
            onClick={() =>
              confirm("Удалить вопрос?") && put(bank.filter((_, j) => j !== i))
            }
          >
            Удалить
          </button>
        )}
        <button onClick={() => I(-1)}>Отмена</button>
      </>
    );
  return (
    <>
      <button onClick={close}>К настройкам</button>
      <h1>Вопросы</h1>
      <button onClick={() => start(bank.length)}>Добавить вопрос</button>
      <button
        onClick={() =>
          put([
            ...bank,
            ...defaults.filter((t) => !bank.some((x) => x.q === t.q)),
          ])
        }
      >
        Добавить недостающие встроенные вопросы
      </button>
      <button onClick={async () => (await import("./excel")).download(bank)}>
        Скачать набор
      </button>
      <button
        onClick={async () =>
          (await import("./excel")).download(
            [0, 1, 2, 3, 4].map((m) => defaults.find((t) => t.m === m)),
          )
        }
      >
        Шаблон Excel
      </button>
      <label>
        Загрузить XLSX
        <input
          type="file"
          accept=".xlsx"
          onChange={async (e) => {
            const f = e.target.files[0];
            if (f)
              try {
                P(await (await import("./excel")).load(f));
              } catch (e) {
                P(null);
                notify(e.message);
              }
          }}
        />
      </label>
      {preview && (
        <article>
          <h2>Импорт · {preview.length}</h2>
          {preview.map((t, j) => (
            <p key={j}>
              {t.q} {bank.some((y) => y.q === t.q) ? "· уже есть" : ""}
            </p>
          ))}
          <button
            onClick={() =>
              put([
                ...bank,
                ...preview.filter((t) => !bank.some((y) => y.q === t.q)),
              ])
            }
          >
            Добавить новые
          </button>
          <button
            onClick={() => confirm("Заменить весь набор?") && put(preview)}
          >
            Заменить
          </button>
        </article>
      )}
      {bank.map((t, j) => (
        <div className="row" key={j}>
          <input
            type="checkbox"
            aria-label="Включить"
            checked={!t.disabled}
            onChange={() =>
              save(
                bank.map((y, k) =>
                  k === j ? { ...y, disabled: !y.disabled } : y,
                ),
              )
            }
          />
          <button onClick={() => start(j)}>
            <small>
              {t.cat} · {modes[t.m]}
            </small>
            {t.q}
          </button>
        </div>
      ))}
    </>
  );
}
function Profile({ r, code }) {
  const [p, P] = state(read("profile", { look: 0, name: "", photo: "" })),
    [img, A] = state(null);
  if (img)
    return (
      <Crop
        img={img}
        save={(photo) => {
          P({ ...p, photo });
          A(null);
        }}
        cancel={() => A(null)}
      />
    );
  return (
    <>
      {r?.host && <Invite r={r} />}
      <h1>Выбери персонажа</h1>
      <div className="stage">
        <Doll p={p} />
      </div>
      <label className="chrome file">
        {p.photo ? "Сменить фото" : "Добавить фото"}
        <input
          type="file"
          accept="image/*"
          onChange={async (e) => {
            const f = e.target.files[0];
            if (!f) return;
            if (f.size > 15000000) return notify("Фото должно быть до 15 МБ");
            const im = new Image();
            im.src = URL.createObjectURL(f);
            try {
              await im.decode();

              A(im);
            } catch {
              notify("Не удалось открыть фото");
            } finally {
              URL.revokeObjectURL(im.src);
            }
          }}
        />
      </label>
      <div className="looks">
        {looks.map((n, i) => (
          <button
            key={i}
            aria-label={n}
            aria-pressed={p.look === i}
            onClick={() => P({ ...p, look: i })}
          >
            <Doll p={{ ...p, look: i }} />
          </button>
        ))}
      </div>
      <label>
        Имя
        <input
          maxLength={18}
          value={p.name}
          onChange={(e) => P({ ...p, name: e.target.value })}
        />
      </label>
      <p>
        Все игроки смогут скачать альбом с персонажами, раскрытыми ответами и
        голосами. Комната удалится через сутки после финала.
      </p>
      <button
        className="hot"
        disabled={!p.name.trim()}
        onClick={() =>
          send({ type: r ? "profile" : "enter", profile: p, code }, () =>
            store.setItem("profile", JSON.stringify(p)),
          )
        }
      >
        К анкете
      </button>
      <button
        className="link"
        onClick={() => {
          store.removeItem("profile");
          P({ name: "", look: 0, photo: "" });
        }}
      >
        Сбросить профиль на устройстве
      </button>
    </>
  );
}
function Invite({ r }) {
  const [url, U] = state(base),
    [qr, Q] = state(""),
    [addresses, L] = state([]);
  effect(() => {
    if (["localhost", "127.0.0.1"].includes(location.hostname))
      fetch("/lan")
        .then((res) => res.json())
        .then((a) => {
          L(a);
          if (a.length) U((base = a[0]));
        });
  }, []);
  const link = url + "/?room=" + r.code;
  effect(() => {
    import("qrcode").then((m) => m.default.toDataURL(link)).then(Q);
  }, [link]);
  return (
    <article>
      <small>Код комнаты</small>
      <strong className="code">{r.code}</strong>
      <details open={display}>
        <summary>Пригласить друзей</summary>
        {qr && <img width="155" height="155" src={qr} alt="QR-код входа" />}
        {addresses.length > 1 && (
          <select
            aria-label="Адрес сети"
            value={url}
            onChange={(e) => U((base = e.target.value))}
          >
            {addresses.map((a) => (
              <option key={a}>{a}</option>
            ))}
          </select>
        )}
        <input
          aria-label="Ссылка"
          readOnly
          value={link}
          onFocus={(e) => e.target.select()}
        />
        <button
          onClick={() =>
            navigator.clipboard
              ?.writeText(link)
              .then(() => notify("Ссылка скопирована"))
              .catch(() => prompt("Скопируйте ссылку", link)) ??
            prompt("Скопируйте ссылку", link)
          }
        >
          Скопировать ссылку
        </button>
        {r.host && (
          <a
            target="_blank"
            rel="noreferrer"
            href={link + "#screen=" + r.screen}
          >
            Открыть общий экран ↗
          </a>
        )}
        {r.host && (
          <button
            onClick={() =>
              prompt("Ссылка для телевизора", link + "#screen=" + r.screen)
            }
          >
            Ссылка для телевизора
          </button>
        )}
      </details>
    </article>
  );
}
function Form({ r }) {
  const [i, I] = state(0),
    [a, A] = state(r.answers),
    [status, S] = state(""),
    seq = useRef(0),
    t = r.tasks[i];
  function update(k, v) {
    const b = a.map((arr, j) =>
      i === j
        ? Array.from({ length: t.m === 3 ? 3 : 1 }, (_, l) =>
            l === k ? v : arr[l] || "",
          )
        : arr,
    );
    A(b);
    S("Сохраняем…");
    let n = ++seq.current;
    clearTimeout(window.draft);
    window.draft = setTimeout(
      () =>
        send(
          { type: "answers", data: b },
          () => n === seq.current && S("Сохранено"),
        ),
      350,
    );
  }
  effect(() => {
    function retry() {
      if (status === "Сохраняем…")
        send({ type: "answers", data: a }, () => S("Сохранено"));
    }
    socket.on("connect", retry);
    return () => socket.off("connect", retry);
  }, [status, a]);
  effect(() => () => clearTimeout(window.draft), []);
  return (
    <>
      <small>
        {r.title} · Вопрос {i + 1} из {a.length}
      </small>
      <progress max={a.length} value={i + 1} />
      <h2>{modes[t.m]}</h2>
      <h1>{t.q}</h1>
      {t.m === 3 && <p>Напишите два правдивых ответа и один выдуманный.</p>}
      {t.m === 2 && (
        <p>
          Все получат этот вопрос. Напишите ответ своими словами, без подписи.
        </p>
      )}
      {t.m === 4
        ? ["Да", "Нет"].map((o) => (
            <button
              key={o}
              aria-pressed={a[i][0] === o}
              onClick={() => update(0, o)}
            >
              {o}
            </button>
          ))
        : (t.m === 3
            ? ["Правда 1", "Правда 2", "Выдумка"]
            : ["Твой ответ"]
          ).map((l, k) => (
            <label key={l}>
              {l}
              <textarea
                maxLength={280}
                value={a[i][k] || ""}
                onChange={(e) => update(k, e.target.value)}
              />
            </label>
          ))}
      <small aria-live="polite">{status}</small>
      {i > 0 && <button onClick={() => I(i - 1)}>Назад</button>}
      <button
        className="hot"
        disabled={!valid(t, a[i])}
        onClick={() => {
          if (i < a.length - 1) return I(i + 1);
          clearTimeout(window.draft);
          send({ type: "answers", data: a, ready: true });
        }}
      >
        {i === a.length - 1 ? "Я готов" : "Дальше"}
      </button>
    </>
  );
}
function Board({ r }) {
  return (
    <div className="board">
      {[...r.players]
        .sort((a, b) => b.score - a.score)
        .map((p) => (
          <div key={p.id}>
            <Doll p={p} />
            <b>{p.name}</b>
            <small>
              {r.phase === "lobby"
                ? p.ready
                  ? "✓ Готов"
                  : "Заполняет"
                : p.score + " очк."}
            </small>
            {r.host && r.phase === "lobby" && p.id !== r.me && (
              <button
                className="link"
                onClick={() =>
                  confirm("Исключить " + p.name + "?") &&
                  send({ type: "remove", id: p.id })
                }
              >
                Убрать
              </button>
            )}
          </div>
        ))}
    </div>
  );
}
function Lobby({ r }) {
  const me = r.players.find((p) => p.id === r.me);
  if (!display && !me) return <Profile r={r} />;
  if (me && r.gallery && !r.snap)
    return (
      <>
        <h1>Чьё это фото?</h1>
        <Gallery r={r} send={send} notify={notify} />
      </>
    );
  if (me && !me.ready) return <Form r={r} />;
  const pair = r.pair && r.players.length === 2,
    can =
      r.players.length >= (r.gallery ? 3 : 2) &&
      r.players.every((p) => p.ready) &&
      !(pair && r.only);
  return (
    <>
      <h1>{r.title}</h1>
      {r.display && (
        <p>Сканируйте QR-код телефоном. Первый игрок станет ведущим.</p>
      )}
      {r.me && r.gallery && <Gallery r={r} send={send} notify={notify} />}
      <Invite r={r} />
      <h2>
        Готовы {r.players.filter((p) => p.ready).length} из {r.players.length}
      </h2>
      <Board r={r} />
      {r.host ? (
        <>
          <p>
            {r.gallery && r.players.length < 3
              ? "Для фотораунда нужно минимум три игрока"
              : pair
                ? r.only
                  ? "Для угадывания авторов нужен третий игрок"
                  : "Вдвоём играем без «Чей ответ?» и «Чья история?»"
                : can
                  ? "Все в сборе!"
                  : "Ждём остальных игроков"}
          </p>
          <button
            className="hot"
            disabled={!can}
            onClick={() => {
              if (
                !pair ||
                confirm("Продолжить без «Чей ответ?» и «Чья история?»?")
              )
                send({ type: "start", pair });
            }}
          >
            Начать игру
          </button>
        </>
      ) : (
        <p>Ждём, когда ведущий запустит игру</p>
      )}
      {r.tasks?.length > 0 && (
        <button onClick={() => send({ type: "answers", data: r.answers })}>
          Изменить ответы
        </button>
      )}
    </>
  );
}
function Clock({ until }) {
  const [now, N] = state(Date.now());
  effect(() => {
    let id = setInterval(() => N(Date.now()), 250);
    return () => clearInterval(id);
  }, []);
  const n = Math.max(0, Math.ceil((until - offset - now) / 1000));
  effect(() => {
    if (n <= 3) beep(540);
  }, [n]);
  return <b className="clock">{n} с</b>;
}
function Round({ r }) {
  const [double, D] = state(false),
    t = r.t,
    live = r.phase === "vote",
    ps = r.players;
  const person = (id) => ps.find((p) => p.id === id),
    name = (id) => person(id)?.name;
  const allowed = live && !!r.me && !t.chosen && !t.mine;
  const voters = (o) => ps.filter((p) => t.votes?.[p.id]?.choice === o);
  const total = Object.keys(t.votes || {}).length;
  const max = Math.max(...t.options.map((o) => voters(o).length));
  return (
    <>
      <div className="row">
        <small>
          Раунд {r.index} / {r.total}
        </small>
        {live && <Clock until={t.until} />}
      </div>
      <article>
        <small>
          {t.snap ? "Фотораунд" : modes[t.m]}{" "}
          {t.author && t.m >= 2 && "· " + name(t.author)}
        </small>
        {live && (
          <h1 className="instruction">
            {t.match
              ? t.chosen
                ? "Ответы приняты"
                : "Сопоставьте ответы с именами"
              : t.mine
                ? "Это ваш раунд. Ждите ответов друзей"
                : t.chosen
                  ? "Голос принят"
                  : t.snap
                    ? "Выберите, из чьей галереи этот снимок"
                    : [
                        "Выберите автора истории",
                        "Проголосуйте за одного из игроков",
                        "Угадайте ответ игрока " + name(t.author),
                        "Проголосуйте за неправду",
                        "Как отвечает " + name(t.author) + " — да или нет?",
                      ][t.m]}
          </h1>
        )}
        {!t.snap && <h2 className="prompt">{t.q}</h2>}
        {t.snap && (
          <img className="snap" src={t.snap} alt="Угадайте автора снимка" />
        )}
        {t.story && <h2>«{t.story}»</h2>}
      </article>
      {t.match ? (
        <Matching r={r} />
      ) : (
        <>
          {allowed && t.m !== 1 && !r.used && (
            <button aria-pressed={double} onClick={() => D(!double)}>
              {double ? "✓ Ставка ×2 · отменить" : "Удвоить очки ×2"}
            </button>
          )}
          {live && (
            <p>
              {t.chosen
                ? "Голос принят. "
                : t.mine
                  ? "Твой раунд. Голосовать не нужно. "
                  : ""}
              Голосов {t.count} из {ps.length - Number(t.m !== 1)}
            </p>
          )}
          {!live && (
            <h2>
              {t.m === 1
                ? total
                  ? "Выбор компании"
                  : "Никто не успел"
                : t.m === 0
                  ? "Автор — " + name(t.author)
                  : (t.m === 3 ? "Выдумка — " : "Ответ — ") + t.correct}
            </h2>
          )}
          <div className={t.m < 2 ? "players" : ""}>
            {t.options.map((o) => {
              const win =
                !live &&
                (t.m === 1
                  ? max > 0 && voters(o).length === max
                  : t.correct === o);
              return (
                <button
                  key={o}
                  className={"choice " + (win ? "win" : "")}
                  disabled={!allowed}
                  aria-pressed={live && o === t.chosen}
                  onClick={() =>
                    send({ type: "vote", id: t.id, choice: o, double })
                  }
                >
                  {t.m < 2 && <Doll p={person(o)} />}
                  <span>
                    {win ? "★ " : ""}
                    {t.m < 2 ? name(o) : o}
                  </span>
                  {!live && (
                    <small>
                      {t.m === 1 && total
                        ? Math.round((voters(o).length * 100) / total) + "% "
                        : ""}
                      {voters(o)
                        .map(
                          (p) =>
                            p.name +
                            (p.id === t.author
                              ? " (маскировка)"
                              : t.m === 1
                                ? ""
                                : " " +
                                  (t.votes[p.id].delta >= 0 ? "+" : "") +
                                  t.votes[p.id].delta),
                        )
                        .join(", ")}
                    </small>
                  )}
                </button>
              );
            })}
          </div>
        </>
      )}
      {!live && (
        <>
          {t.bonus && <p>Никто не угадал! Автору +100</p>}
          {ps.some((p) => !t.votes[p.id] && p.id !== t.author) && (
            <p>
              Без голоса:{" "}
              {ps
                .filter((p) => !t.votes[p.id] && p.id !== t.author)
                .map((p) => p.name)
                .join(", ")}
            </p>
          )}
          {r.host && (
            <button
              className="hot"
              onClick={() => send({ type: "next", id: t.id })}
            >
              {r.index === r.total ? "К итогам" : "Дальше"}
            </button>
          )}
          <Board r={r} />
        </>
      )}
      {!!r.me && (
        <div className="row">
          {["🔥", "😂", "❤️", "👏"].map((icon) => (
            <button key={icon} onClick={() => send({ type: "react", icon })}>
              {icon}
            </button>
          ))}
        </div>
      )}
    </>
  );
}
function Final({ r, go }) {
  const titles = ["Лучший детектив", "Самый загадочный", "Любимчик компании"];
  const stats = r.players.map((p) => {
    const votes = r.history.filter(
      (t) => t.m !== 1 && t.author !== p.id && t.votes[p.id],
    );
    return {
      ...p,
      num: votes.reduce((n, t) => n + (t.match ? r.players.length - 1 : 1), 0),
      counts: [
        votes.reduce(
          (n, t) =>
            n +
            (t.match
              ? t.votes[p.id].hits
              : Number(t.votes[p.id].choice === t.correct)),
          0,
        ),
        r.history.filter((t) => t.bonus && t.author === p.id).length,
        r.history
          .filter((t) => t.m === 1)
          .reduce(
            (s, t) =>
              s +
              Object.values(t.votes).filter((v) => v.choice === p.id).length,
            0,
          ),
      ],
    };
  });
  const awards = titles
    .map((title, i) => {
      const max = Math.max(...stats.map((s) => s.counts[i]));
      return max
        ? title +
            " — " +
            stats
              .filter((s) => s.counts[i] === max)
              .map((s) => s.name)
              .join(", ")
        : "";
    })
    .filter(Boolean);
  async function download(pdf) {
    try {
      await (await import("./export")).album(r, stats, awards, pdf);
    } catch {
      notify("Ошибка сохранения. Попробуйте ещё раз");
    }
  }
  return (
    <>
      <Podium r={r} />
      <details>
        <summary>Все результаты</summary>
        <Board r={r} />
      </details>
      {awards.map((a) => (
        <h2 key={a}>{a}</h2>
      ))}
      {!!r.me && (
        <>
          <p>Скачать до {new Date(r.end + 86400000).toLocaleString("ru")}</p>
          <button className="hot" onClick={() => download(true)}>
            Альбом PDF
          </button>
          <button onClick={() => download(false)}>Моя карточка PNG</button>
          {r.host && (
            <button onClick={() => go("settings")}>Сыграть ещё</button>
          )}
        </>
      )}
    </>
  );
}
let reactionId = 0;
function App() {
  const [page, G] = state("home"),
    [r, R] = state(null),
    [message, N] = state(""),
    [online, O] = state(socket.connected),
    [icons, H] = state([]);
  const timer = useRef(null);
  notify = (m) => {
    N(m);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => N(""), 4800);
  };
  function go(p) {
    if (p === "settings" && session) {
      session = null;
      socket.disconnect().connect();
      history.replaceState(null, "", "/");
    }
    G(p);
    R(null);
    N("");
  }
  effect(() => {
    function connect() {
      O(true);
      if (session) send({ type: "enter", ...session });
      else if (
        params.get("room") &&
        !store.getItem("room" + params.get("room"))
      )
        lookup(params.get("room"), go);
    }
    O(socket.connected);
    socket.on("connect", connect);
    socket.on("disconnect", () => O(false));
    socket.on("gone", () => {
      if (session) {
        store.removeItem("room" + session.code);
        if (store.lastParty === session.code) store.removeItem("lastParty");
      }
      session = null;
      go("home");
      notify("Комната закрыта или вы исключены");
    });
    socket.on("reaction", (x) => {
      const id = ++reactionId;
      const left = 8 + Math.random() * 78;
      H((a) => [...a.slice(-79), { id, x, left }]);
      setTimeout(() => H((a) => a.filter((v) => v.id !== id)), 1300);
    });
    socket.on("state", (s) => {
      display = s.display;
      offset = s.now - Date.now();
      R(s);
    });
    const code = params.get("room"),
      key = external ? location.hash.slice(8) : store.getItem("room" + code);
    if (code && key) {
      session = { code, key };
      if (socket.connected) connect();
    } else if (code && socket.connected) lookup(code, go);
  }, []);
  effect(() => {
    if (r) beep(r.phase === "done" ? 980 : r.phase === "reveal" ? 810 : 420);
  }, [r?.phase, r?.players.length]);
  return (
    <div
      className={
        "shell " + (display ? "tv " : "") + (r?.winter ? "winter" : "")
      }
    >
      {!online && <aside role="status">Подключаемся…</aside>}
      {message && <aside role="alert">{message}</aside>}
      {icons.map((v) => (
        <div key={v.id} className="reaction" style={{ left: v.left + "%" }}>
          {v.x}
        </div>
      ))}
      <SoundPanel />
      {r && (
        <header className="roomcode">
          Код {r.code} ·{" "}
          {r.ghost
            ? "Призрак · зритель"
            : r.display
              ? "Общий экран"
              : r.host
                ? "Ведущий"
                : r.players.find((p) => p.id === r.me)?.name}
        </header>
      )}
      {(r || page !== "home") && (
        <a href="/" className="back">
          ‹ На главную
        </a>
      )}
      {r ? (
        <>
          {" "}
          {r.claim && r.me && (
            <button onClick={() => send({ type: "claim" })}>
              Стать ведущим
            </button>
          )}
          {r.phase === "lobby" ? (
            <Lobby r={r} />
          ) : r.phase === "done" ? (
            <Final r={r} go={go} />
          ) : (
            <Round key={r.t.id} r={r} />
          )}
        </>
      ) : display ? (
        <p>Подключение экрана…</p>
      ) : page === "home" ? (
        <Home go={go} />
      ) : page === "help" ? (
        <Help />
      ) : page === "settings" ? (
        <Settings />
      ) : (
        <>
          <header className="roomcode">Код {page}</header>
          <Profile code={page} />
        </>
      )}
    </div>
  );
}
createRoot(document.querySelector("#root")).render(<App />);
function SoundPanel() {
  const [music, M] = state(store.music !== "off"),
    [fx, F] = state(store.fx !== "off");
  effect(() => {
    function unlock() {
      if (music && sound.paused) {
        if (!sound.src) sound.src = "/party.mp3";
        sound.play().catch(() => {});
      }
      if (fx && !ctx) {
        ctx = new AudioContext();
        beep(640);
      }
      if (fx && ctx?.state === "suspended") ctx.resume();
    }
    if (!music) sound.pause();
    if (!fx && ctx) {
      ctx.close();
      ctx = null;
    }
    if (navigator.userActivation?.hasBeenActive) unlock();
    document.addEventListener("click", unlock, true);
    document.addEventListener("keydown", unlock, true);
    return () => {
      document.removeEventListener("click", unlock, true);
      document.removeEventListener("keydown", unlock, true);
    };
  }, [music, fx]);
  return (
    <div className="audio">
      <button
        aria-pressed={music}
        onClick={() => {
          store.music = music ? "off" : "on";
          M(!music);
        }}
      >
        ♫ Музыка
      </button>
      <button
        aria-pressed={fx}
        onClick={() => {
          store.fx = fx ? "off" : "on";
          F(!fx);
        }}
      >
        ◖ Звуки
      </button>
    </div>
  );
}
function Podium({ r }) {
  const scored = r.history.some((t) => t.m !== 1);
  const ranked = r.players.map((p) => ({
    ...p,
    points: scored
      ? p.score
      : r.history.reduce(
          (sum, t) =>
            sum +
            Object.values(t.votes).filter((v) => v.choice === p.id).length,
          0,
        ),
  }));
  const points = [...new Set(ranked.map((p) => p.points))].sort(
    (a, b) => b - a,
  );
  const winners = ranked.filter((p) => p.points === points[0]);
  return (
    <section className="ceremony">
      <div className="confetti" aria-hidden="true">
        {Array.from({ length: 60 }, (_, i) => (
          <i
            key={i}
            style={{
              left: ((i * 37) % 100) + "%",
              animationDelay: -(i % 17) * 0.28 + "s",
              background: ["#caff03", "#fff", "#56d8ff", "#ff69df", "#ffd059"][
                i % 5
              ],
            }}
          />
        ))}
      </div>
      <small>{r.title} · Финал</small>
      <h1>
        {!scored
          ? "Выбор компании"
          : winners.length > 1
            ? "Победители"
            : "Победитель"}
      </h1>
      <div className="podium">
        {[1, 0, 2].map((n) => (
          <div key={n} className={"rank rank" + n}>
            {points[n] !== undefined && (
              <>
                {n === 0 && (
                  <svg viewBox="0 0 100 60" width="62" aria-hidden="true">
                    <path
                      fill="#ffe169"
                      stroke="#fff9bf"
                      strokeWidth="3"
                      d="M12 43 4 9 31 26 50 3 69 26 96 9 88 43ZM13 51H87V57H13Z"
                    />
                  </svg>
                )}
                <div className="champions">
                  {ranked
                    .filter((p) => p.points === points[n])
                    .map((p) => (
                      <div key={p.id}>
                        <Doll p={p} />
                        <b>{p.name}</b>
                      </div>
                    ))}
                </div>
                <div className="plinth">
                  <strong>{n + 1}</strong>
                  {points[n]} {scored ? "очк." : "гол."}
                </div>
              </>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}

function Matching({ r }) {
  const { t, players, me } = r,
    live = r.phase === "vote";
  const [draft, set] = state(() =>
    t.options.map((_, i) => (i === t.ownIndex ? me : "")),
  );
  const names = (id) => players.find((p) => p.id === id)?.name;
  const ids = t.chosen || draft;
  function pick(i, id) {
    const next = [...draft],
      old = next.indexOf(id);
    if (id && old !== -1) next[old] = draft[i];
    next[i] = id;
    set(next);
  }
  return (
    <section className="matching">
      {live && (
        <p>
          Готовы {t.count} из {players.length}{" "}
          {me && !t.chosen && " · Ваш ответ уже отмечен"}
        </p>
      )}
      <div className="matchgrid">
        {t.options.map((text, i) => (
          <div className="pair" key={i}>
            <span>
              {i + 1}. {text}
            </span>
            {!live ? (
              <b>{names(t.owners[i])}</b>
            ) : (
              me &&
              (t.chosen || i === t.ownIndex ? (
                <b>
                  {names(ids[i])}
                  {i === t.ownIndex ? " · вы" : ""}
                </b>
              ) : (
                <select
                  aria-label={"Автор ответа " + (i + 1)}
                  value={draft[i]}
                  onChange={(e) => pick(i, e.target.value)}
                >
                  <option value="">Кто это написал?</option>
                  {players
                    .filter((p) => p.id !== me)
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                        {draft.includes(p.id) && draft[i] !== p.id
                          ? " · поменять"
                          : ""}
                      </option>
                    ))}
                </select>
              ))
            )}
          </div>
        ))}
      </div>
      {live && me && !t.chosen && (
        <button
          className="hot"
          disabled={draft.includes("")}
          onClick={() => send({ type: "vote", choice: draft, id: t.id })}
        >
          Отправить пары
        </button>
      )}
      {!live &&
        players.map((p) => {
          const v = t.votes[p.id];
          return v ? (
            <details key={p.id}>
              <summary>
                {p.name} · {v.hits} из {players.length - 1} · +{v.delta}
              </summary>
              {v.choice.map((id, i) =>
                id === p.id ? null : (
                  <p key={i}>
                    {i + 1}. {t.options[i]} → {names(id)}
                  </p>
                ),
              )}
            </details>
          ) : null;
        })}
    </section>
  );
}
