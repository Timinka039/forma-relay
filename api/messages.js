import { allowCors } from './_lib.js'
import { messagesRequest } from './core.js'

export default async function handler(req, res) {
  if (allowCors(req, res)) return
  const result = await messagesRequest(req.method, req.body || {}, req.headers['x-admin-password'])
  return res.status(result.status).json(result.data)
}
