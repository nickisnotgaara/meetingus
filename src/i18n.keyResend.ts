// src/i18n.keyResend.ts
//
// What "Lost your key?" says inside the activation card in Plans &
// Billing (src/components/settings/KeyResendHelp.tsx). English source →
// [ru, zh], one row per sentence, so a language can never miss a row
// the others have. Same shape as src/i18n.trial.ts.
//
// "Meetingus" is never translated. "Spam" and "Promotions" are Gmail's folder
// and tab names; each language uses the name its Gmail shows.
//
// The rows must match the strings the component passes to t() exactly:
// src/lib/__tests__/keyResendI18n2026_11_12.test.mjs fails on a missing row or
// a leftover one.

type Row = readonly [ru: string, zh: string];

const ROWS: Record<string, Row> = {
  'Lost your key?': ['Потеряли ключ?', '找不到密钥？'],
  'Email you paid with': ['Email, с которого вы платили', '付款时使用的邮箱'],
  'Send': ['Отправить', '发送'],
  'Sending…': ['Отправка…', '正在发送…'],
  "If that email has a Meetingus API key or Pro license, it's on its way. Check Spam and Promotions too.": ['Если на этот email оформлен ключ Meetingus API или лицензия Pro, письмо уже в пути. Проверьте также «Спам» и «Промоакции».', '如果该邮箱有 Meetingus API 密钥或 Pro 许可证，邮件已在路上。也请查看“垃圾邮件”和“推广”。'],
  'Cancel': ['Отмена', '取消'],
  'Too many tries. Please try again in an hour.': ['Слишком много попыток. Попробуйте через час.', '尝试次数过多。请一小时后再试。'],
  "That doesn't look like an email address.": ['Это не похоже на адрес электронной почты.', '这看起来不像邮箱地址。'],
  "Couldn't reach Meetingus. Check your connection and try again.": ['Не удалось связаться с Meetingus. Проверьте подключение и попробуйте снова.', '无法连接到 Meetingus。请检查网络连接后重试。'],
};

function column(i: 0 | 1): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [en, row] of Object.entries(ROWS)) out[en] = row[i];
  return out;
}

export const KEY_RESEND_EN = Object.freeze(Object.keys(ROWS));
export const KEY_RESEND_RU = column(0);
export const KEY_RESEND_ZH = column(1);
