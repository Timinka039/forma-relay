import fs from 'node:fs'
import path from 'node:path'

const BOT_TOKEN = process.env.BOT_TOKEN
const ADMIN_ID = Number(process.env.CHAT_ID || 7451470948)
const WEBAPP_URL = 'https://timinka039.github.io/forma-relay/'
const STATE_PATH = path.join('bot-data', 'state.json')
const API = `https://api.telegram.org/bot${BOT_TOKEN}`

function esc(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
}

function emptyState() {
  return {
    offset: 0,
    users: {},
    portfolio: [],
    subscribers: [],
    adminMode: null,
  }
}

function loadState() {
  try {
    const data = JSON.parse(fs.readFileSync(STATE_PATH, 'utf8'))
    return { ...emptyState(), ...data }
  } catch {
    return emptyState()
  }
}

function saveState(state) {
  fs.mkdirSync(path.dirname(STATE_PATH), { recursive: true })
  fs.writeFileSync(STATE_PATH, JSON.stringify(state, null, 2) + '\n')
}

async function tg(method, payload = {}) {
  try {
    const response = await fetch(`${API}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(20_000),
    })
    const data = await response.json()
    if (!data.ok) {
      console.error(`⚠️ ${method}: ${data.description}`)
      return null
    }
    console.log(`   -> ${method}: ok`)
    return data.result
  } catch (error) {
    console.error(`⚠️ ${method}: ${error.message}`)
    return null
  }
}

const keyboard = (rows) => JSON.stringify({ keyboard: rows, resize_keyboard: true })
const noKeyboard = () => JSON.stringify({ remove_keyboard: true })

const MAIN_KB = keyboard([
  ['🖼 Портфолио', '📝 Оставить заявку'],
  ['💬 Написать напрямую'],
])
const SERVICE_KB = keyboard([
  ['Моды и плагины Minecraft', 'Модели и анимации'],
  ['Telegram-боты и Mini App', 'Сайты и лендинги'],
  ['/cancel'],
])

const inlineMenu = () => JSON.stringify({
  inline_keyboard: [
    [{ text: '🚀 Открыть приложение', web_app: { url: WEBAPP_URL } }],
    [
      { text: '🖼 Портфолио', callback_data: 'portfolio' },
      { text: '📝 Заявка', callback_data: 'order' },
    ],
    [{ text: '💬 Написать лично', url: 'https://t.me/Kot039t' }],
  ],
})

const SERVICES = [
  'Моды и плагины Minecraft',
  'Модели и анимации',
  'Telegram-боты и Mini App',
  'Сайты и лендинги',
]
const NAV_COMMANDS = new Set([
  '/start', '/help', '/portfolio', '/order',
  '🖼 Портфолио', '📝 Оставить заявку', '💬 Написать напрямую', 'Информация',
])
const STEPS = ['name', 'contact', 'service', 'description', 'budget', 'deadline']
const STEP_QUESTION = {
  name: 'Как вас зовут?',
  contact: 'Как с вами связаться? Telegram, телефон или почта — как удобнее.',
  service: 'Что нужно сделать?',
  description: 'Опишите задачу пары предложениями.',
  budget: 'Какой бюджет? Можно написать «обсудим».',
  deadline: 'Какие сроки? Например: 2 недели.',
}

function newOrderId() {
  return 'ORD-' + Date.now().toString(36).toUpperCase()
}

async function sendCard(chatId, card) {
  const caption = `<b>${esc(card.title)}</b>\n${esc(card.description || '').slice(0, 900)}`
  if (card.type === 'photo' && card.file_id) {
    return tg('sendPhoto', { chat_id: chatId, photo: card.file_id, caption, parse_mode: 'HTML' })
  }
  if (card.type === 'video' && card.file_id) {
    return tg('sendVideo', { chat_id: chatId, video: card.file_id, caption, parse_mode: 'HTML' })
  }
  return tg('sendMessage', { chat_id: chatId, text: caption, parse_mode: 'HTML' })
}

async function showPortfolio(chatId, state) {
  if (!state.portfolio.length) {
    await tg('sendMessage', {
      chat_id: chatId,
      text: 'Пока нет карточек с работами. Загляните позже — скоро всё добавлю.',
      reply_markup: MAIN_KB,
    })
    return
  }
  await tg('sendMessage', {
    chat_id: chatId,
    text: `Мои работы — ${state.portfolio.length} шт. 👇`,
    reply_markup: MAIN_KB,
  })
  for (const card of state.portfolio) {
    await sendCard(chatId, card)
  }
}

async function startOrder(chatId, state, username = '') {
  state.users[chatId] = {
    step: 'name',
    order: {},
    username,
  }
  await tg('sendMessage', {
    chat_id: chatId,
    text: 'Отлично! Заполним заявку — это займёт минуту.\n\n' + STEP_QUESTION.name,
    reply_markup: keyboard([['/cancel']]),
  })
}

async function finishOrder(chatId, state) {
  const user = state.users[chatId]
  const order = user.order
  const id = newOrderId()
  const username = user.username ? `@${esc(user.username)}` : 'не указан'

  const text = [
    '🆕 <b>Новая заявка</b>',
    `<code>${id}</code> · ${new Date().toLocaleString('ru-RU', { dateStyle: 'short', timeStyle: 'short' })}`,
    '',
    `👤 <b>${esc(order.name || '—')}</b>`,
    `🆔 ID: <code>${chatId}</code>`,
    `📇 Контакт: ${esc(order.contact || '—')}`,
    `🧩 Что нужно: ${esc(order.service || '—')}`,
    `💰 Бюджет: ${esc(order.budget || '—')}`,
    `⏰ Сроки: ${esc(order.deadline || '—')}`,
    `💬 Telegram: ${username}`,
    '',
    `<i>${esc(order.description || '—')}</i>`,
  ].join('\n')

  await tg('sendMessage', { chat_id: ADMIN_ID, text, parse_mode: 'HTML' })
  await tg('sendMessage', {
    chat_id: chatId,
    text: `✅ Заявка <code>${id}</code> принята!\n\nЯ на связи и вернусь с вопросами. Если хотите ускорить — напишите сразу: https://t.me/Kot039t`,
    parse_mode: 'HTML',
    reply_markup: noKeyboard(),
  })

  delete state.users[chatId]
}

