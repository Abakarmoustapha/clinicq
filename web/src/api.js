function getCookie(name) {
  const parts = document.cookie ? document.cookie.split('; ') : []
  for (const part of parts) {
    const index = part.indexOf('=')
    if (part.slice(0, index) === name) {
      return decodeURIComponent(part.slice(index + 1))
    }
  }
  return null
}

async function readBody(response) {
  try {
    return await response.json()
  } catch {
    return null
  }
}

// Asks the server to set the CSRF cookie, once, before the first change.
let csrfRequest = null
export function ensureCsrf() {
  if (getCookie('csrftoken')) return Promise.resolve()
  if (!csrfRequest) {
    csrfRequest = fetch('/api/auth/csrf/')
      .then(() => undefined)
      .finally(() => {
        csrfRequest = null
      })
  }
  return csrfRequest
}

export function getLang() {
  return localStorage.getItem('lang') || 'en'
}

export function setLang(code) {
  localStorage.setItem('lang', code)
}

function langHeaders() {
  return { 'Accept-Language': getLang() }
}

export async function getJson(url) {
  const response = await fetch(url, { headers: langHeaders() })
  if (!response.ok) {
    throw new Error('The server answered ' + response.status)
  }
  return response.json()
}

export async function getResult(url) {
  const response = await fetch(url, { headers: langHeaders() })
  return { ok: response.ok, status: response.status, body: await readBody(response) }
}

async function mutate(method, url, data) {
  await ensureCsrf()
  const headers = { 'Content-Type': 'application/json', ...langHeaders() }
  const token = getCookie('csrftoken')
  if (token) headers['X-CSRFToken'] = token
  const response = await fetch(url, {
    method,
    headers,
    body: data !== undefined ? JSON.stringify(data) : undefined,
  })
  return { ok: response.ok, status: response.status, body: await readBody(response) }
}

export async function postJson(url, data) { return mutate('POST', url, data ?? {}) }
export async function patchJson(url, data) { return mutate('PATCH', url, data) }
export async function deleteJson(url) { return mutate('DELETE', url) }