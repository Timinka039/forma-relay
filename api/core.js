import { readRepoFile, writeRepoFile, telegram, newId } from './_lib.js'

const ORDERS_FILE = 'data/orders.json'
const MESSAGES_FILE = 'data/messages.json'
const ADMIN_ID = Number(process.env.ADMIN_CHAT_ID || 7451470948)

const textValue = (value, max = 4000) =>
  typeof value === 'string' ? value.trim().slice(0, max) : ''

// Пароль кабинета. Можно задать в настройках Netlify (ADMIN_PASSWORD),
// но если переменная не добавлена — работает запасной пароль.
const FALLBACK_ADMIN_PASSWORD = 'forma2026'

export function isAdmin(password) {
  const expected = process.env.ADMIN_PASSWORD || FALLBACK_ADMIN_PASSWORD
  return Boolean(password && password === expected)
}

export async function ordersRequest(method, body = {}, password) {
  try {
    if (method === 'POST') {
      const name = textValue(body.name, 80)
      const contact = textValue(body.contact, 200)
      const service = textValue(body.service, 80)
      const description = textValue(body.description, 4000)
      if (name.length < 2 || contact.length < 3 || !service || description.length < 10) {
        return { status: 400, data: { error: 'Заполните имя, контакт, услугу и описание' } }
      }

      const order = {
        id: newId(),
        createdAt: new Date().toISOString(),
        name,
        contact,
        email: textValue(body.email, 200),
        telegramId: body.telegramId ? Number(body.telegramId) : null,
        username: textValue(body.username, 100),
        service,
        budget: textValue(body.budget, 60) || 'обсудим',
        deadline: textValue(body.deadline, 60) || 'обсудим',
        description,
        source: body.source === 'miniapp' ? 'miniapp' : 'site',
        status: 'new',
      }

      const orders = await readRepoFile(ORDERS_FILE, [])
      orders.unshift(order)
      await writeRepoFile(ORDERS_FILE, orders, `Новая заявка ${order.id}`)

      await telegram('sendMessage', {
        chat_id: ADMIN_ID,
        text: [
          '🆕 <b>Новая заявка</b>',
          `<code>${order.id}</code> · ${order.source === 'miniapp' ? 'из Mini App' : 'с сайта'}`,
          '',
          `👤 ${name}`,
          `📇 ${contact}`,
          `🧩 ${service}`,
          `💰 ${order.budget}`,
          `⏰ ${order.deadline}`,
          `🆔 ${order.telegramId || '—'}`,
          '',
          description,
        ].join('\n'),
        parse_mode: 'HTML',
      })

      if (order.telegramId) {
        await telegram('sendMessage', {
          chat_id: order.telegramId,
          text: `✅ Заявка <code>${order.id}</code> принята! Отвечу вам здесь, в боте.`,
          parse_mode: 'HTML',
        })
      }

      return { status: 201, data: { ok: true, order } }
    }

    if (method === 'GET') {
      if (!isAdmin(password)) return { status: 401, data: { error: 'Неверный пароль' } }
      return { status: 200, data: { orders: await readRepoFile(ORDERS_FILE, []) } }
    }

    if (method === 'PATCH') {
      if (!isAdmin(password)) return { status: 401, data: { error: 'Неверный пароль' } }
      const { id, status } = body
      const orders = await readRepoFile(ORDERS_FILE, [])
      const order = orders.find((item) => item.id === id)
      if (!order) return { status: 404, data: { error: 'Заявка не найдена' } }

      order.status = ['new', 'accepted', 'done', 'rejected'].includes(status) ? status : 'new'
      await writeRepoFile(ORDERS_FILE, orders, `Статус заявки ${id}: ${order.status}`)

      if (order.status === 'accepted' && order.telegramId) {
        await telegram('sendMessage', {
          chat_id: order.telegramId,
          text: [
            '✅ <b>Ваша заявка принята</b>',
            '',
            `Срок: ${order.deadline}`,
            'Я на связи — напишу вам здесь, в боте.',
          ].join('\n'),
          parse_mode: 'HTML',
        })
      }
      return { status: 200, data: { ok: true, order } }
    }

    return { status: 405, data: { error: 'Метод не поддерживается' } }
  } catch (error) {
    return { status: 500, data: { error: error.message } }
  }
}

export async function messagesRequest(method, body = {}, password) {
  if (!isAdmin(password)) return { status: 401, data: { error: 'Неверный пароль' } }

  try {
    if (method === 'GET') {
      return { status: 200, data: { messages: await readRepoFile(MESSAGES_FILE, []) } }
    }

    if (method === 'POST') {
      const chatId = Number(body.chatId)
      const text = typeof body.text === 'string' ? body.text.trim() : ''
      if (!chatId || !text) {
        return { status: 400, data: { error: 'Укажите ID пользователя и текст' } }
      }

      const result = await telegram('sendMessage', { chat_id: chatId, text })
      if (!result?.ok) {
        return { status: 502, data: { error: 'Бот не смог отправить сообщение' } }
      }

      const messages = await readRepoFile(MESSAGES_FILE, [])
      messages.unshift({
        id: 'MSG-' + Date.now().toString(36).toUpperCase(),
        createdAt: new Date().toISOString(),
        chatId,
        text,
      })
      await writeRepoFile(MESSAGES_FILE, messages.slice(0, 200), 'Новое сообщение от администратора')

      return { status: 200, data: { ok: true } }
    }

    return { status: 405, data: { error: 'Метод не поддерживается' } }
  } catch (error) {
    return { status: 500, data: { error: error.message } }
  }
}