async function handleOrderStep(chatId, text, state) {
  const user = state.users[chatId]
  if (!user) return false

  if (text === '/cancel' || text === 'Отмена') {
    delete state.users[chatId]
    await tg('sendMessage', { chat_id: chatId, text: 'Заявка отменена.', reply_markup: MAIN_KB })
    return true
  }

  if (NAV_COMMANDS.has(text)) {
    delete state.users[chatId]
    return false
  }

  if (text.startsWith('/')) return true

  if (user.step === 'service' && !SERVICES.includes(text)) {
    await tg('sendMessage', {
      chat_id: chatId,
      text: 'Выберите тип работы кнопкой ниже 👇',
      reply_markup: SERVICE_KB,
    })
    return true
  }

  user.order[user.step] = text
  const index = STEPS.indexOf(user.step)
  const next = STEPS[index + 1]

  if (!next) {
    await finishOrder(chatId, state)
    return true
  }

  user.step = next
  await tg('sendMessage', {
    chat_id: chatId,
    text: STEP_QUESTION[next],
    reply_markup: next === 'service' ? SERVICE_KB : keyboard([['/cancel']]),
  })
  return true
}

async function adminText(chatId, text, state) {
  if (text.startsWith('/accept ')) {
    const parts = text.slice(8).trim().split(/\s+/)
    const target = Number(parts[0])
    const term = parts[1] || 'обсудим'
    const pay = parts.slice(2).join(' ') || 'обсудим'
    if (!target) {
      await tg('sendMessage', { chat_id: chatId, text: 'Формат: /accept ID_клиента срок оплата\nНапример: /accept 7451470948 2недели 50%_аванс' })
      return
    }
    await tg('sendMessage', {
      chat_id: target,
      text: [
        '✅ <b>Я принял ваш заказ</b>',
        '',
        `⏰ Срок: ${esc(term)}`,
        `💰 Оплата: ${esc(pay)}`,
        '',
        'Если нужно что-то уточнить — пишите сюда, я на связи.',
      ].join('\n'),
      parse_mode: 'HTML',
      reply_markup: inlineMenu(),
    })
    await tg('sendMessage', { chat_id: chatId, text: `Подтверждение отправлено клиенту ${target}.` })
    return
  }

  if (text.startsWith('/say ')) {
    const parts = text.slice(5).trim().split(/\s+/)
    const target = Number(parts[0])
    const body = parts.slice(1).join(' ')
    if (!target || !body) {
      await tg('sendMessage', { chat_id: chatId, text: 'Формат: /say ID_клиента текст сообщения' })
      return
    }
    const ok = await tg('sendMessage', { chat_id: target, text: body })
    await tg('sendMessage', { chat_id: chatId, text: ok ? 'Сообщение отправлено.' : 'Не удалось отправить — проверьте ID.' })
    return
  }

  if (text === '/stats') {
    await tg('sendMessage', {
      chat_id: chatId,
      text: `Подписчиков: ${state.subscribers.length}\nКарточек: ${state.portfolio.length}\nОжидают заявку: ${Object.keys(state.users).length}`,
    })
    return
  }
  if (text === '/cards') {
    const list = state.portfolio.map((c) => `${c.id} — ${c.title}`).join('\n') || '(пусто)'
    await tg('sendMessage', { chat_id: chatId, text: `Карточки:\n${list}` })
    return
  }
  if (text.startsWith('/delcard ')) {
    const id = text.slice(9).trim()
    const before = state.portfolio.length
    state.portfolio = state.portfolio.filter((c) => c.id !== id)
    await tg('sendMessage', {
      chat_id: chatId,
      text: state.portfolio.length < before ? `Карточка ${id} удалена.` : 'Карточка не найдена.',
    })
    return
  }
  if (text === '/add') {
    state.adminMode = 'add'
    await tg('sendMessage', {
      chat_id: chatId,
      text: 'Пришлите фото или видео работы.\n\nПервая строка подписи — название, остальные строки — описание. Можно просто текст без файла.',
      reply_markup: keyboard([['/cancel']]),
    })
    return
  }
  if (text === '/broadcast') {
    state.adminMode = 'broadcast'
    await tg('sendMessage', {
      chat_id: chatId,
      text: `Пришлите текст рассылки для ${state.subscribers.length} подписчиков.`,
      reply_markup: keyboard([['/cancel']]),
    })
    return
  }
}

