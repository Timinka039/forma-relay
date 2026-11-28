import { ordersRequest } from '../../api/core.js'

const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type, x-admin-password',
  'Access-Control-Allow-Methods': 'GET, POST, PATCH, OPTIONS',
  'Content-Type': 'application/json',
}

export const handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers, body: '' }
  }

  let body = {}
  try {
    body = JSON.parse(event.body || '{}')
  } catch {
    body = {}
  }

  const password =
    event.headers?.['x-admin-password'] || event.headers?.['X-Admin-Password'] || ''
  const result = await ordersRequest(event.httpMethod, body, password)
  return {
    statusCode: result.status,
    headers,
    body: JSON.stringify(result.data),
  }
}
