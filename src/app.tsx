import { assignTitles } from "./titles.mjs";
import { SoundPanel, beep } from "./audio";
import { truthPrompt, yesNoPrompt } from "./truth.mjs";
import { cleanBank } from "./legacy.mjs";
import { levels, withPacks, roundModes, facts } from "./packs.mjs";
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
          вымысле» ищите ложь. Выберите персонажа и отвечайте перед каждым
          раундом втайне от друзей. Ведущий тоже играет.
        </li>
        <li>
          Когда все готовы, ведущий запускает игру с телефона. Перед фотораундом
          каждый выбирает один снимок.
        </li>
        <li>
          На телефоне выберите автора истории, ответ друга или выдумку. В «Кто
          из нас?» можно голосовать за себя. Каждый лидер голосования получает
          10 очков.
        </li>
        <li>
          В «Чей ответ?» сопоставьте чужие ответы с именами. За все верные пары
          даётся 100 очков, за часть — пропорционально числу совпадений. На этот
          раунд есть 90–160 секунд, удвоение недоступно. В остальных раундах у
          вас 30 секунд. Угадали — получаете 100 очков. Один раз можно рискнуть
          и получить 200 или потерять 100.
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
  n: 4,
  polls: 3,
  winter: false,
};
function fixedBank(bank) {
  return [...bank.filter((t) => t.m !== 3), facts];
}
function Settings() {
  const [c, set] = state(config || initial),
    [bank, B] = state(() => {
      return fixedBank(
        cleanBank(read("bank", null), defaults, store.bankVersion === "120"),
      );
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
    b = fixedBank(b);
    store.setItem("bank", JSON.stringify(b));
    store.bankVersion = "120";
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
      <label>
        <input
          type="checkbox"
          checked={c.gallery}
          onChange={(e) => patch({ gallery: e.target.checked })}
        />
        Случайное фото из галереи
      </label>
      {c.gallery && (
        <p>
          От 3 игроков. Каждый добавит один снимок перед фотораундом. Для игры
          только с фото отключите остальные режимы.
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
          (i ? c.ms.includes(1) : c.ms.some((m) => m !== 1 && m !== 3)) && (
            <label key={k}>
              {i ? "Общих голосований" : "Раундов с вопросами"}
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
              ? roundModes(c).reduce((sum, m) => sum + (m === 2 ? 1 : 4), 0)
              : 0) +
              (c.ms.includes(1) ? c.polls : 0) +
              (c.gallery ? 4 : 0)) +
            " мин без ответов и обсуждений"}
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
            <option disabled={j === 3} value={j} key={m}>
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
      {bank.map((t, j) =>
        t.m === 3 ? (
          <p key={j}>Правда или вымысел · {t.q} (фиксированное задание)</p>
        ) : (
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
        ),
      )}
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
        Войти в лобби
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
    let active = true;
    Q("");
    if (["localhost", "127.0.0.1"].includes(new URL(url).hostname)) return;
    import("qrcode")
      .then((m) => m.default.toDataURL(link, { scale: 10, margin: 4 }))
      .then((data) => {
        if (active) Q(data);
      })
      .catch(() => {
        if (active)
          notify("Не удалось создать QR-код. Используйте ссылку на комнату.");
      });
    return () => {
      active = false;
    };
  }, [link]);
  return (
    <article>
      <small>Код комнаты</small>
      <strong className="code">{r.code}</strong>
      {r.display && qr && (
        <img className="joinQR" src={qr} alt="QR-код входа в комнату" />
      )}
      <details>
        <summary>Пригласить друзей</summary>
        {!r.display && qr && (
          <img width="155" height="155" src={qr} alt="QR-код входа" />
        )}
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
    [pending, S] = state(false),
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
    S(true);
    let n = ++seq.current;
    clearTimeout(window.draft);
    window.draft = setTimeout(
      () =>
        send(
          { type: "answers", id: r.roundId, data: b },
          () => n === seq.current && S(false),
        ),
      350,
    );
  }
  effect(() => {
    function retry() {
      if (pending)
        send({ type: "answers", id: r.roundId, data: a }, () => S(false));
    }
    socket.on("connect", retry);
    return () => socket.off("connect", retry);
  }, [pending, a]);
  effect(() => () => clearTimeout(window.draft), []);
  return (
    <>
      <h1>{t.q}</h1>
      {t.m === 3 && <p>Напишите два настоящих факта и один выдуманный.</p>}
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

      {i > 0 && <button onClick={() => I(i - 1)}>Назад</button>}
      <button
        className="hot"
        disabled={!valid(t, a[i])}
        onClick={() => {
          if (i < a.length - 1) return I(i + 1);
          clearTimeout(window.draft);
          send({ type: "answers", id: r.roundId, data: a, ready: true });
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
              {r.phase === "lobby" || r.phase === "collect"
                ? r.phase === "lobby" || p.ready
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
  if (r.ghost) return <Profile code={r.code} />;

  const me = r.players.find((p) => p.id === r.me);
  if (!display && !me) return <Profile r={r} />;
  const pair = r.pair && r.players.length === 2,
    can = r.players.length >= (r.gallery ? 3 : 2) && !(pair && r.only);
  return (
    <>
      <h1>{r.title}</h1>
      {r.display && (
        <p>
          Подключитесь к той же сети Wi-Fi и наведите камеру на QR-код. Первый
          игрок станет ведущим.
        </p>
      )}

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
    </>
  );
}

const modeName = (m) => (m === 5 ? "Чьё это фото?" : modes[m]);
function Collect({ r }) {
  const me = r.players.find((p) => p.id === r.me);
  return (
    <>
      {me && r.gallery && <Gallery r={r} send={send} notify={notify} />}
      {me && !r.gallery && !me.ready ? (
        <Form r={r} />
      ) : (
        <>
          <h1>
            {me?.ready
              ? "Ждём остальных"
              : r.gallery
                ? "Выберите фото на телефоне"
                : "Ответьте на телефоне"}
          </h1>
          <p>
            Готовы {r.players.filter((p) => p.ready).length} из{" "}
            {r.players.length}
          </p>
          <Board r={r} />
          {me?.ready && !r.gallery && (
            <button
              onClick={() =>
                send({ type: "answers", id: r.roundId, data: r.answers })
              }
            >
              Изменить ответ
            </button>
          )}
        </>
      )}
    </>
  );
}
const intros = [
  ["✎", "Угадайте, чья это история", "#df99ff"],
  ["◎", "Кому подходит описание?", "#ffe062"],
  ["⇄", "Соедините ответы с персонажами", "#5fe2ff"],
  ["◐", "Две правды, один вымысел", "#ff757f"],
  ["✓ ×", "Угадайте ответ каждого игрока", "#ccff34"],
  ["▣", "Узнайте владельца снимка", "#ff89cd"],
];
function ModeBadge({ mode }) {
  const art = [
    <>
      <path d="M47 22Q27 8 4 16v50q23-8 43 6 20-14 43-6V16q-23-8-43 6v50" />
      <path d="M15 29l21 4m-21 9 21 4m23-13 20-4m-20 17 20-4" />
    </>,
    <>
      <ellipse cx="46" cy="65" rx="39" ry="9" />
      <path d="M38 5h16l8 13H30zM30 22 10 60m52-38 20 38" />
      <circle cx="46" cy="39" r="8" />
      <path d="M34 61q12-23 24 0" />
    </>,
    <>
      <rect x="4" y="12" width="31" height="43" rx="5" />
      <rect x="60" y="25" width="31" height="43" rx="5" />
      <path d="M44 16h26l-8-8m-11 55H25l8 8M12 26h15M12 36h9" />
      <circle cx="76" cy="40" r="6" />
      <path d="M67 59q9-19 18 0" />
    </>,
    <>
      <path d="M4 13Q25 23 48 11V33Q46 56 26 61Q5 56 4 33ZM49 31Q68 39 91 24V46Q88 67 70 73Q55 70 47 55" />
      <path d="M14 30h5m14 0h5M17 42q9 12 18 0m24 3h4m13 0h4m-19 16q8-11 16 0" />
    </>,
    <>
      <path d="m3 39 15 15 25-35" strokeWidth="10" />
      <path d="m58 23 32 32m0-32L58 55" stroke="#ff6588" strokeWidth="9" />
    </>,
    <>
      <path d="M5 22h21l8-12h25l8 12h22v47H5Z" />
      <circle cx="47" cy="45" r="16" />
      <path d="M74 32h6" />
    </>,
  ];
  return (
    <svg
      viewBox="0 0 96 82"
      className="badge"
      fill="none"
      stroke="currentColor"
      strokeWidth="4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {art[mode]}
    </svg>
  );
}
function Advance({ r, children }) {
  const [ready, set] = state(!r.cue);
  effect(() => {
    if (!r.cue) return;
    const ms = r.cue.at + r.cue.length - Date.now() - offset;
    const timer = setTimeout(() => set(true), Math.max(0, ms));
    return () => clearTimeout(timer);
  }, [r.cue?.id]);
  return (
    <button
      className={ready ? "hot" : "link"}
      onClick={() => send({ type: "next", id: r.roundId })}
    >
      {ready ? children : "Пропустить и продолжить"}
    </button>
  );
}
function Show({ r }) {
  const c = r.cue;
  const [time, set] = state(() => Date.now() + offset - c.at);
  effect(() => {
    window.scrollTo(0, 0);
    const timer = setInterval(() => set(Date.now() + offset - c.at), 80);
    return () => clearInterval(timer);
  }, []);
  const mode = r.stages[r.stage],
    finale = c.kind === "finale";
  const [, hint, color] = intros[mode] || [
    "★",
    "Пора узнать результат",
    "#ffd876",
  ];
  const places = Math.min(3, new Set(r.players.map((p) => p.score)).size);
  const step = time >= c.winner ? 3 : time >= c.podium + 1650 ? 2 : 1;
  return (
    <div className="show" style={{ "--accent": color }}>
      {finale && time >= c.podium + (3 - places) * 1650 ? (
        <Podium r={r} step={step} />
      ) : (
        <section className="splash" key={time < c.card ? "open" : "mode"}>
          <div className="orbit" aria-hidden="true" />
          {finale ? (
            <>
              <strong>★</strong>
              <h1>Финал</h1>
              <p>Кто знает друзей лучше всех?</p>
            </>
          ) : time < c.card ? (
            <>
              <small>{r.title}</small>
              <h1>Кто из нас?</h1>
              <div className="cast">
                {r.players.map((p, i) => (
                  <div
                    key={p.id}
                    style={{ animationDelay: 0.4 + i * 0.16 + "s" }}
                  >
                    <Doll p={p} />
                    <b>{p.name}</b>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <>
              <small>
                Раунд {String(r.stage + 1).padStart(2, "0")} /{" "}
                {String(r.stages.length).padStart(2, "0")}
              </small>
              <ModeBadge mode={mode} />
              <h1>{modeName(mode)}</h1>
              <p>{hint}</p>
            </>
          )}
        </section>
      )}
      <div className="showTime">
        <div style={{ width: Math.min(100, (time / c.length) * 100) + "%" }} />
      </div>
      {r.host && (
        <button
          className="link"
          onClick={() => send({ type: "skip", id: r.roundId })}
        >
          Пропустить заставку
        </button>
      )}
    </div>
  );
}
function Summary({ r }) {
  const [progress, setProgress] = state(0);
  effect(() => {
    window.scrollTo(0, 0);
  }, []);
  effect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setProgress(1);
      return;
    }
    const start =
      performance.now() - (r.cue ? Date.now() + offset - r.cue.at : 0);
    let frame;
    function tick(now) {
      const t = Math.max(
        0,
        Math.min(
          1,
          (now - start - 500) / Math.min(3400, (r.cue?.length || 3950) * 0.71),
        ),
      );
      setProgress(1 - (1 - t) ** 3);
      if (t < 1) frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);
  const next = r.stages[r.stage + 1];
  const old = [...r.players].sort((a, b) => r.before[b.id] - r.before[a.id]);
  const ranked = [...r.players].sort((a, b) => b.score - a.score);
  return (
    <section
      className="standings"
      style={{ "--accent": intros[r.stages[r.stage]][2] }}
    >
      <small>Раунд завершён</small>
      <h1>Таблица лидеров</h1>
      {ranked.map((p, i) => {
        const start = r.before[p.id],
          diff = p.score - start;
        const place = ranked.findIndex((x) => x.score === p.score) + 1;
        const from = old.findIndex((x) => r.before[x.id] === start) + 1;
        return (
          <div
            key={p.id}
            className={
              "standing " + (place === 1 && progress >= 0.99 ? "first" : "")
            }
            style={{
              transform:
                "translateY(" +
                (old.indexOf(p) - i) * (1 - progress) * 100 +
                "%)",
            }}
          >
            <strong>{progress < 0.5 ? from : place}</strong>
            <Doll p={p} />
            <b>
              {p.name}{" "}
              {progress >= 0.99 && from !== place && (
                <em>
                  {from > place ? "↑" : "↓"}
                  {Math.abs(from - place)}
                </em>
              )}
            </b>
            <div>
              <strong>{Math.round(start + diff * progress)}</strong>
              <small className={diff < 0 ? "loss" : ""}>
                {diff > 0 ? "+" : ""}
                {diff} очк.
              </small>
            </div>
          </div>
        );
      })}
      <p>
        {next == null ? "Все раунды сыграны" : "Дальше — " + modeName(next)}
      </p>
      {r.host ? (
        <Advance r={r}>{next == null ? "К итогам" : "Следующий раунд"}</Advance>
      ) : (
        <small>Ждём ведущего</small>
      )}
    </section>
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
    if (n > 0 && n <= 10) beep(n <= 3 ? 880 : 620, 0.15);
  }, [n]);
  return <b className={n <= 10 ? "clock urgent" : "clock"}>{n} с</b>;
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
          {r.stages ? "Голосование" : "Раунд"} {r.index} / {r.total}
        </small>
        {live && <Clock until={t.until} />}
      </div>
      <article>
        {!t.match && <small>{t.snap ? "Фотораунд" : modes[t.m]} </small>}
        {live && (t.m !== 4 || t.mine || t.chosen) && (
          <h1 className="instruction">
            {t.match
              ? t.chosen
                ? "Ответы приняты"
                : "Соедините ответы с персонажами"
              : t.mine
                ? "Это ваш раунд. Ждите ответов друзей"
                : t.chosen
                  ? "Голос принят"
                  : t.snap
                    ? "Выберите, из чьей галереи этот снимок"
                    : [
                        "Выберите автора истории",
                        "Выберите игрока. Можно голосовать за себя",
                        "Угадайте ответ игрока " + name(t.author),
                        "Выберите вымысел",
                      ][t.m]}
          </h1>
        )}
        {!t.snap && (
          <h2 className="prompt">
            {t.m === 3
              ? truthPrompt(t.q, name(t.author))
              : t.m === 4
                ? yesNoPrompt(t.q, name(t.author))
                : t.q}
          </h2>
        )}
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
          {live && t.m !== 0 && (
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
              if (live && t.m === 0 && o === r.me) return null;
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
                    {win && t.m === 1 && " +10 очк."}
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
            <Advance r={r}>
              {r.index === r.total
                ? r.stages
                  ? "К таблице лидеров"
                  : "К итогам"
                : "Дальше"}
            </Advance>
          )}
        </>
      )}
    </>
  );
}
function Recap({ r }) {
  const { card, index, total } = r;
  const author = r.players.find((p) => p.id === card.author);
  effect(() => {
    window.scrollTo(0, 0);
  }, []);
  return (
    <section className="recap">
      <small>
        {card.snap ? "Фото" : "История"} {index} из {total}
      </small>
      <article>
        {card.snap ? (
          <img
            className="snap"
            src={card.snap}
            alt={"Фото игрока " + author.name}
          />
        ) : (
          <>
            <p>{card.q}</p>
            <h2>«{card.story}»</h2>
          </>
        )}
        <div className="owner">
          <Doll p={author} />
          <h1>{author.name}</h1>
        </div>
      </article>
      <h2>
        {card.hits.length
          ? "Угадали"
          : card.bonus
            ? "Никто не угадал · автору +100"
            : "Нет верных ответов"}
      </h2>
      <div className="guessed">
        {r.players
          .filter((p) => card.hits.includes(p.id))
          .map((p) => (
            <div key={p.id}>
              <Doll p={p} />
              <b>{p.name}</b>
            </div>
          ))}
      </div>
      {r.host && (
        <Advance r={r}>
          {index === total
            ? "К таблице лидеров"
            : card.snap
              ? "Следующее фото"
              : "Следующая история"}
        </Advance>
      )}
    </section>
  );
}
function Final({ r, go }) {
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
  for (const p of stats) {
    p.place = 1 + stats.filter((x) => x.score > p.score).length;
    p.accuracy = p.num ? Math.round((p.counts[0] * 100) / p.num) + "%" : "—";
  }
  assignTitles(stats, r.history);
  const personal = stats.find((p) => p.id === r.me);
  const awards = stats.map((p) => p.title + " — " + p.name);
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
      {personal && (
        <article className="personal">
          <h2>{personal.name}</h2>
          <b>{personal.title}</b>
          <p>
            {personal.place} место · {personal.score} очк.
          </p>
          <p>Угадано {personal.accuracy}</p>
        </article>
      )}
      <details>
        <summary>Все результаты</summary>
        <Board r={r} />
      </details>
      <section className="titles">
        <h2>Титулы вечеринки</h2>
        {stats.map((p) => (
          <div key={p.id}>
            <Doll p={p} />
            <div>
              <b>{p.name}</b>
              <br />
              {p.title}
            </div>
          </div>
        ))}
      </section>
      {!!r.me && (
        <>
          <p>
            Скачать до возврата в лобби или до{" "}
            {new Date(r.end + 86400000).toLocaleString("ru")}
          </p>
          <button className="hot" onClick={() => download(true)}>
            Альбом PDF
          </button>
          <button onClick={() => download(false)}>Моя карточка PNG</button>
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
    if (r?.display && r.phase === "reveal") beep(810, 0.035);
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
      <SoundPanel r={r} offset={offset} />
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
      {r?.phase !== "show" && (r || page !== "home") && (
        <a href="/" className="back">
          ‹ На главную
        </a>
      )}
      {r ? (
        <>
          {" "}
          {r.phase !== "show" &&
            r.phase !== "lobby" &&
            (r.display || r.host) && (
              <button
                className="link"
                onClick={() => {
                  if (
                    confirm(
                      r.phase === "done"
                        ? "Вернуть всех в лобби? Скачайте альбом заранее. Результаты этой партии будут удалены."
                        : "Прервать партию для всех и вернуться в лобби? Ответы и очки сбросятся.",
                    )
                  )
                    send({ type: "lobby", id: r.roundId });
                }}
              >
                Вернуть всех в лобби
              </button>
            )}
          {r.claim && r.me && (
            <button onClick={() => send({ type: "claim" })}>
              Стать ведущим
            </button>
          )}
          {r.stages && r.phase !== "done" && r.phase !== "show" && (
            <h2 className="stageTitle">
              Раунд {r.stage + 1} / {r.stages.length} ·{" "}
              {modeName(r.stages[r.stage])}
            </h2>
          )}
          {r.phase === "sealed" ? (
            <article>
              <h2>Голоса приняты</h2>
              <p>Авторов покажем в конце раунда</p>
            </article>
          ) : r.phase === "recap" ? (
            <Recap key={r.roundId} r={r} />
          ) : r.phase === "show" ? (
            <Show key={r.roundId} r={r} />
          ) : r.phase === "collect" ? (
            <Collect key={r.roundId} r={r} />
          ) : r.phase === "summary" ? (
            <Summary key={r.roundId} r={r} />
          ) : r.phase === "lobby" ? (
            <Lobby r={r} />
          ) : r.phase === "done" ? (
            <Final r={r} go={go} />
          ) : (
            <Round key={r.t.id} r={r} />
          )}
          {r.phase !== "done" && r.phase !== "show" && !!r.me && (
            <div className="row">
              {["🔥", "😂", "❤️", "👏"].map((icon) => (
                <button
                  key={icon}
                  onClick={() => send({ type: "react", icon })}
                >
                  {icon}
                </button>
              ))}
            </div>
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
function Podium({ r, step = 3 }) {
  const ranked = r.players.map((p) => ({
    ...p,
    points: p.score,
  }));
  const points = [...new Set(ranked.map((p) => p.points))].sort(
    (a, b) => b - a,
  );
  const winners = ranked.filter((p) => p.points === points[0]);
  return (
    <section className="ceremony">
      {step === 3 && (
        <div className="confetti" aria-hidden="true">
          {Array.from({ length: 60 }, (_, i) => (
            <i
              key={i}
              style={{
                left: ((i * 37) % 100) + "%",
                animationDelay: -(i % 17) * 0.28 + "s",
                background: [
                  "#caff03",
                  "#fff",
                  "#56d8ff",
                  "#ff69df",
                  "#ffd059",
                ][i % 5],
              }}
            />
          ))}
        </div>
      )}
      <small>{r.title} · Финал</small>
      <h1>
        {step < 3
          ? "Награждение"
          : winners.length > 1
            ? "Победители"
            : "Победитель"}
      </h1>
      <div className="podium">
        {[1, 0, 2].map((n) => (
          <div key={n} className={"rank rank" + n}>
            {points[n] !== undefined &&
              (step === 3 || n >= Math.min(3, points.length) - step) && (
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
                    {points[n]} очк.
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
  const ids = live ? t.chosen || draft : t.owners;
  const editable = live && !!me && !t.chosen;
  const [selected, select] = state(null);
  const grid = useRef(null);
  const [centers, measure] = state([]);
  React.useLayoutEffect(() => {
    const box = grid.current;
    function resize() {
      measure(
        Array.from(
          box.querySelectorAll(".pair"),
          (el: HTMLElement) => el.offsetTop + el.offsetHeight / 2,
        ),
      );
    }
    const observer = new ResizeObserver(resize);
    box.querySelectorAll(".pair").forEach((el) => observer.observe(el));
    resize();
    return () => observer.disconnect();
  }, []);
  const colors = [
    "#56eaff",
    "#ff9fdb",
    "#ffcb54",
    "#82ffa1",
    "#c5acff",
    "#ff9069",
    "#e2ff37",
    "#95baff",
  ];
  const color = (i) => (i >= 0 && ids[i] ? colors[i] : undefined);
  function choose(side, value) {
    if (!editable) return;
    if (selected && selected.side !== side) {
      const index = side === "answer" ? value : selected.value;
      const player = side === "player" ? value : selected.value;
      pick(index, player);
      select(null);
    } else select(selected?.value === value ? null : { side, value });
  }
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
      {editable && (
        <small aria-live="polite">
          {!selected
            ? draft.includes("")
              ? "Нажмите на ответ и на персонажа"
              : "Пары готовы. Чтобы поменять их, выберите новую пару"
            : selected.side === "answer"
              ? "Теперь выберите персонажа справа"
              : "Теперь выберите ответ слева"}
        </small>
      )}
      <div className="matchgrid" ref={grid}>
        <svg className="threads" aria-hidden="true">
          {ids.map((id, i) => {
            const j = players.findIndex((p) => p.id === id);
            if (centers[i] == null || centers[j] == null) return null;
            return (
              <svg
                key={i}
                width="100%"
                y={Math.min(centers[i], centers[j]) - 4}
                height={Math.abs(centers[i] - centers[j]) + 8}
                viewBox={"0 0 100 " + (Math.abs(centers[i] - centers[j]) + 8)}
                preserveAspectRatio="none"
              >
                <path
                  d={
                    "M0 " +
                    (4 + Math.max(0, centers[i] - centers[j])) +
                    " C50 " +
                    (4 + Math.max(0, centers[i] - centers[j])) +
                    " 50 " +
                    (4 + Math.max(0, centers[j] - centers[i])) +
                    " 100 " +
                    (4 + Math.max(0, centers[j] - centers[i]))
                  }
                  stroke={color(i)}
                  strokeWidth="3"
                  vectorEffect="non-scaling-stroke"
                  fill="none"
                />
              </svg>
            );
          })}
        </svg>
        {t.options.map((text, i) => {
          const p = players[i],
            j = ids.indexOf(p.id);
          return (
            <React.Fragment key={i}>
              <button
                className="pair"
                style={{ "--thread": color(i) }}
                disabled={!editable || i === t.ownIndex}
                aria-pressed={editable && selected?.value === i}
                onClick={() => choose("answer", i)}
              >
                <b>{i + 1}</b>
                <span>{text}</span>
              </button>
              <button
                className="partner"
                style={{ "--thread": color(j) }}
                disabled={!editable || p.id === me}
                aria-pressed={editable && selected?.value === p.id}
                onClick={() => choose("player", p.id)}
              >
                {j >= 0 && <b>{j + 1}</b>}
                <Doll p={p} />
                <span>
                  {p.name}
                  {me === p.id ? " · вы" : ""}
                </span>
              </button>
            </React.Fragment>
          );
        })}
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
