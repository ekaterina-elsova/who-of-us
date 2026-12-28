import Excel from "exceljs";
import { modes, validate } from "./questions.mjs";
const headers = [
  "Категория",
  "Механика",
  "Вопрос",
  "Выдача",
  ...Array.from({ length: 6 }, (_, i) => "Вариант " + (i + 1)),
];
export async function download(bank) {
  const book = new Excel.Workbook(),
    sheet = book.addWorksheet("Вопросы");
  sheet.addRow(headers);
  sheet.getRow(1).font = { bold: true };
  for (const t of bank)
    sheet.addRow([
      t.cat,
      modes[t.m],
      t.q,
      t.common ? "Общий" : "Индивидуальный",
      ...t.options,
    ]);
  sheet.columns.forEach((c, i) => (c.width = i === 2 ? 60 : 24));
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([await book.xlsx.writeBuffer()]));
  a.download = "Вопросы.xlsx";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}
export async function load(file) {
  if (file.size > 500000) throw Error("Максимальный размер 500 КБ");
  const book = new Excel.Workbook();
  await book.xlsx.load(await file.arrayBuffer());
  const sheet = book.worksheets[0],
    arr = [];
  if (
    !sheet ||
    sheet.rowCount > 301 ||
    headers.some((x, i) => sheet.getCell(1, i + 1).text !== x)
  )
    throw Error("Проверьте шаблон и лимит 300 вопросов");
  sheet.eachRow((row, j) => {
    if (j === 1) return;
    const [cat, m, q, k, ...options] = headers.map((_, i) => {
      const v = row.getCell(i + 1);
      if (v.formula) throw Error("Формула в строке " + j);
      return v.text.trim();
    });
    const t = {
      cat,
      q,
      m: modes.indexOf(m),
      common: k === "Общий",
      options: options.filter(Boolean),
    };
    if (
      validate(t) ||
      !["Общий", "Индивидуальный"].includes(k) ||
      arr.some((x) => x.q === q) ||
      (t.m === 1 && !t.common)
    )
      throw Error(
        "Строка " + j + " · " + (validate(t) || "дубликат или ошибка выдачи"),
      );
    arr.push(t);
  });
  if (!arr.length) throw Error("Нет вопросов");
  return arr;
}
