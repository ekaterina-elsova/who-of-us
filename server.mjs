import { catalog, voiceFile } from "./src/announcer.mjs";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { networkInterfaces } from "node:os";
import { randomInt, randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { Server } from "socket.io";
import { create, join, act, reveal, view, advanceShow } from "./src/game.mjs";
const port = Number(process.env.PORT || 3000);
const lan = Object.entries(networkInterfaces())
  .sort(
    ([a], [b]) =>
      Number(/wi-?fi|wlan|беспровод/i.test(b)) -
      Number(/wi-?fi|wlan|беспровод/i.test(a)),
  )
  .map(([, addresses]) => addresses)
  .flat()
  .filter((x) => !x.internal && x.family === "IPv4")
  .sort(
    (a, b) =>
      Number(b.address.startsWith("192.168.")) -
      Number(a.address.startsWith("192.168.")),
  )
  .map((x) => "http://" + x.address + ":" + port);
const http = createServer(async (req, res) => {
  const path = req.url.split("?")[0];
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; connect-src 'self' ws: wss:; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'",
  );
  if (path === "/lan") {
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify(lan));
    return;
  }
  if (path === "/voices") {
    res.setHeader("Content-Type", "application/json");
    res.setHeader("Cache-Control", "no-store");
    res.end(JSON.stringify(catalog()));
    return;
  }
  const clip = voiceFile(path);
  const file = path === "/" ? "/index.html" : path;
  if (
    clip ||
    /^\/(index\.html|party\.mp3|track[0-6]\.mp3|look[0-9]\.webp|build\/[\w.-]+\.(js|css|woff2))$/.test(
      file,
    )
  )
    try {
      const body = await readFile(clip || "public" + file);
      res.setHeader(
        "Content-Type",
        {
          js: "text/javascript",
          html: "text/html; charset=utf-8",
          css: "text/css",
          woff2: "font/woff2",
          m4a: "audio/mp4",
          mp3: "audio/mpeg",
          webp: "image/webp",
        }[file.split(".").pop()],
      );
      if (clip || file.endsWith(".mp3")) {
        res.setHeader("Accept-Ranges", "bytes");
        const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || "");
        if (range) {
          const start = Number(range[1]),
            end = Math.min(
              Number(range[2] || body.length - 1),
              body.length - 1,
            );
          if (start > end)
            return res
              .writeHead(416, { "Content-Range": "bytes */" + body.length })
              .end();
          res.writeHead(206, {
            "Content-Range": "bytes " + start + "-" + end + "/" + body.length,
            "Content-Length": end - start + 1,
          });
          return res.end(body.subarray(start, end + 1));
        }
      }
      res.end(body);
      return;
    } catch {}
  res.writeHead(404).end();
});
const db = new DatabaseSync(process.env.DB || "party.sqlite");
db.exec(
  "PRAGMA secure_delete=ON; CREATE TABLE IF NOT EXISTS rooms(code TEXT PRIMARY KEY,data TEXT)",
);
const rooms = new Map(
  db
    .prepare("SELECT * FROM rooms")
    .all()
    .map((row) => [row.code, JSON.parse(row.data)]),
);
const save = db.prepare("INSERT OR REPLACE INTO rooms VALUES(?,?)");
const io = new Server(http, {
  maxHttpBufferSize: 500000,
  allowRequest: (req, done) => {
    try {
      done(
        null,
        !req.headers.origin ||
          new URL(req.headers.origin).host === req.headers.host,
      );
    } catch {
      done(null, false);
    }
  },
});
const clients = (r) =>
  [...io.sockets.sockets.values()].filter((s) => s.data.code === r.code);
function publish(r, write = true) {
  if (write) {
    r.updated = Date.now();
    save.run(r.code, JSON.stringify(r));
  }
  for (const s of clients(r))
    try {
      s.emit("state", {
        ...view(r, s.data.key),
        now: Date.now(),
        claim: !!r.claim,
      });
    } catch {
      s.data = {};
      s.emit("gone");
    }
}
const limits = new Map();
function limit(id, n, ms) {
  let l = limits.get(id);
  if (!l || l.end < Date.now()) {
    l = { end: Date.now() + ms, count: 0 };
    limits.set(id, l);
  }
  if (++l.count > n) throw Error("Слишком часто. Попробуйте чуть позже");
}
io.on("connection", (s) => {
  s.on("action", (a, cb) => {
    if (typeof cb !== "function") return;
    try {
      if (a.type !== "react") limit(s.id, 40, 1000);
      let { code, key } = s.data,
        r = rooms.get(code);
      if (a.type === "check") {
        limit("join" + s.handshake.address, 80, 60000);
        const target = rooms.get(a.code);
        return cb(
          target
            ? { watch: target.phase !== "lobby" }
            : { error: "Комната не найдена" },
        );
      }
      if (a.type === "create") {
        limit("create" + s.handshake.address, 15, 60000);
        do {
          code = String(randomInt(100000, 1000000));
        } while (rooms.has(code));
        r = create(a.config, code);
        rooms.set(code, r);
        key = r.screen;
      } else if (a.type === "enter") {
        limit("join" + s.handshake.address, 80, 60000);
        code = a.code;
        r = rooms.get(code);
        if (!r) throw Error("Комната не найдена");
        key = a.key || (r.phase !== "lobby" ? "ghost" : randomUUID());
        if (!a.key && key !== "ghost") join(r, key, a.profile);
        else view(r, key);
      } else {
        if (!r) throw Error("Войдите в комнату");
        if (a.type === "profile" && key === r.host) join(r, key, a.profile);
        else if (
          a.type === "claim" &&
          r.claim &&
          r.players.some((p) => p.key === key) &&
          !clients(r).some((c) => c.data.key === r.host)
        ) {
          r.host = key;
          delete r.claim;
          delete r.absent;
        } else if (
          a.type === "react" &&
          r.players.some((p) => p.key === key) &&
          ["🔥", "😂", "❤️", "👏"].includes(a.icon)
        ) {
          for (const c of clients(r)) c.emit("reaction", a.icon);
          return cb({});
        } else {
          if (a.type === "start") r.showEnabled = true;
          act(r, key, a);
        }
      }
      s.data = { code, key };
      cb({ code, key, ghost: key === "ghost" });
      if (a.type === "enter" && a.key)
        s.emit("state", { ...view(r, key), now: Date.now(), claim: !!r.claim });
      else publish(r);
    } catch (e) {
      cb({ error: e.message });
    }
  });
});
function tick() {
  const now = Date.now();
  for (const [id, l] of limits) if (l.end < now) limits.delete(id);
  for (const r of rooms.values()) {
    if (now > (r.end || r.updated) + (r.end ? 1 : 7) * 86400000) {
      db.prepare("DELETE FROM rooms WHERE code=?").run(r.code);
      rooms.delete(r.code);
      for (const s of clients(r)) {
        s.data = {};
        s.emit("gone");
      }
      continue;
    }
    if (advanceShow(r, now)) publish(r);
    if (r.phase === "vote" && now >= r.round.until) {
      reveal(r);
      publish(r);
    }
    if (r.phase === "done" || !r.host) continue;
    const online = clients(r).some((s) => s.data.key === r.host);
    const old = r.claim;
    if (online) {
      delete r.absent;
      delete r.claim;
    } else {
      r.absent ??= now;
      if (now - r.absent >= 60000) r.claim = true;
    }
    if (old !== r.claim) publish(r, false);
  }
}
tick();
setInterval(tick, 200);
http.listen(port, process.env.HOST || "0.0.0.0", () =>
  console.log("http://localhost:" + port, ...lan),
);
