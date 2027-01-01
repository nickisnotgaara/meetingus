// src/i18n.onboarding.ts
//
// The first-launch welcome, the shortcut tour and the demo overlay beside them
// (src/components/onboarding). English source → [ru, zh], one row per
// string, so a language can never miss a row the others have.
//
// Placeholders — {n}, {total}, {keys}, {terms}, {privacy} — are filled by
// src/components/onboarding/i18nText.tsx. They stay in the translation so word
// order can follow the language (zh/ja put the number first, es/ru do not).
//
// Spread into src/i18n.tsx AFTER each *_GENERATED file and BEFORE the
// hand-authored block, so a row here also fills a key the generated file lists
// untranslated. A key the generated files already translate is left out on
// purpose, so their wording stands.

type Row = readonly [ru: string, zh: string];

const ROWS: Record<string, Row> = {
  // ── Welcome ──
  'Welcome to Meetingus': ['Добро пожаловать в Meetingus', '欢迎使用 Meetingus'],
  'Real-time help,': ['Помощь в реальном времени,', '实时协助，'],
  'in every meeting.': ['на каждой встрече.', '尽在每场会议。'],
  'Meetingus listens along, answers the question in front of you, and can stay hidden from screen sharing.': ['Meetingus слушает разговор, отвечает на заданный вам вопрос и может оставаться скрытым при демонстрации экрана.', 'Meetingus 全程聆听，回答摆在你面前的问题，并且可以在屏幕共享时保持隐藏。'],
  'Get started': ['Начать', '开始使用'],
  // The clock starts with the first meeting and runs for 30 minutes, across
  // meetings: "includes" read as if the minutes belonged to that one meeting.
  'Your 30 free minutes start with your first meeting. No card needed.': ['Ваши 30 бесплатных минут начнутся с первой встречи. Карта не нужна.', '30 分钟免费时长从你的第一次会议开始计时，无需绑卡。'],
  'Watch a 9-minute demo': ['Смотреть 9-минутное демо', '观看 9 分钟演示'],
  'By continuing, you agree to our {terms} and {privacy}.': ['Продолжая, вы принимаете наши {terms} и {privacy}.', '继续即表示你同意我们的{terms}和{privacy}。'],
  'Terms & Conditions': ['Условия использования', '服务条款'],
  'Privacy Policy': ['Политику конфиденциальности', '隐私政策'],

  // ── Tour ──
  'Step {n} of {total}': ['Шаг {n} из {total}', '第 {n} 步，共 {total} 步'],
  'Show or hide Meetingus': ['Показать или скрыть Meetingus', '显示或隐藏 Meetingus'],
  'Tap it again to bring the overlay back. Works from any app.': ['Нажмите ещё раз, чтобы вернуть оверлей. Работает из любого приложения.', '再按一次即可让悬浮窗重新出现，在任何应用中都有效。'],
  'Get the answer': ['Получите ответ', '获取答案'],
  'Meetingus answers the question you were just asked.': ['Meetingus отвечает на вопрос, который вам только что задали.', 'Meetingus 会回答刚刚向你提出的问题。'],
  'Show it your screen': ['Покажите ему свой экран', '让它看到你的屏幕'],
  'Takes a screenshot so Meetingus can read what you see.': ['Делает снимок экрана, чтобы Meetingus видел то же, что и вы.', '截取屏幕，让 Meetingus 看到你所看到的内容。'],
  'Try {keys}': ['Попробовать {keys}', '试试 {keys}'],
  'That’s it. Watch the overlay on the right.': ['Готово. Смотрите на оверлей справа.', '完成！请看右侧的悬浮窗。'],
  'Try it now: press {keys} on your keyboard, or click the keys.': ['Попробуйте: нажмите {keys} на клавиатуре или кликните по клавишам.', '现在试试：在键盘上按 {keys}，或直接点击按键。'],
  'Skip': ['Пропустить', '跳过'],
  'Next': ['Далее', '下一步'],
  'Start using Meetingus': ['Начать пользоваться Meetingus', '开始使用 Meetingus'],

  // ── The call and the overlay beside it ──
  'Overlay hidden. Press {keys} to bring it back.': ['Оверлей скрыт. Нажмите {keys}, чтобы вернуть его.', '悬浮窗已隐藏。按 {keys} 即可恢复。'],
  'A video call with two participants': ['Видеозвонок с двумя участниками', '两位参与者的视频通话'],
  'What should I say?': ['Что мне ответить?', '我该怎么说？'],
  'What should I say about this?': ['Что мне сказать об этом?', '关于这个我该怎么说？'],
  'Thinking': ['Думаю', '思考中'],
  // "N screenshots attached": Russian counts take three forms, so it is phrased as a label and a number.
  '{n} screenshot attached': ['Прикреплено скриншотов: {n}', '已附加 {n} 张截图'],
  '{n} screenshots attached': ['Прикреплено скриншотов: {n}', '已附加 {n} 张截图'],

  // The answers the demo gives.
  'I’d say a process has its own memory, while the threads inside it share one. That makes threads cheaper to start and switch between, but they have to coordinate access to shared data.': ['Я бы сказал, что у процесса своя память, а потоки внутри него используют одну общую. Поэтому потоки дешевле запускать и переключать, но им приходится согласовывать доступ к общим данным.', '我会说，进程拥有自己的内存，而其中的线程共享同一块内存。这使线程的创建和切换成本更低，但它们必须协调对共享数据的访问。'],
  'I’d start with the index: it lets the database jump straight to the rows it needs instead of scanning the whole table, which is what keeps our lookups fast as data grows.': ['Я бы начал с индекса: он позволяет базе данных сразу перейти к нужным строкам, а не сканировать всю таблицу, — именно поэтому поиск остаётся быстрым по мере роста данных.', '我会从索引说起：它让数据库直接跳到所需的行，而不必扫描整张表，这正是数据量增长时查询依然很快的原因。'],
  'From what’s on screen, I’d point to the numbers in the second column: they’re trending up week over week, and I can walk through what’s driving that.': ['Судя по экрану, я бы указал на цифры во втором столбце: они растут неделя за неделей, и я могу объяснить, что за этим стоит.', '从屏幕上看，我会指出第二列的数字：它们逐周上升，我可以说明背后的原因。'],

  // The voice button, Speak (was Answer until 2026-10-30), here and in the
  // real overlay, which reads this row too, as do its screenshot tray and its
  // shortcut in Settings.
  'Speak': ['Сказать', '说话'],
  'Type a question or click Speak': ['Введите вопрос или нажмите «Сказать»', '输入问题，或点击“说话”'],
  // ── First-run guide (components/guide) ──
  'Your first meeting': ['Ваша первая встреча', '你的第一场会议'],
  'Start your first meeting.': ['Начните свою первую встречу.', '开始你的第一场会议。'],
  // Step 1: the first meeting plays the demo film in the browser (Evin, 2026-11-15).
  'Your free trial covers it. Start now: the Meetingus demo plays in your browser so you can watch it work.': ['Бесплатный пробный период это покрывает. Начните сейчас: демо Meetingus откроется в браузере, и вы увидите, как он работает.','免费试用已包含。现在就开始：Meetingus 演示会在浏览器中播放，让你看看它如何工作。'],
  'Your plan covers it. Start now: the Meetingus demo plays in your browser so you can watch it work.': ['Ваш тариф это покрывает. Начните сейчас: демо Meetingus откроется в браузере, и вы увидите, как он работает.','你的套餐已包含。现在就开始：Meetingus 演示会在浏览器中播放，让你看看它如何工作。'],
  // The first meeting's Stop, locked for 30 s while the demo plays (TopPill, NotesWindow).
  // The film's autoplay was blocked: nothing heard 8 s in (OverlayGuide).
  'No sound yet? Press play on the Meetingus demo in your browser.': ['Звука пока нет? Нажмите «Воспроизвести» в демо Meetingus в браузере.', '还没有声音？请在浏览器中播放 Meetingus 演示。'],
  'Open the demo': ['Открыть демо', '打开演示'],
  'Press the stop button ■ in the bar at the bottom. Meetingus writes up your notes.': ['Нажмите кнопку остановки ■ в панели внизу. Meetingus составит заметки.', '点击底部栏中的停止按钮 ■。Meetingus 会整理好你的笔记。'],
  'Stop unlocks in {n} s': ['Остановить можно через {n} с', '{n} 秒后可停止'],
  'Waiting for you': ['Ждём вас', '等你操作'],
  'Skip guide': ['Пропустить гид', '跳过引导'],
  '{n} of {total}': ['{n} из {total}', '{n}/{total}'],
  'Done': ['Готово', '完成'],
  'What to answer': ['Что ответить', '如何回答'],
  'They just asked you something.': ['Вам только что задали вопрос.', '对方刚刚问了你一个问题。'],
  'Press the keys. Meetingus writes your reply from the conversation.': ['Нажмите клавиши. Meetingus напишет ответ по ходу разговора.', '按下快捷键。Meetingus 会根据对话为你写出回答。'],
  'Not on a call? Play any interview video, or ask a question out loud.': ['Не на звонке? Включите любое видео с собеседованием или задайте вопрос вслух.', '不在通话中？播放任意面试视频，或大声提一个问题。'],
  'Screenshots': ['Скриншоты', 'Screenshots'],
  'Show Meetingus your screen.': ['Покажите Meetingus свой экран.', '让 Meetingus 看到你的屏幕。'],
  'Whole screen': ['Весь экран', '整个屏幕'],
  'Drag an area': ['Выделить область', '拖选区域'],
  'Notepad': ['Блокнот', '记事本'],
  'This is your meeting overlay.': ['Это ваш оверлей встречи.', '这是你的会议浮窗。'],
  'Answers, screenshots and chat show up here, over your call.': ['Ответы, скриншоты и чат появляются здесь, поверх звонка.', '回答、截图和聊天都会显示在这里，悬浮在通话之上。'],
  'Now try the notepad.': ['Теперь попробуйте блокнот.', '现在试试记事本。'],
  'Pick Notepad. Your next meeting opens there: write while you talk, and Ask with recipes.': ['Выберите «Блокнот». Следующая встреча откроется там: пишите, пока говорите, и спрашивайте с рецептами.','选择“记事本”。下一场会议会在那里打开：边聊边记，并用配方提问。'],
  'Start Meetingus again.': ['Снова запустите Meetingus.', '再次启动 Meetingus。'],
  'This time your meeting opens in the notepad.': ['На этот раз встреча откроется в блокноте.', '这次会议会在记事本中打开。'],
  'Ask about the meeting.': ['Спросите о встрече.', '询问这场会议。'],
  'Click Ask anything. It knows everything said so far.': ['Нажмите «Спросить что угодно». Он знает всё, что уже было сказано.', '点击“随便问”。它知道到目前为止说过的一切。'],
  'Try a recipe.': ['Попробуйте рецепт.', '试试一个配方。'],
  'Recipes are ready-made asks. Pick one, or type / to see them all.': ['Рецепты — это готовые вопросы. Выберите один или введите /, чтобы увидеть все.', '配方是现成的提问。选一个，或输入 / 查看全部。'],
  'Your notepad meeting, written up.': ['Ваша встреча в блокноте, оформлена.', '你的记事本会议，已整理好。'],
  'Your notes, the summary and Ask’s answers are saved together. Find them any time on Home.': ['Ваши заметки, сводка и ответы «Спросить» сохранены вместе. Их всегда можно найти на главной.', '你的笔记、摘要和提问的回答都保存在一起。随时可在主页找到。'],
  'Press the stop button ■ in the bar at the top. Meetingus writes up your notes.': ['Нажмите кнопку остановки ■ на панели сверху. Meetingus оформит ваши заметки.', '按顶部栏中的停止按钮 ■。Meetingus 会整理好你的笔记。'],
  'Write while you talk.': ['Пишите, пока говорите.', '边聊边记。'],
  'Open notepad': ['Открыть блокнот', '打开记事本'],
  'Click “Write notes” at the top of the page and type a line.': ['Нажмите «Write notes» вверху страницы и напишите строку.', '点击页面顶部的“Write notes”，写下一行。'],
  'Stop the meeting when you’re ready.': ['Остановите встречу, когда будете готовы.', '准备好后结束会议。'],
  'Meetingus writes up your notes as soon as it stops.': ['Meetingus составит заметки сразу после остановки.', '会议一结束，Meetingus 就会整理好笔记。'],
  'Meeting notes': ['Заметки о встрече', 'Meeting notes'],
  'Your meeting, written up.': ['Ваша встреча — в заметках.', '你的会议，已整理好。'],
  'The summary and the full transcript are saved here. Find them any time on Home.': ['Здесь сохранены сводка и полная расшифровка. Их всегда можно найти на главной.', '摘要和完整转录都保存在这里。随时可在主页找到。'],
  'Free trial': ['Бесплатный пробный период', '免费试用'],
  'Your free trial is almost used up.': ['Бесплатный пробный период почти закончился.', '你的免费试用快用完了。'],
  'Your free trial is used up.': ['Бесплатный пробный период закончился.', '你的免费试用已用完。'],
  'Your free trial isn’t available on this device.': ['Бесплатный пробный период недоступен на этом устройстве.', '此设备无法使用免费试用。'],
  'Keep Meetingus Pro after your trial.': ['Сохраните Meetingus Pro после пробного периода.', '试用结束后继续使用 Meetingus Pro。'],
  'About {n} min left.': ['Осталось около {n} мин.', '大约还剩 {n} 分钟。'],
  'Pick a plan on the right to keep Meetingus Pro. Or use your own AI keys, free.': ['Выберите план справа, чтобы сохранить Meetingus Pro. Или используйте свои ключи ИИ бесплатно.', '在右侧选择套餐以继续使用 Meetingus Pro。或免费使用你自己的 AI 密钥。'],
  'Use my own keys': ['Использовать свои ключи', '使用我自己的密钥'],
  'Meetingus Pro': ['Meetingus Pro', 'Meetingus Pro'],
  'Thanks. You’re all set.': ['Спасибо. Всё готово.', '谢谢，一切就绪。'],
  'Your plan covers the AI and speech-to-text. Start a meeting any time.': ['Ваш план включает ИИ и распознавание речи. Начинайте встречу когда угодно.', '你的套餐已包含 AI 和语音转文字。随时开始会议。'],
  'Your own keys': ['Ваши ключи', '你自己的密钥'],
  'Set up Meetingus your way.': ['Настройте Meetingus под себя.', '按你的方式设置 Meetingus。'],
  'An AI provider is all you need. Speech-to-text and retrieval make it better.': ['Достаточно провайдера ИИ. Распознавание речи и поиск по документам сделают работу лучше.', '只需一个 AI 提供商即可。语音转文字和检索会让它更好用。'],
  'AI provider': ['Провайдер ИИ', 'AI 提供商'],
  'Paste a key': ['Вставьте ключ', '粘贴密钥'],
  'Speech-to-text': ['Распознавание речи', '语音转文字'],
  'Pick one': ['Выберите', '选择一个'],
  'Retrieval': ['Поиск по документам', '检索'],
  'Optional': ['Необязательно', '可选'],
  'Keep Meetingus Pro.': ['Сохраните Meetingus Pro.', '继续使用 Meetingus Pro。'],
  'Continue the guide': ['Продолжить гид', '继续引导'],
  'Show the guide again': ['Показать гид снова', '再次显示引导'],
  'Walks you through your first meeting, one step at a time.': ['Проведёт вас через первую встречу шаг за шагом.', '一步步带你完成第一场会议。'],
};

function column(i: 0 | 1): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [en, row] of Object.entries(ROWS)) out[en] = row[i];
  return out;
}

export const ONBOARDING_RU = column(0);
export const ONBOARDING_ZH = column(1);
