// src/i18n.directAssist.ts
//
// What the overlay says when a provider fails on the direct-ask path
// (src/lib/directAssistFailure.mjs, drawn by DirectAssistNotice). English
// source → [ru, zh], one row per sentence, so a language can never
// miss a row the others have. Same shape as src/i18n.onboarding.ts.
//
// Placeholders — {provider}, {seconds} — are filled AFTER translation, so the
// name sits where the language puts it (ja and zh move it; "couldn't be
// reached" moves it in ru and es too). Provider names and the provider's own
// words are never translated.
//
// "AI Providers" is the Settings tab, named as each language's dictionary
// already names it (es keeps the English name).
//
// The rows must match DIRECT_ASSIST_PHRASES + DIRECT_ASSIST_OPEN_PROVIDERS
// exactly: src/lib/__tests__/directAssistI18n2026_10_01.test.mjs fails on a
// missing row, a leftover row, or a dropped placeholder.

type Row = readonly [ru: string, zh: string];

const ROWS: Record<string, Row> = {
  // ── Why one provider failed ──
  '{provider} rejected your key or sign-in': ['{provider} отклонил ваш ключ или вход', '{provider} 拒绝了你的密钥或登录'],
  '{provider} is out of credits': ['У {provider} закончились кредиты', '{provider} 的额度已用完'],
  "{provider} doesn't have this model": ['У {provider} нет этой модели', '{provider} 没有这个模型'],
  "{provider} isn't set up": ['{provider} не настроен', '{provider} 尚未设置'],
  '{provider} is rate limiting requests': ['{provider} ограничивает частоту запросов', '{provider} 正在限制请求频率'],
  '{provider} stopped responding': ['{provider} перестал отвечать', '{provider} 停止了响应'],
  "{provider} didn't respond in time": ['{provider} не ответил вовремя', '{provider} 未及时响应'],
  "{provider} didn't respond in {seconds} s": ['{provider} не ответил за {seconds} с', '{provider} 在 {seconds} 秒内未响应'],
  '{provider} returned an empty answer': ['{provider} вернул пустой ответ', '{provider} 返回了空回答'],
  '{provider} stopped before finishing': ['{provider} остановился, не закончив', '{provider} 未完成就停止了'],
  "{provider} couldn't be reached": ['Не удалось связаться с {provider}', '无法连接到 {provider}'],
  '{provider} rejected the request as too large': ['{provider} отклонил запрос: он слишком большой', '{provider} 因请求过大而拒绝'],
  '{provider} rejected the request': ['{provider} отклонил запрос', '{provider} 拒绝了请求'],
  '{provider} is overloaded': ['{provider} перегружен', '{provider} 负载过高'],
  '{provider} had a server error': ['У {provider} произошла ошибка сервера', '{provider} 服务器出错'],
  '{provider} failed': ['У {provider} произошёл сбой', '{provider} 出错了'],

  // ── What happened to the answer ──
  'Answered by {provider}': ['Ответил {provider}', '由 {provider} 回答'],
  'Trying {provider}…': ['Пробуем {provider}…', '正在尝试 {provider}…'],
  'None of your providers could answer': ['Ни один из ваших провайдеров не смог ответить', '你的提供商都未能回答'],
  'Answer cut off': ['Ответ оборвался', '回答中断'],
  'It reached the length limit': ['Достигнут предел длины', '已达到长度上限'],
  'It started repeating itself': ['Ответ начал повторяться', '回答开始重复'],
  'The rest of it stopped arriving': ['Продолжение ответа перестало приходить', '后续内容没有再传来'],
  'Meetingus lost track of this answer. Ask again.': ['Meetingus потерял этот ответ. Спросите ещё раз.', 'Meetingus 丢失了这次回答。请再问一次。'],
  'No AI provider is set up yet': ['Ни один AI-провайдер ещё не настроен', '尚未设置任何 AI 提供商'],
  "The request couldn't be completed.": ['Не удалось выполнить запрос.', '请求未能完成。'],

  // ── The overlay's other answer paths (src/lib/chatFailure.mjs) ──
  'Your free trial has ended': ['Ваш бесплатный пробный период закончился', '你的免费试用已结束'],
  "You've reached your Meetingus plan's limit": ['Вы достигли лимита вашего тарифа Meetingus', '你已达到 Meetingus 套餐的上限'],
  'Your Meetingus plan has expired': ['Срок действия вашего тарифа Meetingus истёк', '你的 Meetingus 套餐已到期'],
  // A quick action pressed again while the first press is still being answered.
  'Still finishing the previous answer…': ['Предыдущий ответ ещё не закончен…', '上一个回答还在生成中…'],
  'Still writing the code hint…': ['Подсказка по коду ещё пишется…', '代码提示还在生成中…'],

  // ── Quiet notes about an answer ──
  'Late answer to “{question}”': ['Запоздалый ответ на «{question}»', '对“{question}”的迟到回答'],
  'Stopped before it finished': ['Остановлено до завершения', '未完成即已停止'],
  'Replaced by your next question': ['Заменено вашим следующим вопросом', '已被你的下一个问题取代'],
  'No answer yet. Wait a few seconds after speech, then try again.': ['Ответа пока нет. Подождите несколько секунд после речи и попробуйте снова.', '还没有回答。请在对方说完后等几秒再试。'],

  // ── The one action ──
  'Open AI Providers': ['Открыть «AI-провайдеры»', '打开“AI 提供商”'],
};

function column(i: 0 | 1): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [en, row] of Object.entries(ROWS)) out[en] = row[i];
  return out;
}

export const DIRECT_ASSIST_RU = column(0);
export const DIRECT_ASSIST_ZH = column(1);
