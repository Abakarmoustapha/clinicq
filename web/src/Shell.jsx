import { useEffect, useState } from 'react'
import { getResult, postJson, ensureCsrf } from './api'
import App from './App.jsx'
import ManageBooking from './ManageBooking.jsx'
import StaffApp from './StaffApp.jsx'
import AdminApp from './AdminApp.jsx'

function Shell() {
  // Auth state lives here so Shell can show/hide the Admin tab
  const [user, setUser] = useState(undefined) // undefined=loading, null=signed out, object=signed in
  const [authMessage, setAuthMessage] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [view, setView] = useState('book')

  // Check existing session on mount
  useEffect(() => {
    let ignore = false
    getResult('/api/auth/me/')
      .then((result) => {
        if (!ignore) setUser(result.ok ? result.body : null)
      })
      .catch(() => {
        if (!ignore) {
          setUser(null)
          setAuthMessage('Cannot reach the server. Check your connection and try again.')
        }
      })
    return () => { ignore = true }
  }, [])

  async function handleLogin(email, password) {
    if (submitting) return
    setSubmitting(true); setAuthMessage('')
    try {
      const result = await postJson('/api/auth/login/', { email, password })
      if (result.ok) {
        setUser(result.body)
      } else if (result.status === 401) {
        setAuthMessage('Wrong email or password.')
      } else if (result.status === 400) {
        setAuthMessage('Enter a valid email address and your password.')
      } else if (result.status === 429) {
        setAuthMessage('Too many attempts. Please wait a while and try again.')
      } else if (result.status === 403) {
        setAuthMessage('The request was refused. Reload the page and try again.')
      } else {
        setAuthMessage('Something went wrong. Please try again.')
      }
    } catch {
      setAuthMessage('Cannot reach the server. Check your connection and try again.')
    } finally {
      setSubmitting(false)
    }
  }

  async function handleLogout() {
    if (submitting) return
    setSubmitting(true); setAuthMessage('')
    try {
      const result = await postJson('/api/auth/logout/')
      if (result.ok) setUser(null)
      else setAuthMessage('Could not sign out. Please try again.')
    } catch {
      setAuthMessage('Cannot reach the server. Check your connection and try again.')
    } finally {
      setSubmitting(false)
    }
  }

  function handleSessionEnded() {
    setUser(null)
    setAuthMessage('Your session has ended. Please sign in again.')
    setView('staff')
  }

  const [lang, setLang] = useState(() => {
    // read the django_language cookie if already set
    const match = document.cookie.match(/(?:^|; )django_language=([^;]*)/)
    return match ? decodeURIComponent(match[1]) : 'en'
  })

  async function switchLang(code) {
    if (code === lang) return
    const fd = new FormData()
    fd.append('language', code)
    fd.append('next', '/')
    // ensureCsrf so the CSRF cookie exists before we POST
    await ensureCsrf()
    const token = document.cookie.match(/csrftoken=([^;]*)/)?.[1]
    const headers = {}
    if (token) headers['X-CSRFToken'] = decodeURIComponent(token)
    await fetch('/api/i18n/set-language/', { method: 'POST', headers, body: fd })
    setLang(code)
  }

  const isAdmin = user?.role === 'admin'

  const tabs = [
    { key: 'book', label: 'Book a visit' },
    { key: 'manage', label: 'My booking' },
    { key: 'staff', label: 'Staff' },
    ...(isAdmin ? [{ key: 'admin', label: 'Admin' }] : []),
  ]

  return (
    <>
      <nav className="max-w-3xl mx-auto px-4 pt-4 flex items-end justify-between border-b border-gray-200">
        <div className="flex gap-1">
          {tabs.map((t) => (
            <button
              key={t.key}
              onClick={() => setView(t.key)}
              className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px ${
                view === t.key
                  ? 'border-blue-700 text-blue-700'
                  : 'border-transparent text-gray-500 hover:text-gray-700'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className="flex gap-1 pb-1">
          {[['en', 'EN'], ['fr', 'FR'], ['ar', 'AR']].map(([code, label]) => (
            <button
              key={code}
              onClick={() => switchLang(code)}
              className={`px-2 py-1 text-xs rounded ${
                lang === code
                  ? 'bg-blue-700 text-white'
                  : 'text-gray-500 hover:text-gray-700'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </nav>

      <div hidden={view !== 'book'}><App /></div>
      <div hidden={view !== 'manage'}><ManageBooking /></div>

      {view === 'staff' && (
        <StaffApp
          user={user}
          message={authMessage}
          submitting={submitting}
          onLogin={handleLogin}
          onLogout={handleLogout}
          onSessionEnded={handleSessionEnded}
        />
      )}

      {view === 'admin' && isAdmin && <AdminApp />}
    </>
  )
}

export default Shell
