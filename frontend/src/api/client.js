export function apiUrl(path, query = {}) {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (value !== '' && value != null) params.set(key, value)
  }
  return `/api/${path}${params.size ? `?${params}` : ''}`
}

export async function requestJson(url, signal) {
  const response = await fetch(url, { headers: { Accept: 'application/json' }, signal })
  const data = await response.json().catch(() => null)

  if (!response.ok) {
    throw new Error(typeof data?.error === 'string' ? data.error : `Request failed (HTTP ${response.status}).`)
  }
  if (!data || typeof data !== 'object') {
    throw new Error('The server returned an invalid API response.')
  }
  return data
}
