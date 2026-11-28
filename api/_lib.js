const REPO = 'Timinka039/forma-relay'
const BRANCH = 'main'

const ghHeaders = () => ({
  Authorization: `Bearer ${process.env.GH_TOKEN || process.env.GITHUB_TOKEN}`,
  Accept: 'application/vnd.github+json',
  'Content-Type': 'application/json',
})

export function allowCors(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-admin-password')
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, OPTIONS')
  if (req.method === 'OPTIONS') {
    res.status(204).end()
    return true
  }
  return false
}

export function checkAdmin(req, res) {
  const password = req.headers['x-admin-password']
  if (!process.env.ADMIN_PASSWORD || password !== process.env.ADMIN_PASSWORD) {
    res.status(401).json({ error: 'Неверный пароль' })
    return false
  }
  return true
}

export async function readRepoFile(file, fallback) {
  try {
    const response = await fetch(
      `https://api.github.com/repos/${REPO}/contents/${file}?ref=${BRANCH}`,
      { headers: ghHeaders() },
    )
    if (!response.ok) return fallback
    const data = await response.json()
    return JSON.parse(Buffer.from(data.content, 'base64').toString('utf8'))
  } catch {
    return fallback
  }
}

export async function writeRepoFile(file, content, message) {
  let sha
  try {
    const current = await fetch(
      `https://api.github.com/repos/${REPO}/contents/${file}?ref=${BRANCH}`,
      { headers: ghHeaders() },
    )
    if (current.ok) sha = (await current.json()).sha
  } catch {
    sha = undefined
  }

  const response = await fetch(`https://api.github.com/repos/${REPO}/contents/${file}`, {
    method: 'PUT',
    headers: ghHeaders(),
    body: JSON.stringify({
      message,
      content: Buffer.from(JSON.stringify(content, null, 2)).toString('base64'),
      branch: BRANCH,
      ...(sha ? { sha } : {}),
    }),
  })
  if (!response.ok) {
    const text = await response.text()
    throw new Error(`Не удалось сохранить данные: ${response.status} ${text.slice(0, 120)}`)
  }
}

export async function telegram(method, payload) {
  try {
    const response = await fetch(
      `https://api.telegram.org/bot${process.env.BOT_TOKEN}/${method}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
    )
    return await response.json()
  } catch (error) {
    return { ok: false, error: error.message }
  }
}

export function newId() {
  return 'ORD-' + Math.random().toString(36).slice(2, 8).toUpperCase()
}
