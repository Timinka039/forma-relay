import {
  allowCors,
  checkAdmin,
  readRepoFile,
  writeRepoFile,
  telegram,
  newId,
} from './_lib.js'

const FILE = 'data/orders.json'
const ADMIN_ID = Number(process.env.ADMIN_CHAT_ID || 7451470948)

const textValue = (value, max = 4000) =>
  typeof value === 'string' ? value.trim().slice(0, max) : ''

export default async function handler(req, res) {
  if (allowCors(req, res)) return

  try {
    if (req.method === 'POST') {
      const body = req.body || {}
      const name = textValue(body.name, 80)
      const contact = textValue(body.contact, 200)
      const service = textValue(body.service, 80)
      const description = textValue(body.description, 4000)
      if (name.length < 2 || contact.length < 3 || !service || description.length < 10) {
        return res.status(400).json({ error: 'Заполните имя, контакт, услугу и описание' })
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

      const orders = await readRepoFile(FILE, [])
      orders.unshift(order)
      await writeRepoFile(FILE, orders, `Новая заявка ${order.id}`)

      const notification = [
        '🆕 <b>Новая заявка</b>',
        `<code>${order.id}</code> · ${order.source === 'miniapp' ? 'из Mini App' : 'с сайта'}`,
        '',
        `👤 ${name}`,
        `📇 ${contact}`,
        `🧩 ${service}`,
        `💰 ${order.budget}`,
        `⏰ ${order.deadline}`,
        `🆔 chat: ${order.telegramId || '—'}`,
        '',
        description,
      ].join('\n')
      await telegram('sendMessage', {
        chat_id: ADMIN_ID,
        text: notification,
        parse_mode: 'HTML',
      })

      if (order.telegramId) {
        await telegram('sendMessage', {
          chat_id: order.telegramId,
          text: `✅ Заявка <code>${order.id}</code> принята! Отвечу вам здесь, в боте.`,
          parse_mode: 'HTML',
        })
      }

      return res.status(201).json({ ok: true, order })
    }

    if (req.method === 'GET') {
      if (!checkAdmin(req, res)) return
      const orders = await readRepoFile(FILE, [])
      return res.status(200).json({ orders })
    }

    if (req.method === 'PATCH') {
      if (!checkAdmin(req, res)) return
      const { id, status } = req.body || {}
      const orders = await readRepoFile(FILE, [])
      const order = orders.find((item) => item.id === id)
      if (!order) return res.status(404).json({ error: 'Заявка не найдена' })

      order.status = ['new', 'accepted', 'done', 'rejected'].includes(status)
        ? status
        : 'new'
      await writeRepoFile(FILE, orders, `Статус заявки ${id}: ${order.status}`)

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

      return res.status(200).json({ ok: true, order })
    }

    return res.status(405).json({ error: 'Метод не поддерживается' })
  } catch (error) {
    return res.status(500).json({ error: error.message })
  }
}
