// src/i18n.trial.ts
//
// What the meeting overlay says about the free trial that starts by itself
// with a meeting (src/components/overlay/TrialNotice.tsx), and the two labels
// of the launcher's small trial card (src/components/trial/TrialMeterToaster.tsx). English source →
// [ru, zh], one row per sentence, so a language can never miss a row
// the others have. Same shape as src/i18n.directAssist.ts.
//
// {minutes} is filled AFTER translation, so the number sits where the language
// puts it. "Meetingus" is never translated.
//
// The rows must match the strings those two components pass to t() exactly:
// src/lib/__tests__/trialNoticeI18n2026_10_09.test.mjs fails on a missing row,
// a leftover row, or a dropped placeholder.

type Row = readonly [ru: string, zh: string];

const ROWS: Record<string, Row> = {
  // ── It started ──
  'Free trial started: {minutes} minutes': ['Пробный период начался: {minutes} мин.', '免费试用已开始：{minutes} 分钟'],
  "Audio and questions are processed on Meetingus's servers.": ['Аудио и вопросы обрабатываются на серверах Meetingus.', '音频和问题会在 Meetingus 的服务器上处理。'],
  'Use my own keys': ['Использовать свои ключи', '使用我自己的密钥'],

  // ── The countdown ──
  'Free trial': ['Пробный период', '免费试用'],
  '{minutes} min left': ['осталось {minutes} мин', '剩余 {minutes} 分钟'],

  // ── The launcher's small card: the two allowances beside the clock ──
  // (src/components/trial/TrialMeterToaster.tsx)
  'Voice': ['Голос', '语音'],
  'AI': ['ИИ', 'AI'],

  // ── Nearly over, and over ──
  'Free trial is almost over': ['Пробный период почти закончился', '免费试用即将结束'],
  'Free trial ended': ['Пробный период закончился', '免费试用已结束'],
  'Pick a plan or add your own keys to keep getting answers.': ['Выберите тариф или добавьте свои ключи, чтобы и дальше получать ответы.', '选择套餐或添加你自己的密钥，以继续获得回答。'],
  // When the trial's AI allowance, not its clock, is what runs out (2026-11-03).
  "The trial's AI answers are nearly used. Pick a plan or add your own keys to keep getting answers.": ['Ответы ИИ в пробном периоде почти закончились. Выберите тариф или добавьте свои ключи, чтобы и дальше получать ответы.', '试用的 AI 回答即将用完。选择套餐或添加你自己的密钥，以继续获得回答。'],
  "The trial's AI answers are used up. Pick a plan or add your own keys to keep getting answers.": ['Ответы ИИ в пробном периоде закончились. Выберите тариф или добавьте свои ключи, чтобы и дальше получать ответы.', '试用的 AI 回答已用完。选择套餐或添加你自己的密钥，以继续获得回答。'],
  'See plans': ['Посмотреть тарифы', '查看套餐'],

  // ── It could not start by itself ──
  'Free trial could not start': ['Не удалось начать пробный период', '无法开始免费试用'],
  'Meetingus could not be reached. Check your connection and try again.': ['Не удалось связаться с Meetingus. Проверьте подключение и попробуйте снова.', '无法连接到 Meetingus。请检查网络连接后重试。'],
  'Too many attempts. Try again later.': ['Слишком много попыток. Попробуйте позже.', '尝试次数过多。请稍后再试。'],
  'Free trials are not available right now. Try again later.': ['Пробный период сейчас недоступен. Попробуйте позже.', '目前无法开始免费试用。请稍后再试。'],
  'Start free trial': ['Начать пробный период', '开始免费试用'],
  'Starting…': ['Запуск…', '正在开始…'],
};

function column(i: 0 | 1): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [en, row] of Object.entries(ROWS)) out[en] = row[i];
  return out;
}

export const TRIAL_NOTICE_EN = Object.freeze(Object.keys(ROWS));
export const TRIAL_NOTICE_RU = column(0);
export const TRIAL_NOTICE_ZH = column(1);
