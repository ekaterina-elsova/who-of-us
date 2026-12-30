import { spawn } from "node:child_process";
const srv = spawn(process.execPath, ["server.mjs"], {
  windowsHide: true,
  env: { ...process.env, PORT: "3226", DB: ":memory:", HOST: "127.0.0.1" },
});
process.on("exit", () => srv.kill());
srv.stderr.pipe(process.stderr);
await new Promise((resolve, reject) => {
  srv.stdout.once("data", resolve);
  srv.once("exit", () => reject(Error("Сервер остановлен")));
});
import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--no-proxy-server"],
});
const url = process.env.URL || "http://127.0.0.1:3226";
const errors = [];
async function open(path = "", width = 375) {
  const p = await browser.newPage({ viewport: { width, height: 812 } });
  p.on("pageerror", (e) => {
    errors.push(e.message);
    console.log(e.message);
  });
  p.setDefaultTimeout(15000);
  await p.goto(url + path);
  return p;
}
const click = (p, t) => p.getByText(t, { exact: true }).first().click();
let host = await open();
try {
  await host.getByText("Войти").waitFor();
  for (const width of [320, 375, 414, 768, 1280]) {
    await host.setViewportSize({ width, height: 812 });
    assert(await host.evaluate(() => document.body.scrollWidth <= innerWidth));
    if (width === 375) await host.screenshot({ path: "home.png" });
  }
  await host.getByText("Как играть").click();
  await host.locator(".back").click();
  await host.locator(".hot").click();
  await click(host, "Редактор вопросов · Excel");
  const file = host.waitForEvent("download");
  await click(host, "Шаблон Excel");
  const template = await (await file).path();
  await host.locator("[type=file]").setInputFiles({
    name: "test.xlsx",
    mimeType: "application/octet-stream",
    buffer: await (await import("node:fs/promises")).readFile(template),
  });
  await host.getByText("Добавить новые").waitFor();
  await click(host, "К настройкам");
  const selects = host.locator("select");
  await selects.nth(0).selectOption("4");
  await selects.nth(1).selectOption("1");
  await click(host, "Случайное фото из галереи");
  await host.getByText(/Вопросов для выбранных режимов — 31/).waitFor();
  await click(host, "18+");
  await host.getByText(/Вопросов для выбранных режимов — 59/).waitFor();
  await host.locator(".hot").click();
  const code = await host.locator(".code").innerText();
  const tv = host;
  host = await open("/?room=" + code);
  const guest = await open(),
    other = await open("/?room=" + code);
  await guest.locator("input").fill(code);
  await click(guest, "Войти");
  const all = [host, guest, other];
  for (const [j, p] of all.entries()) {
    await p.locator(".looks").waitFor();
    if (!j) {
      await p.locator("[type=file]").first().setInputFiles("home.png");
      await click(p, "Готово");
      await p.screenshot({ path: "crop.png" });
    }
    await p.locator(".looks button").nth(j).click();
    await p
      .locator('input[maxlength="18"]')
      .fill(["Ведущий", "Лена", "Дима"][j]);
    if (j === 1) await p.screenshot({ path: "profile.png" });
    await click(p, "К анкете");
    const picker = p.locator(".gallery input");
    if ((await picker.getAttribute("multiple")) !== null)
      throw Error("Доступен выбор нескольких фото");
    await picker.setInputFiles("home.png");
    for (let i = 0; i < 4; i++) {
      await p.locator('progress[value="' + (i + 1) + '"]').waitFor();
      if (i === 3)
        await p
          .locator("button[aria-pressed]:not(.audio button)")
          .first()
          .click();
      else
        for (const [k, el] of (await p.locator("textarea").all()).entries())
          await el.fill("Ответ " + j + " " + k);
      await p.locator(".hot").click();
    }
    await p.locator(".board").waitFor();
  }
  await guest.reload();
  await guest.locator(".board").waitFor();
  await click(host, "Начать игру");
  for (let i = 1; i <= 14; i++) {
    await tv.getByText("Раунд " + i + " / 14", { exact: true }).waitFor();
    if (i === 1) {
      const ghost = await open("/?room=" + code);
      await ghost.getByText(/Призрак/).waitFor();
      assert.equal(await ghost.locator("button.choice:enabled").count(), 0);
      await guest.getByText("🔥", { exact: true }).evaluate((el) => {
        for (let k = 0; k < 45; k++) el.click();
      });
      await tv.locator(".reaction").nth(39).waitFor();
      await guest.locator(".back").click();
      await guest.getByText(/Вернуться в комнату/).click();
      await guest.locator(".choice,.pair").first().waitFor();
      await tv.screenshot({ path: "tv.png" });
      assert.equal(await tv.locator("button.choice:enabled").count(), 0);
    }
    for (const p of all) {
      await p.getByText("Раунд " + i + " / 14", { exact: true }).waitFor();
      if (await p.locator(".matching").count()) {
        const selects = p.locator(".matching select");
        for (const [k, el] of (await selects.all()).entries())
          await el.selectOption({ index: k + 1 });
        await click(p, "Отправить пары");
        continue;
      }
      const btn = p.locator("button.choice:enabled").first();
      if (await btn.count()) await btn.click();
    }
    await host
      .getByText(i === 14 ? "К итогам" : "Дальше", { exact: true })
      .click();
  }
  await tv.locator(".podium").waitFor();
  await tv.screenshot({ path: "final.png" });
  for (const title of ["Моя карточка PNG", "Альбом PDF"]) {
    const d = guest.waitForEvent("download");
    await click(guest, title);
    const f = await d;
    console.log(
      f.suggestedFilename(),
      (await (await import("node:fs/promises")).stat(await f.path())).size,
    );
  }
  assert.deepEqual(errors, []);
  console.log("PASS");
} finally {
  console.log((await host.locator("body").innerText()).slice(0, 250));
  srv.kill();
  await browser.close();
}
