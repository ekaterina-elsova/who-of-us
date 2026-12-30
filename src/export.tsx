import React from "react";
import { renderToStaticMarkup } from "react-dom/server.browser";
import { Doll } from "./dolls";
export async function album(r, stats, awards, pdf) {
  const cv = document.createElement("canvas"),
    g = cv.getContext("2d");
  cv.width = 1000;
  cv.height = pdf ? 1414 : 1200;
  const doc = pdf ? new (await import("jspdf")).jsPDF() : null;
  let y = 0;
  function begin() {
    g.fillStyle = "#06102a";
    g.fillRect(0, 0, 1000, cv.height);
    g.fillStyle = "#dfff00";
    g.font = "italic 900 60px Arial";
    g.fillText("КТО ИЗ НАС?", 60, 95);
    y = 170;
  }
  function capture() {
    doc.addImage(cv.toDataURL("image/jpeg", 0.92), "JPEG", 0, 0, 210, 297);
  }
  function line(s, color = "#fff") {
    if (y > 1340 && doc) {
      capture();
      doc.addPage();
      begin();
    }
    g.font = "bold 30px Arial";
    g.fillStyle = color;
    let buf = "";
    for (const c of s) {
      if (g.measureText(buf + c).width > 870 || c === "\n") {
        g.fillText(buf, 60, y);
        y += 43;
        buf = "";
        if (y > 1340 && doc) {
          capture();
          doc.addPage();
          begin();
          g.font = "bold 30px Arial";
          g.fillStyle = color;
        }
      }
      if (c !== "\n") buf += c;
    }
    g.fillText(buf, 60, y);
    y += 50;
  }
  begin();
  line(r.title + " · " + new Date(r.end).toLocaleDateString("ru"));
  const people = pdf ? stats : stats.filter((p) => p.id === r.me);
  for (const [i, p] of people.entries()) {
    const im = new Image();
    const blob = await (await fetch("/look" + p.look + ".webp")).blob();
    const asset = await new Promise((resolve) => {
      const f = new FileReader();
      f.onload = () => resolve(f.result);
      f.readAsDataURL(blob);
    });
    im.src =
      "data:image/svg+xml;charset=utf-8," +
      encodeURIComponent(renderToStaticMarkup(<Doll p={p} asset={asset} />));
    await im.decode();
    const w = pdf ? 165 : 425;
    g.drawImage(
      im,
      pdf ? 60 + (i % 4) * 225 : 280,
      y + Math.floor(i / 4) * 225,
      w,
      w * 1.28,
    );
  }
  y += pdf ? Math.ceil(people.length / 4) * 225 + 40 : 600;
  for (const p of people)
    line(
      p.name +
        " · " +
        p.score +
        " очк. · Угадано " +
        p.counts[0] +
        " из " +
        p.num,
    );
  for (const a of awards)
    if (pdf || a.includes(people[0].name)) line(a, "#dfff00");
  if (!pdf) {
    const a = document.createElement("a");
    a.href = cv.toDataURL();
    a.download = "Игрок.png";
    a.click();
    return;
  }
  const name = (id) => stats.find((p) => p.id === id)?.name || id;
  for (const [i, t] of r.history.entries()) {
    y += 20;
    line(i + 1 + ". " + t.q, "#dfff00");
    if (t.match) {
      t.options.forEach((text, j) => line(name(t.owners[j]) + " — " + text));
      for (const [id, v] of Object.entries(t.votes))
        line(name(id) + " · верных пар " + v.hits);
      continue;
    }
    if (t.author) line(name(t.author) + " — " + (t.story || t.correct));
    if (t.m === 3) line(t.options.join(" / "));
    for (const [id, v] of Object.entries(t.votes))
      line(
        name(id) +
          " → " +
          name(v.choice) +
          (id === t.author ? " (маскировка)" : ""),
      );
    if (t.bonus) line("Никто не угадал! +100 автору");
  }
  capture();
  doc.save("Кто из нас.pdf");
}
