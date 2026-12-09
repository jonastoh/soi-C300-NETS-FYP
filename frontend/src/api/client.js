export function apiUrl(path, query = {}) {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (value !== '' && value != null) params.set(key, value)
  }
  return `/api/${path}${params.size ? `?${params}` : ''}`
}

async function httpError(response) {
  const data = await response.json().catch(() => null)
  const error = new Error(typeof data?.error === 'string' ? data.error : `Request failed (HTTP ${response.status}).`)
  error.code = data?.code
  return error
}

export async function requestJson(url, { signal, method = 'GET', body } = {}) {
  const headers = { Accept: 'application/json' }
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  const response = await fetch(url, { headers, signal, method, body: JSON.stringify(body) })
  if (!response.ok) throw await httpError(response)
  const data = await response.json().catch(() => null)
  if (!data || typeof data !== 'object') {
    throw new Error('The server returned an invalid API response.')
  }
  return data
}

export async function requestPdf(url, signal) {
  const response = await fetch(url, { headers: { Accept: 'application/pdf' }, signal })
  if (!response.ok) throw await httpError(response)
  if (response.headers.get('content-type')?.split(';')[0] !== 'application/pdf') {
    throw new Error('The server returned an invalid PDF response.')
  }
  return response.blob()
}