async function handleAdminMode(chatId, msg, state) {
  const text = (msg.text || '').trim()

  if (text === '/cancel') {
    state.adminMode = null
    await tg('sendMessage', { chat_id: chatId, text: 'Отменено.', reply_markup: MAIN_KB })
    return true
  }

  if (state.adminMode === 'broadcast') {
    state.adminMode = null
    let sent = 0
    for (const id of state.subscribers) {
      const ok = await tg('sendMessage', { chat_id: Number(id), text })
      if (ok) sent++
      await new Promise((resolve) => setTimeout(resolve, 60))
    }
    await tg('sendMessage', { chat_id: chatId, text: `Рассылка отправлена: ${sent}`, reply_markup: MAIN_KB })
    return true
  }

  if (state.adminMode === 'add') {
    const isPhoto = Boolean(msg.photo?.length)
    const isVideo = Boolean(msg.video)
    if (!isPhoto && !isVideo && !text) return true

    const caption = (msg.caption || text || '').trim()
    const [titleLine, ...rest] = caption.split('\n')
    const card = {
      id: 'C' + Date.now().toString(36).toUpperCase(),
      type: isVideo ? 'video' : isPhoto ? 'photo' : 'text',
      file_id: isVideo ? msg.video.file_id : isPhoto ? msg.photo.at(-1).file_id : '',
      title: (titleLine || 'Моя работа').slice(0, 100),
      description: rest.join('\n').trim(),
    }
    state.portfolio.push(card)
    state.adminMode = null
    await tg('sendMessage', {
      chat_id: chatId,
      text: `✅ Карточка «${esc(card.title)}» добавлена.\n\nПосмотреть: /portfolio`,
      reply_markup: MAIN_KB,
    })
    return true
  }

  return false
}

async function handleWebAppData(msg, state) {
  const chatId = msg.chat.id
  let data
  try {
    data = JSON.parse(msg.data)
  } catch {
    await tg('sendMessage', { chat_id: chatId, text: 'Не удалось прочитать заявку. Попробуйте ещё раз.' })
    return
  }

  const id = newOrderId()
  const username = msg.from?.username ? `@${esc(msg.from.username)}` : 'не указан'
  const text = [
    '🆕 <b>Новая заявка из Mini App</b>',
    `<code>${id}</code> · ${new Date().toLocaleString('ru-RU', { dateStyle: 'short', timeStyle: 'short' })}`,
    '',
    `👤 <b>${esc(data.name || '—')}</b>`,
    `🆔 ID: <code>${chatId}</code>`,
    `📇 Контакт: ${esc(data.contact || '—')}`,
    `🧩 Что нужно: ${esc(data.service || '—')}`,
    `💰 Бюджет: ${esc(data.budget || '—')}`,
    `⏰ Сроки: ${esc(data.deadline || '—')}`,
    `💬 Telegram: ${username}`,
    '',
    `<i>${esc(data.description || '—')}</i>`,
  ].join('\n')

  await tg('sendMessage', { chat_id: ADMIN_ID, text, parse_mode: 'HTML' })
  await tg('sendMessage', {
    chat_id: chatId,
    text: `✅ Заявка <code>${id}</code> принята!\n\nЯ отвечу вам здесь, в этом боте. Обычно в течение рабочего дня — как только оценю срок и стоимость.`,
    parse_mode: 'HTML',
    reply_markup: inlineMenu(),
  })
}

