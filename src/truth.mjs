export function truthPrompt(question, name) {
  return "Факты об игроке «" + name + "»";
}
export function yesNoPrompt(question, name) {
  if (question.includes("{имя}"))
    return question.replaceAll("{имя}", () => name);
  const subject = "Игрок «" + name + "»";
  if (!/^Ты\s/i.test(question))
    return subject + " ответил «да» на вопрос «" + question + "»?";
  const action = question
    .slice(3)
    .replace("что спишь", "что спит")
    .replace("что говоришь по телефону", "что говорит по телефону")
    .replace(
      "дарил кому-то то, что подарили тебе",
      "передаривал чужой подарок",
    );
  return subject + " " + action;
}
