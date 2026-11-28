import { allowCors, checkAdmin, readRepoFile, writeRepoFile, telegram } from './_lib.js'

const ORDERS_FILE = 'data/orders.json'
const MESSAGES_FILE = 'data/messages.json'

export default async function handler(req, res) {
  if (allowCors(req, res)) return
  if (!checkAdmin(req, res)) return

  try {
    if (req.method === 'GET') {
      const messages = await readRepoFile(MESSAGES_FILE, [])
      return res.status(200).json({ messages })
    }

    if (req.method === 'POST') {
      const chatId = Number((req.body || {}).chatId)
      const text = typeof (req.body || {}).text === 'string' ? req.body.text.trim() : ''
      if (!chatId || !text) {
        return res.status(400).json({ error: 'Укажите ID пользователя и текст' })
      }

      const result = await telegram('sendMessage', { chat_id: chatId, text })
      if (!result?.ok) {
        return res.status(502).json({ error: 'Бот не смог отправить сообщение' })
      }

      const messages = await readRepoFile(MESSAGES_FILE, [])
      messages.unshift({
        id: 'MSG-' + Date.now().toString(36).toUpperCase(),
        createdAt: new Date().toISOString(),
        chatId,
        text,
      })
      await writeRepoFile(MESSAGES_FILE, messages.slice(0, 200), 'Новое сообщение от администратора')

      const orders = await readRepoFile(ORDERS_FILE, [])
      const order = orders.find((item) => item.telegramId === chatId)
      if (order) order.lastMessageAt = new Date().toISOString()
      await writeRepoFile(ORDERS_FILE, orders, 'Обновлено сообщение по заявке')

      return res.status(200).json({ ok: true, result })
    }

    return res.status(405).json({ error: 'Метод не поддерживается' })
  } catch (error) {
    return res.status(500).json({ error: error.message })
  }
}
