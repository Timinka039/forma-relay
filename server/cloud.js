import express from 'express'
import path from 'node:path'
import { ordersRequest, messagesRequest } from '../api/core.js'

const app = express()

app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-admin-password')
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, OPTIONS')
  if (req.method === 'OPTIONS') return res.sendStatus(204)
  next()
})
app.use(express.json({ limit: '512kb' }))

const send = (res, result) => res.status(result.status).json(result.data)

app.all('/api/orders', async (req, res) => {
  const password = req.get('x-admin-password') || ''
  send(res, await ordersRequest(req.method, req.body || {}, password))
})

app.all('/api/messages', async (req, res) => {
  const password = req.get('x-admin-password') || ''
  send(res, await messagesRequest(req.method, req.body || {}, password))
})

app.get('/api/health', (_req, res) => res.json({ ok: true }))

app.use(express.static(path.join(process.cwd(), 'docs')))

const port = Number(process.env.PORT || 3000)
app.listen(port, '0.0.0.0', () => console.log('Forma API on port', port))
