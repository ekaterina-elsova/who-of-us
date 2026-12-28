import React, { useEffect, useRef, useState } from "react";
export function Crop({ img, save, cancel }) {
  const ref = useRef(null),
    points = useRef(new Map()),
    [v, set] = useState({ z: 1, x: 0, y: 0 });
  const base = 260 / Math.min(img.width, img.height);
  function move(dx, dy, scale = 1, cx = 0, cy = 0) {
    set((a) => {
      const z = Math.min(6, Math.max(1, a.z * scale)),
        k = z / a.z;
      const clamp = (n, max) => Math.min(max, Math.max(-max, n));
      return {
        z,
        x: clamp((a.x - cx) * k + cx + dx, (img.width * base * z - 260) / 2),
        y: clamp((a.y - cy) * k + cy + dy, (img.height * base * z - 260) / 2),
      };
    });
  }
  useEffect(() => {
    const g = ref.current.getContext("2d"),
      w = img.width * base * v.z,
      h = img.height * base * v.z;
    g.fillStyle = "white";
    g.fillRect(0, 0, 260, 260);
    g.drawImage(img, 130 - w / 2 + v.x, 130 - h / 2 + v.y, w, h);
  }, [v]);
  useEffect(() => {
    const el = ref.current;
    function wheel(e) {
      e.preventDefault();
      move(0, 0, Math.exp(-e.deltaY * 0.002));
    }
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, []);
  function center() {
    const [a, b = a] = points.current.values(),
      box = ref.current.getBoundingClientRect(),
      k = 260 / box.width;
    return [
      ((a[0] + b[0] - 2 * box.left) * k) / 2 - 130,
      ((a[1] + b[1] - 2 * box.top) * k) / 2 - 130,
      Math.hypot(a[0] - b[0], a[1] - b[1]) || 1,
    ];
  }
  return (
    <>
      <h1>Кадрирование</h1>
      <p>
        Двигайте фото пальцем или мышью. Сведите или разведите два пальца для
        масштаба.
      </p>
      <canvas
        className="crop"
        width="260"
        height="260"
        ref={ref}
        style={{ touchAction: "none", cursor: "grab" }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          points.current.set(e.pointerId, [e.clientX, e.clientY]);
        }}
        onLostPointerCapture={(e) => points.current.delete(e.pointerId)}
        onPointerMove={(e) => {
          if (!points.current.has(e.pointerId)) return;
          const [x, y, d] = center();
          points.current.set(e.pointerId, [e.clientX, e.clientY]);
          const [u, w, l] = center();
          move(u - x, w - y, l / d, x, y);
        }}
      />
      <div className="row">
        <button onClick={() => move(0, 0, 0.8)}>−</button>
        <button onClick={() => set({ z: 1, x: 0, y: 0 })}>Сброс</button>
        <button onClick={() => move(0, 0, 1.25)}>+</button>
      </div>
      <button
        className="hot"
        onClick={() => save(ref.current.toDataURL("image/jpeg", 0.83))}
      >
        Готово
      </button>
      <button onClick={cancel}>Отмена</button>
    </>
  );
}
export function Gallery({ r, send, notify }) {
  const [candidate, C] = useState(""),
    [busy, B] = useState(false);
  async function choose(e) {
    const files = Array.from(e.target.files) as File[];
    if (!files.length) return;
    const f = files[Math.floor(Math.random() * files.length)];
    const im = new Image();
    im.src = URL.createObjectURL(f);
    B(true);
    try {
      await im.decode();
      const canvas = document.createElement("canvas"),
        s = Math.min(1, 800 / Math.max(im.width, im.height));
      canvas.width = Math.max(1, Math.round(im.width * s));
      canvas.height = Math.max(1, Math.round(im.height * s));
      canvas.getContext("2d").drawImage(im, 0, 0, canvas.width, canvas.height);
      let result;
      for (let q = 0.83; q > 0.2; q -= 0.12) {
        result = canvas.toDataURL("image/jpeg", q);
        if (result.length < 325000) break;
      }
      C(result);
    } catch {
      notify("Не удалось открыть этот снимок");
    } finally {
      URL.revokeObjectURL(im.src);
      B(false);
      e.target.value = "";
    }
  }
  return (
    <details className="gallery">
      <summary>Чьё это фото? {r.snap ? "✓" : ""}</summary>
      <p>
        Дополнительный раунд для трёх и более игроков. Выберите несколько
        снимков. Один выпадет случайно. Только после подтверждения его увидят
        игроки и зрители во время раунда.
      </p>
      <label className="chrome file">
        {busy ? "Выбираем…" : "Выбрать из галереи"}
        <input
          type="file"
          multiple
          accept="image/*"
          disabled={busy}
          onChange={choose}
        />
      </label>
      {(candidate || r.snap) && (
        <img
          className="snap"
          src={candidate || r.snap}
          alt="Ваше фото для раунда"
        />
      )}
      {candidate ? (
        <>
          <button
            onClick={() => send({ type: "snap", snap: candidate }, () => C(""))}
          >
            Добавить в игру
          </button>
          <button onClick={() => C("")}>Отмена</button>
        </>
      ) : (
        r.snap && (
          <button onClick={() => send({ type: "snap", snap: "" })}>
            Убрать фото
          </button>
        )
      )}
    </details>
  );
}
