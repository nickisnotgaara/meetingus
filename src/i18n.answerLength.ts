// src/i18n.answerLength.ts
//
// Settings › Overlay › Answer length (AnswerLengthRow and ANSWER_LENGTHS in
// src/components/settings/OverlaySettings.tsx). English source → [ru, zh, ja,
// es], one row per string. Same shape as src/i18n.screenshotQuestion.ts.
//
// The rows must match the strings the row passes to t() exactly, the option
// labels and descriptions included: src/components/__tests__/
// AnswerLengthSetting2026_11_15.test.mjs fails on a missing row or a leftover row.

type Row = readonly [ru: string, zh: string];

const ROWS: Record<string, Row> = {
  'Answer length': ['Длина ответа', '回答长度'],
  'Shorter': ['Короче', '更短'],
  'Smart': ['Умная', '智能'],
  'Longer': ['Длиннее', '更长'],
  '1–2 sentences, 15–35 words': ['1–2 предложения, 15–35 слов', '1–2 句，15–35 个词'],
  'Fits each question, usually 40–60 words': ['Под каждый вопрос, обычно 40–60 слов', '按问题调整，通常 40–60 个词'],
  'Fuller answers, 90–200 words': ['Более полные ответы, 90–200 слов', '更完整的回答，90–200 个词'],
  // "Real-time prompt" stays in English: the Modes editor's heading is not translated.
  "Your mode's Real-time prompt sets the length": ['Длину задаёт Real-time prompt вашего режима', '长度由当前模式的 Real-time prompt 决定'],
  "Couldn't save the answer length. Please try again.": ['Не удалось сохранить длину ответа. Попробуйте ещё раз.', '无法保存回答长度，请重试。'],
};

function column(i: 0 | 1): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [en, row] of Object.entries(ROWS)) out[en] = row[i];
  return out;
}

export const ANSWER_LENGTH_EN = Object.freeze(Object.keys(ROWS));
export const ANSWER_LENGTH_RU = column(0);
export const ANSWER_LENGTH_ZH = column(1);
