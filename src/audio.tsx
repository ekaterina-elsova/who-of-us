import React, { useEffect, useState } from "react";

let ctx,
  bed,
  channels = [],
  current = 0,
  tracks = [],
  last = -1,
  crossing = false;
let config = { music: false, fx: true, voice: false },
  speech = null,
  active = null;
const cache = new Map();
const ramp = (node, to, seconds) => {
  const g = node.gain,
    now = ctx.currentTime;
  g.cancelScheduledValues(now);
  g.setValueAtTime(g.value, now);
  g.linearRampToValueAtTime(to, now + seconds);
};
function volume(seconds = 0.35) {
  if (!bed) return;
  const final =
    active?.kind === "finale" &&
    Date.now() + active.offset < active.at + active.winner;
  ramp(
    bed,
    config.music ? (speech ? 0.003 : final ? 0.025 : 0.18) : 0,
    seconds,
  );
}
function pick() {
  if (!tracks.length) tracks = [0, 1, 2, 3, 4, 5, 6];
  const choices = tracks.filter((x) => x !== last);
  last = choices[Math.floor(Math.random() * choices.length)];
  tracks.splice(tracks.indexOf(last), 1);
  return "/track" + last + ".mp3";
}
function change(seconds = 1.8) {
  if (!config.music || crossing || !channels.length) return;
  const old = channels[current],
    next = channels[1 - current];
  crossing = true;
  next.audio.src = pick();
  next.gain.gain.value = 0;
  next.audio
    .play()
    .then(() => {
      if (!config.music) {
        next.audio.pause();
        crossing = false;
        return;
      }
      current = 1 - current;
      ramp(next.gain, 1, seconds);
      ramp(old.gain, 0, seconds);
      setTimeout(
        () => {
          old.audio.pause();
          crossing = false;
        },
        seconds * 1000 + 60,
      );
    })
    .catch(() => {
      crossing = false;
    });
}
function music() {
  if (!ctx) return;
  const a = channels[current].audio;
  if (!config.music) {
    channels.forEach((x) => x.audio.pause());
    return;
  }
  if (!a.src) a.src = pick();
  if (a.paused) a.play().catch(() => {});
}
function unlock() {
  if (!ctx) {
    ctx = new AudioContext();
    bed = ctx.createGain();
    bed.gain.value = 0;
    bed.connect(ctx.destination);
    for (let i = 0; i < 2; i++) {
      const audio = new Audio(),
        gain = ctx.createGain();
      ctx.createMediaElementSource(audio).connect(gain).connect(bed);
      audio.ontimeupdate = () => {
        if (current === i && audio.duration - audio.currentTime < 2)
          change(1.7);
      };
      audio.onended = () => {
        if (current === i) change(0.15);
      };
      channels.push({ audio, gain });
    }
    volume();
  }
  if (ctx.state === "suspended") ctx.resume().catch(() => {});
  music();
}
export function beep(f, level = 0.06) {
  if (!config.fx || ctx?.state !== "running") return;
  const o = ctx.createOscillator(),
    g = ctx.createGain();
  o.connect(g).connect(ctx.destination);
  o.frequency.value = f;
  g.gain.value = speech ? level * 0.15 : level;
  g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.19);
  o.start();
  o.stop(ctx.currentTime + 0.2);
}
function drum() {
  if (!config.fx || ctx?.state !== "running") return;
  const b = ctx.createBuffer(
    1,
    Math.floor(ctx.sampleRate * 0.11),
    ctx.sampleRate,
  );
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++)
    d[i] = (Math.random() * 2 - 1) * Math.exp((-6 * i) / d.length);
  const s = ctx.createBufferSource(),
    g = ctx.createGain();
  s.buffer = b;
  g.gain.value = speech ? 0.009 : 0.12;
  s.connect(g).connect(ctx.destination);
  s.start();
}
function load(url) {
  if (!cache.has(url))
    cache.set(
      url,
      fetch(url)
        .then((r) => r.arrayBuffer())
        .then((b) => ctx.decodeAudioData(b))
        .then((buffer) => {
          let sum = 0,
            count = 0,
            peak = 0;
          for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
            const data = buffer.getChannelData(ch);
            for (const x of data) {
              peak = Math.max(peak, Math.abs(x));
              if (Math.abs(x) > 0.008) {
                sum += x * x;
                count++;
              }
            }
          }
          return {
            buffer,
            gain: Math.min(
              9,
              1.8 / (peak || 1),
              0.22 / Math.sqrt(sum / (count || 1)),
            ),
          };
        })
        .catch(() => {
          cache.delete(url);
          return null;
        }),
    );
  return cache.get(url);
}
async function preload() {
  if (!ctx || !config.voice) return;
  try {
    const list = await (await fetch("/voices")).json();
    for (let i = 0; i < list.length && config.voice; i += 3)
      await Promise.all(list.slice(i, i + 3).map(load));
  } catch {}
}
function silence() {
  if (speech) {
    const old = speech;
    speech = null;
    ramp(old.g, 0, 0.1);
    old.s.stop(ctx.currentTime + 0.11);
  }
  volume(0.8);
}
function schedule(cue, offset, tv) {
  active = cue ? { ...cue, offset } : null;
  const timers = [];
  let cancelled = false;
  const elapsed = () => Date.now() + offset - cue.at;
  function at(ms, fn) {
    const delay = ms - elapsed();
    if (delay >= -180) timers.push(setTimeout(fn, Math.max(0, delay)));
  }
  volume();
  if (cue) {
    for (const clip of cue.clips) {
      if (!config.voice || !ctx || elapsed() > clip.delay + clip.ms) continue;
      const buffer = load(clip.url);
      at(Math.max(elapsed(), clip.delay - 350), async () => {
        const data = await buffer;
        if (cancelled || !data || !config.voice || ctx.state !== "running")
          return;
        const delay = (clip.delay - elapsed()) / 1000;
        if (-delay >= data.buffer.duration) return;
        silence();
        const s = ctx.createBufferSource(),
          g = ctx.createGain();
        s.buffer = data.buffer;
        g.gain.value = data.gain;
        const compressor = ctx.createDynamicsCompressor();
        compressor.threshold.value = -6;
        compressor.knee.value = 6;
        compressor.ratio.value = 12;
        compressor.attack.value = 0.002;
        compressor.release.value = 0.12;
        s.connect(g).connect(compressor).connect(ctx.destination);
        speech = { s, g };
        volume(0.3);
        s.onended = () => {
          if (speech?.s === s) {
            speech = null;
            volume(0.8);
          }
        };
        s.start(ctx.currentTime + Math.max(0, delay), Math.max(0, -delay));
      });
    }
    if (tv) {
      if (cue.kind === "intro") at(cue.card, () => beep(680));
      if (cue.kind === "summary") {
        for (let i = 0; i < 7; i++)
          at(700 + i * 200, () => beep(440 + i * 48, 0.019));
        at(3150, () => beep(990, 0.04));
      }
      if (cue.kind === "finale") {
        for (let t = cue.podium - 1400; t < cue.podium; t += 90) at(t, drum);
        for (const t of [cue.podium, cue.podium + 1650, cue.winner])
          at(t, () => beep(820));
      }
    }
    if (cue.kind === "finale")
      at(cue.winner, () => {
        change(0.55);
        volume(0.45);
      });
  }
  return () => {
    cancelled = true;
    timers.forEach(clearTimeout);
    active = null;
    silence();
  };
}
export function SoundPanel({ r, offset }) {
  const tv = !!r?.display,
    role = tv ? "board" : "player";
  const [, redraw] = useState(0);
  const [locked, setLocked] = useState(true);
  const key = (k) => role + "." + k;
  const on = (k) =>
    localStorage.getItem(key(k))
      ? localStorage.getItem(key(k)) === "on"
      : k === "fx" || tv;
  const m = on("music"),
    v = on("voice"),
    f = on("fx");
  useEffect(() => {
    config = { music: m, voice: v, fx: f };
    function start(e?) {
      unlock();
      setLocked(false);
      if (e?.target?.closest?.("button") && !tv) beep(470, 0.024);
    }
    if (navigator.userActivation?.hasBeenActive) start();
    music();
    volume();
    document.addEventListener("click", start, true);
    document.addEventListener("keydown", start, true);
    return () => {
      document.removeEventListener("click", start, true);
      document.removeEventListener("keydown", start, true);
    };
  }, [m, v, f, tv]);
  useEffect(() => {
    if (!locked && v && r?.phase === "lobby") preload();
  }, [locked, v, r?.phase, r?.code]);
  useEffect(() => schedule(r?.cue, offset, tv), [r?.cue?.id, v, locked, tv]);
  return (
    <div className="audio">
      {tv && locked && (m || v) && (
        <button className="hot" onClick={() => unlock()}>
          Включить звук табло
        </button>
      )}
      {[
        ["music", "♫ Музыка"],
        ["fx", "◖ Звуки"],
        ["voice", "🎙 Озвучка"],
      ].map(([k, label]) => (
        <button
          key={k}
          aria-pressed={on(k)}
          onClick={() => {
            localStorage.setItem(key(k), on(k) ? "off" : "on");
            redraw((n) => n + 1);
          }}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
