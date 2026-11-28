import { useCallback } from 'react'
import { postJson } from './api'
import ProviderScreen from './ProviderScreen.jsx'
import ReceptionScreen from './ReceptionScreen.jsx'

const ROLE_TEXT = {
  admin: 'Administrator',
  receptionist: 'Receptionist',
  provider: 'Provider',
}

// StaffApp receives auth state from Shell so Shell can react to role changes.
function StaffApp({ user, message, submitting, onLogin, onLogout, onSessionEnded }) {
  const handleSessionEnded = useCallback(() => onSessionEnded(), [onSessionEnded])

  if (user === undefined) {
    return (
      <main className="max-w-3xl mx-auto px-4 py-8">
        <h1 className="text-3xl font-bold mb-6">ClinicQ</h1>
        <p className="text-gray-500">Loading...</p>
      </main>
    )
  }

  if (user) {
    const isFrontDesk = user.role === 'admin' || user.role === 'receptionist'
    return (
      <main className="max-w-3xl mx-auto px-4 py-8 text-left">
        <h1 className="text-3xl font-bold mb-4">ClinicQ</h1>
        <div className="flex justify-between items-center flex-wrap gap-2 mb-4">
          <p className="text-sm text-gray-600">
            Signed in as <strong>{user.email}</strong> ({ROLE_TEXT[user.role] || user.role})
          </p>
          <button
            className="bg-gray-500 text-white px-4 py-2 rounded text-sm hover:bg-gray-600 disabled:opacity-60"
            onClick={onLogout}
            disabled={submitting}
          >
            {submitting ? 'Signing out...' : 'Sign out'}
          </button>
        </div>
        {message && <p className="text-red-600 text-sm mb-4">{message}</p>}

        {isFrontDesk && <ReceptionScreen onSessionEnded={handleSessionEnded} />}
        {user.role === 'provider' && <ProviderScreen onSessionEnded={handleSessionEnded} />}
      </main>
    )
  }

  // Signed out — show login form
  return <LoginForm message={message} submitting={submitting} onLogin={onLogin} />
}

function LoginForm({ message, submitting, onLogin }) {
  function handleSubmit(event) {
    event.preventDefault()
    const fd = new FormData(event.currentTarget)
    onLogin(fd.get('email').trim(), fd.get('password'))
  }

  const inputCls = 'mt-1 block w-full border border-gray-300 rounded px-3 py-2 text-base focus:outline-none focus:ring-2 focus:ring-blue-500'

  return (
    <main className="max-w-lg mx-auto px-4 py-8 text-left">
      <h1 className="text-3xl font-bold mb-6">ClinicQ</h1>
      <h2 className="text-xl font-semibold mb-4">Staff sign in</h2>
      <form onSubmit={handleSubmit} className="max-w-sm">
        <label className="block mb-4">
          Email
          <input className={inputCls} type="email" name="email" required autoComplete="username" />
        </label>
        <label className="block mb-4">
          Password
          <input className={inputCls} type="password" name="password" required maxLength={128} autoComplete="current-password" />
        </label>
        {message && <p className="text-red-600 text-sm mb-3">{message}</p>}
        <button
          type="submit"
          disabled={submitting}
          className="bg-blue-700 text-white px-5 py-2 rounded hover:bg-blue-800 disabled:opacity-60 disabled:cursor-wait"
        >
          {submitting ? 'Signing in...' : 'Sign in'}
        </button>
      </form>
    </main>
  )
}

export default StaffApp