async function handleMessage(msg, state) {
  const chatId = msg.chat.id
  const text = (msg.text || '').trim()
  const isAdmin = chatId === ADMIN_ID
  console.log(`📩 ${chatId}: ${text || '[медиа]'}`)

  if (!state.subscribers.includes(chatId)) state.subscribers.push(chatId)

  if (msg.data) {
    await handleWebAppData(msg, state)
    return
  }

  if (isAdmin && state.adminMode && (await handleAdminMode(chatId, msg, state))) return

  if (isAdmin) {
    await adminText(chatId, text, state)
    if (state.adminMode) return
  }

  if (await handleOrderStep(chatId, text, state)) return

  if (text === '/start' || text === 'Информация' || text === '/help') {
    await tg('sendMessage', {
      chat_id: chatId,
      text: [
        '👋 Привет! Это студия ФОРМА.',
        '',
        'Реализация ваших идей:',
        '• моды и плагины Minecraft',
        '• модели и анимации — отдельно',
        '• Telegram-боты и Mini App',
        '• сайты и лендинги',
        '',
        'Нажмите «Открыть приложение» — там красиво показаны работы и можно оставить заявку.',
        '',
        'Я сам отвечаю здесь, в боте: подтверждаю заказ, называю срок и оплату.',
      ].join('\n'),
      reply_markup: inlineMenu(),
    })
    return
  }

  if (text === '🖼 Портфолио' || text === '/portfolio') {
    await showPortfolio(chatId, state)
    return
  }

  if (text === '📝 Оставить заявку' || text === '/order') {
    await startOrder(chatId, state, msg.from?.username || '')
    return
  }

  if (text === '💬 Написать напрямую') {
    await tg('sendMessage', {
      chat_id: chatId,
      text: 'Пишите сюда: https://t.me/Kot039t — отвечу лично.',
      reply_markup: MAIN_KB,
    })
    return
  }

  await tg('sendMessage', {
    chat_id: chatId,
    text: 'Выберите действие в меню ниже 👇',
    reply_markup: MAIN_KB,
  })
}

async function handleCallback(cb, state) {
  await tg('answerCallbackQuery', { callback_query_id: cb.id })
  const chatId = cb.from.id
  if (!state.subscribers.includes(chatId)) state.subscribers.push(chatId)
  console.log(`🔘 callback ${chatId}: ${cb.data}`)

  if (cb.data === 'portfolio') await showPortfolio(chatId, state)
  else if (cb.data === 'order') await startOrder(chatId, state, cb.from.username || '')
  else if (cb.data === 'menu') {
    await tg('sendMessage', { chat_id: chatId, text: 'Меню 👇', reply_markup: inlineMenu() })
  }
}

async function main() {
  if (!BOT_TOKEN) throw new Error('BOT_TOKEN не задан')

  const state = loadState()
  const url = new URL(`${API}/getUpdates`)
  url.searchParams.set('offset', String(state.offset))
  url.searchParams.set('timeout', '10')
  url.searchParams.set('allowed_updates', JSON.stringify(['message', 'callback_query']))

  const response = await fetch(url, { signal: AbortSignal.timeout(20_000) })
  const data = await response.json()
  if (!data.ok) throw new Error(`getUpdates: ${data.description}`)

  let maxId = state.offset
  for (const update of data.result) {
    maxId = Math.max(maxId, update.update_id)
    try {
      if (update.message && !update.message.from?.is_bot) {
        await handleMessage(update.message, state)
      } else if (update.callback_query) {
        await handleCallback(update.callback_query, state)
      }
    } catch (error) {
      console.error('Ошибка обработки update:', error)
    }
  }

  state.offset = maxId + 1
  saveState(state)
  console.log(`Обработано обновлений: ${data.result.length}, offset: ${state.offset}`)
}

await main()
