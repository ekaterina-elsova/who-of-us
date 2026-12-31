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
    console.log(e.stack);
  });
  p.setDefaultTimeout(15000);
  await p.addInitScript(() => {
    window.voices = [];
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (this.buffer.duration > 1)
        window.voices.push([this.buffer.duration, this.context.state]);
      return start.apply(this, args);
    };
  });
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
  await host.getByText(/Вопросов для выбранных режимов — 55/).waitFor();
  await click(host, "18+");
  await host.getByText(/Вопросов для выбранных режимов — 96/).waitFor();
  await host.locator(".hot").click();
  const code = await host.locator(".code").innerText();
  const tv = host;
  await tv.locator(".joinQR").waitFor();
  await tv.waitForFunction(
    () => document.querySelector(".joinQR")?.naturalWidth > 200,
  );
  const invite = new URL(
    await tv.getByLabel("Ссылка", { exact: true }).inputValue(),
  );
  assert.equal(invite.search, "?room=" + code);
  assert(!["localhost", "127.0.0.1"].includes(invite.hostname));
  host = await open(invite.pathname + invite.search);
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
    assert.equal(await p.locator(".looks button").count(), 10);
    await p
      .locator(".looks button")
      .nth(j + 7)
      .click();
    await p
      .locator('input[maxlength="18"]')
      .fill(["Ведущий", "Лена", "Дима"][j]);
    if (j === 1) await p.screenshot({ path: "profile.png" });
    await click(p, "Войти в лобби");
    await p.locator(".board").waitFor();
  }
  await guest.reload();
  await guest.locator(".board").waitFor();
  await click(guest, "👏");
  await tv.locator(".reaction").filter({ hasText: "👏" }).first().waitFor();
  await click(host, "Начать игру");
  await tv.locator(".cast").waitFor();
  await tv.waitForFunction(() => window.voices.length === 1);
  assert.equal(
    await host.getByText("🎙 Озвучка").getAttribute("aria-pressed"),
    "false",
  );
  assert.equal(
    await tv.getByText("🎙 Озвучка").getAttribute("aria-pressed"),
    "true",
  );
  await tv.waitForTimeout(1700);
  await tv.screenshot({ path: "opener.png" });
  await tv.locator(".splash .badge").waitFor();
  await tv.waitForTimeout(500);
  await tv.screenshot({ path: "transition.png" });
  await host.screenshot({ path: "phone-transition.png" });
  let i = 0;
  for (const [stage, count] of [3, 1, 3, 3, 1, 3].entries()) {
    if (stage === 2) await click(host, "Пропустить заставку");
    for (const [j, p] of all.entries()) {
      await p
        .locator(".stageTitle")
        .filter({ hasText: "Раунд " + (stage + 1) + " / 6" })
        .waitFor();
      if (stage === 4) continue;
      if (stage === 5) {
        const picker = p.locator(".gallery input");
        assert.equal(await picker.getAttribute("multiple"), null);
        await picker.setInputFiles("home.png");
        continue;
      }
      if (stage === 0) await click(p, "Да");
      else
        for (const [k, el] of (await p.locator("textarea").all()).entries())
          await el.fill("Ответ " + j + " " + k);
      await click(p, "Я готов");
    }
    for (let j = 1; j <= count; j++) {
      i++;
      const label = "Голосование " + j + " / " + count;
      await tv.getByText(label, { exact: true }).waitFor();
      if (i === 1) {
        await tv.evaluate(() => {
          const now = Date.now.bind(Date);
          window.restoreTime = () => (Date.now = now);
          Date.now = () => now() + 20400;
          window.tones = [];
          const start = OscillatorNode.prototype.start;
          OscillatorNode.prototype.start = function (...args) {
            window.tones.push(this.frequency.value);
            return start.apply(this, args);
          };
        });
        await tv.locator(".clock.urgent").waitFor();
        await tv.waitForFunction(() => window.tones.includes(620));
        assert.equal(
          await tv
            .locator(".clock")
            .evaluate((e) => getComputedStyle(e).animationName),
          "countdown",
        );
        await tv.evaluate(() => window.restoreTime());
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
      await Promise.all(
        all.map((p) => p.getByText(label, { exact: true }).waitFor()),
      );
      for (const p of all) {
        if (
          (stage === 2 || stage === 5) &&
          !(await p.getByText(label, { exact: true }).count())
        )
          continue;
        if (await p.locator(".matching").count()) {
          const answers = p.locator(".pair:enabled"),
            partners = p.locator(".partner:enabled");
          assert.equal(await answers.count(), 2);
          assert.equal(await partners.count(), 2);
          await answers.first().click();
          await partners.last().click();
          await partners.first().click();
          await answers.last().click();
          assert.equal(await p.locator(".threads path").count(), 3);
          assert(
            await p.evaluate(() => document.body.scrollWidth <= innerWidth),
          );
          if (p === guest) {
            const before = await partners.first().locator("b").innerText();
            await answers.first().click();
            await partners.first().click();
            assert.notEqual(
              await partners.first().locator("b").innerText(),
              before,
            );
            await p.screenshot({ path: "pairs.png", fullPage: true });
          }
          await click(p, "Отправить пары");
          continue;
        }
        const poll = await p.getByText("Кто из нас?", { exact: true }).count();
        if (await p.getByText("Правда или вымысел", { exact: true }).count()) {
          assert.match(
            await p.locator(".prompt").innerText(),
            /Ведущий|Лена|Дима/i,
          );
          assert.equal(await p.locator(".subject").count(), 0);
        }
        const mine = ["Ведущий", "Лена", "Дима"][all.indexOf(p)];
        assert.equal(
          await p
            .locator(".players .choice")
            .getByText(mine, { exact: true })
            .count(),
          poll ? 1 : 0,
        );
        if (await p.getByText("Да или нет?", { exact: true }).count()) {
          assert.match(
            await p.locator(".prompt").innerText(),
            /Игрок «(Ведущий|Лена|Дима)»/i,
          );
          assert.doesNotMatch(
            await p.locator("article").first().innerText(),
            /Как ответил игрок|Вопрос для игрока/i,
          );
        }
        const btn = p
          .locator("button.choice:enabled")
          .nth(!stage && p === host ? 1 : 0);
        if (await btn.count()) await btn.click();
      }
      if (stage !== 2 && stage !== 5)
        await host
          .getByText(j === count ? "К таблице лидеров" : "Дальше", {
            exact: true,
          })
          .click();
    }
    if (stage === 2 || stage === 5) {
      for (let k = 1; k <= count; k++) {
        const label = (stage === 5 ? "Фото " : "История ") + k + " из " + count;
        await tv.getByText(label, { exact: true }).waitFor();
        await host.getByText(label, { exact: true }).waitFor();
        if (stage === 5) await tv.locator(".recap .snap").waitFor();
        await tv.locator(".owner").waitFor();
        await click(
          host,
          k === count
            ? "К таблице лидеров"
            : stage === 5
              ? "Следующее фото"
              : "Следующая история",
        );
      }
    }
    await tv.locator(".standings").waitFor();
    assert.equal(await tv.locator(".standing").count(), 3);
    if (!stage) {
      const leader = tv.locator(".standing").first();
      assert.notEqual(
        await leader.evaluate((e) => e.style.transform),
        "translateY(0%)",
      );
      await tv.waitForTimeout(4200);
      assert.equal(
        await leader.evaluate((e) => e.style.transform),
        "translateY(0%)",
      );
      assert.match(await leader.innerText(), /200/);
      assert(
        await guest.evaluate(() => document.body.scrollWidth <= innerWidth),
      );
      await tv.screenshot({ path: "tv.png", fullPage: true });
    }
    await tv.waitForFunction((n) => window.voices.length >= n, stage + 2);
    await click(host, stage === 5 ? "К итогам" : "Следующий раунд");
  }
  await guest.locator(".personal").waitFor();
  await tv.locator(".titles>div").nth(2).waitFor();
  const speech = await tv.evaluate(() => window.voices);
  console.log("TV voice clips", speech);
  assert.equal(speech.length, 8);
  assert.equal(await host.evaluate(() => window.voices.length), 0);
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
  tv.once("dialog", (d) => d.accept());
  await click(tv, "Вернуть всех в лобби");
  await tv.locator(".joinQR").waitFor();
  assert.equal(await tv.locator(".code").innerText(), code);
  for (const p of all) await p.locator(".board").waitFor();
  assert.deepEqual(errors, []);
  console.log("PASS");
} finally {
  console.log((await host.locator("body").innerText()).slice(0, 250));
  srv.kill();
  await browser.close();
}
