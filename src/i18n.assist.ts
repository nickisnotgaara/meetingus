// src/i18n.assist.ts
//
// The assist features (2026-10-15): the overlay's live helpers and the
// calendar reminder's Running late draft in the launcher
// (src/components/assist/AssistToday.tsx). Coming up today, Catch up and
// Yours to do were taken out of the launcher on 2026-11-01. English source →
// [ru, zh], one row per sentence, the same shape as src/i18n.trial.ts.
//
// The rows must match the strings those components pass to t() exactly:
// src/lib/__tests__/AssistI18n2026_10_15.test.mjs fails on a missing row.

type Row = readonly [ru: string, zh: string];

const ROWS: Record<string, Row> = {
  // ── Overlay: live helpers ──
  'What did I miss?': ['Что я пропустил?', '我错过了什么？'],
  'Define': ['Объяснить', '解释'],
  'Sound smart': ['Умная мысль', '说点有见地的'],

  // ── Launcher: the calendar reminder's Running late draft ──
  'To': ['Кому', '收件人'],
  'min': ['мин', '分钟'],
  'Open in mail app': ['Открыть в почте', '在邮件应用中打开'],
  'Open in Gmail': ['Открыть в Gmail', '在 Gmail 中打开'],
  'Copied. Paste it into your email or chat.': ['Скопировано. Вставьте в письмо или чат.', '已复制。粘贴到邮件或聊天中即可。'],
  'Could not copy. Select the text and copy it instead.': ['Не удалось скопировать. Выделите текст и скопируйте вручную.', '无法复制。请选中文本后手动复制。'],
  'No mail app opened. The draft is on your clipboard instead.': ['Почтовое приложение не открылось. Черновик скопирован.', '没有打开邮件应用。草稿已复制到剪贴板。'],
};

function column(i: 0 | 1): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [en, row] of Object.entries(ROWS)) out[en] = row[i];
  return out;
}

export const ASSIST_EN = Object.freeze(Object.keys(ROWS));
export const ASSIST_RU = column(0);
export const ASSIST_ZH = column(1);
