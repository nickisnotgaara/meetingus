// src/i18n.sttStatus.ts
//
// The overlay's transcription banners (MeetingusInterface.tsx, sttStatusBanner):
// what stopped, then what to do. English source → [ru, zh], one row
// per sentence, so a language can never miss a row the others have. Same shape
// as src/i18n.ambientChat.ts.
//
// The rows must match the strings the overlay passes to t() exactly:
// src/components/__tests__/SttConnectionBlockedBanner2026_10_29.test.mjs fails
// on a missing row or a leftover row.

type Row = readonly [ru: string, zh: string];

const ROWS: Record<string, Row> = {
  'Transcription Stopped': ['Расшифровка остановлена', '转录已停止'],
  'Transcription Reconnecting': ['Переподключение расшифровки', '转录正在重新连接'],
  // What stopped.
  'Nothing is being transcribed right now.': ['Сейчас ничего не расшифровывается.', '目前没有任何内容在转录。'],
  'Your microphone is no longer being transcribed.': ['Ваш микрофон больше не расшифровывается.', '您的麦克风已不再转录。'],
  'Interviewer audio is no longer being transcribed.': ['Звук собеседника больше не расшифровывается.', '面试官的音频已不再转录。'],
  'The connection to your speech-to-text provider dropped.': ['Соединение с сервисом распознавания речи прервалось.', '与语音转文字服务的连接已断开。'],
  // What to do.
  'Check your transcription provider and its key in Settings.': ['Проверьте сервис расшифровки и его ключ в настройках.', '请在设置中检查您的转录服务及其密钥。'],
  'Retrying.': ['Повторная попытка.', '正在重试。'],
  'Antivirus HTTPS scanning or a network filter is intercepting the connection. Allow Meetingus in your antivirus, or turn off its HTTPS scanning for Meetingus.': ['Проверка HTTPS в антивирусе или сетевой фильтр перехватывает соединение. Разрешите Meetingus в антивирусе или отключите для Meetingus проверку HTTPS.', '杀毒软件的 HTTPS 扫描或网络过滤器正在拦截连接。请在杀毒软件中允许 Meetingus，或为 Meetingus 关闭 HTTPS 扫描。'],
  'Meetingus cannot reach the transcription service. Check your internet connection, and allow Meetingus in your firewall and antivirus.': ['Meetingus не может связаться с сервисом расшифровки. Проверьте подключение к интернету и разрешите Meetingus в брандмауэре и антивирусе.', 'Meetingus 无法连接到转录服务。请检查您的网络连接，并在防火墙和杀毒软件中允许 Meetingus。'],
  // An on-device model (issue #707): no key and no provider to check.
  'There is not enough free memory for the local model. Close other apps, or choose a smaller local model in Settings → Audio.': ['Для локальной модели не хватает свободной памяти. Закройте другие приложения или выберите модель поменьше в «Настройки» → «Аудио».', '本地模型所需的可用内存不足。请关闭其他应用，或在“设置”→“音频”中选择更小的本地模型。'],
  'The local model has not finished downloading. Check your internet connection, or choose a cloud provider in Settings → Audio.': ['Локальная модель ещё не загрузилась. Проверьте подключение к интернету или выберите облачный сервис в «Настройки» → «Аудио».', '本地模型尚未下载完成。请检查您的网络连接，或在“设置”→“音频”中选择云端服务。'],
  'The local speech model stopped. Restart the meeting, or choose another local model or a cloud provider in Settings → Audio.': ['Локальная модель распознавания речи остановилась. Перезапустите встречу или выберите другую локальную модель или облачный сервис в «Настройки» → «Аудио».', '本地语音模型已停止。请重新开始会议，或在“设置”→“音频”中选择其他本地模型或云端服务。'],
  // A local model slower than speech (2026-11-09): text still comes, late.
  'Transcription Falling Behind': ['Расшифровка отстаёт', '转录跟不上'],
  'This local model is too slow for this computer, so text arrives later and later. Choose a lighter local model in Settings → Audio.': ['Эта локальная модель слишком медленная для этого компьютера, поэтому текст появляется всё позже. Выберите более лёгкую локальную модель в «Настройки» → «Аудио».', '这个本地模型在这台电脑上太慢，文字会越来越晚出现。请在“设置”→“音频”中选择更轻量的本地模型。'],
  // A Pro pack ran out mid-meeting (2026-11-09). "Plans & Billing" stays in
  // English: it is the Settings tab's name, which is not translated.
  'Your pack hours are used up': ['Часы вашего пакета израсходованы', '您的套餐时长已用完'],
  'Your pack has ended': ['Срок действия вашего пакета истёк', '您的套餐已结束'],
  'Meetingus transcription has stopped. Add hours or choose a plan in Plans & Billing.': ['Расшифровка Meetingus остановлена. Добавьте часы или выберите тариф в «Plans & Billing».', 'Meetingus 转录已停止。请在“Plans & Billing”中添加时长或选择套餐。'],
  'What the pack included has stopped. Add hours or choose a plan in Plans & Billing.': ['То, что входило в пакет, больше не работает. Добавьте часы или выберите тариф в «Plans & Billing».', '套餐包含的功能已停止。请在“Plans & Billing”中添加时长或选择套餐。'],
  'Add hours': ['Добавить часы', '添加时长'],
};

function column(i: 0 | 1): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [en, row] of Object.entries(ROWS)) out[en] = row[i];
  return out;
}

export const STT_STATUS_EN = Object.freeze(Object.keys(ROWS));
export const STT_STATUS_RU = column(0);
export const STT_STATUS_ZH = column(1);
