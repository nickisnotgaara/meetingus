// src/i18n.credentialStores.ts
//
// What the credential-stores card in Settings → AI Providers says (the card is
// AmbiguousStoresCard in src/components/settings/AIProvidersSettings.tsx; its
// refusal sentences and store names come from src/lib/credentialStoresConflict.mjs).
// English source → [ru, zh], one row per sentence, so a language can
// never miss a row the others have. Same shape as src/i18n.directAssist.ts.
//
// Placeholders — {store}, {when}, {count}, {provider} — are filled AFTER
// translation, so the name sits where the language puts it. Provider names
// (Gemini, OpenAI, Deepgram…) are never translated.
//
// Counts are written "other settings: 6", not "6 other settings": that form
// needs no plural, and Russian has three.
//
// The rows must match CREDENTIAL_STORES_PHRASES plus every t('…') in the card
// exactly: src/lib/__tests__/credentialStoresI18n2026_10_02.test.mjs fails on a
// missing row, a leftover row, or a dropped placeholder.

type Row = readonly [ru: string, zh: string];

const ROWS: Record<string, Row> = {
  // ── The card ──
  'Two saved key sets were found': ['Найдено два сохранённых набора ключей', '发现两组已保存的密钥'],
  'Choose one': ['Выберите один', '请选择其一'],
  'This usually follows a restored backup or a move to another computer. Both sets stay in use until you choose, and new keys are saved to the app backup, the weaker of the two.': ['Обычно так бывает после восстановления из резервной копии или переноса на другой компьютер. Пока вы не выберете, используются оба набора, а новые ключи сохраняются в резервную копию приложения, менее защищённую из двух.', '这通常发生在从备份恢复或迁移到另一台电脑之后。在你做出选择之前，两组密钥都会继续使用，新密钥会保存到应用备份中，也就是两者中保护较弱的一个。'],
  'Both files are copied aside before anything changes.': ['Перед любыми изменениями оба файла копируются в отдельное место.', '在做任何更改之前，会先为两个文件另存一份副本。'],

  // ── A set ──
  'macOS Keychain': ['Связка ключей macOS', 'macOS 钥匙串'],
  'Windows account': ['Учётная запись Windows', 'Windows 账户'],
  'System keyring': ['Системное хранилище ключей', '系统密钥环'],
  'App backup': ['Резервная копия приложения', '应用备份'],
  'Saved {when}': ['Сохранено {when}', '保存于 {when}'],
  'Save time unknown': ['Время сохранения неизвестно', '保存时间未知'],
  'newer': ['новее', '较新'],
  'other settings: {count}': ['другие настройки: {count}', '其他设置：{count}'],
  'No keys could be read from this set.': ['Из этого набора не удалось прочитать ни одного ключа.', '无法从这一组中读取任何密钥。'],
  'only here': ['только здесь', '仅此处有'],
  'differs': ['отличается', '不同'],

  // ── Keys that are described rather than named ──
  'Custom embeddings': ['Свои эмбеддинги', '自定义 embeddings'],
  'Custom reranker': ['Свой реранкер', '自定义重排序器'],
  '{provider} speech': ['{provider} (речь)', '{provider} 语音'],

  // ── The choices ──
  'Keep this set': ['Оставить этот набор', '保留这一组'],
  'Keep both': ['Оставить оба', '两组都保留'],
  'Applying…': ['Применяется…', '正在应用…'],
  'Or keep both. Where a key differs, the one in the app backup is used.': ['Или оставьте оба. Если ключ различается, используется тот, что в резервной копии приложения.', '或者两组都保留。如果某个密钥不同，则使用应用备份中的那个。'],

  // ── A refused choice: the cause, then what to do ──
  'The two files could not be copied aside first, so nothing was changed.': ['Не удалось сначала сделать копии двух файлов, поэтому ничего не изменено.', '无法先为两个文件另存副本，因此未做任何更改。'],
  'Free up some disk space, then choose again.': ['Освободите место на диске и выберите ещё раз.', '请释放一些磁盘空间，然后重新选择。'],
  'Your choice could not be saved, so nothing was changed.': ['Не удалось сохранить ваш выбор, поэтому ничего не изменено.', '无法保存你的选择，因此未做任何更改。'],
  'Choose again. If it keeps failing, restart Meetingus.': ['Выберите ещё раз. Если ошибка повторяется, перезапустите Meetingus.', '请重新选择。如果仍然失败，请重启 Meetingus。'],
  'The {store} set could not be read, so nothing was changed.': ['Набор «{store}» не удалось прочитать, поэтому ничего не изменено.', '无法读取“{store}”这组密钥，因此未做任何更改。'],
  'Unlock your keychain and choose again, or keep the app backup.': ['Разблокируйте связку ключей и выберите ещё раз или оставьте резервную копию приложения.', '请解锁钥匙串后重新选择，或保留应用备份。'],
  'Sign in to the Windows account that saved these keys and choose again, or keep the app backup.': ['Войдите в учётную запись Windows, в которой были сохранены эти ключи, и выберите ещё раз или оставьте резервную копию приложения.', '请登录保存这些密钥的 Windows 账户后重新选择，或保留应用备份。'],
  'Unlock your system keyring and choose again, or keep the app backup.': ['Разблокируйте системное хранилище ключей и выберите ещё раз или оставьте резервную копию приложения.', '请解锁系统密钥环后重新选择，或保留应用备份。'],
  'The app backup could not be read, so nothing was changed.': ['Не удалось прочитать резервную копию приложения, поэтому ничего не изменено.', '无法读取应用备份，因此未做任何更改。'],
  'Keep the {store} set instead.': ['Оставьте набор «{store}».', '请改为保留“{store}”这组密钥。'],
  'Your key store is unavailable this session, so nothing was changed.': ['Хранилище ключей недоступно в этом сеансе, поэтому ничего не изменено.', '密钥存储在本次会话中不可用，因此未做任何更改。'],
  'Restart Meetingus and try again.': ['Перезапустите Meetingus и повторите попытку.', '请重启 Meetingus 后重试。'],
  'That choice could not be applied, so nothing was changed.': ['Не удалось применить этот выбор, поэтому ничего не изменено.', '无法应用该选择，因此未做任何更改。'],
};

function column(i: 0 | 1): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [en, row] of Object.entries(ROWS)) out[en] = row[i];
  return out;
}

export const CREDENTIAL_STORES_RU = column(0);
export const CREDENTIAL_STORES_ZH = column(1);
