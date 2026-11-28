import { useCallback, useEffect, useRef, useState } from 'react'
import { getResult, postJson } from './api'

const POLL_MS = 15000

function clinicTime(iso) { return iso ? iso.slice(11, 16) : '' }

function Btn({ color = 'blue', busy, disabled, onClick, children }) {
  const colors = {
    blue: 'bg-blue-700 hover:bg-blue-800',
    gray: 'bg-gray-500 hover:bg-gray-600',
    green: 'bg-green-700 hover:bg-green-800',
  }
  return (
    <button
      onClick={onClick}
      disabled={disabled || busy}
      className={`${colors[color]} text-white px-4 py-2 rounded text-sm mr-2 disabled:opacity-60 ${busy ? 'cursor-wait' : 'cursor-pointer'}`}
    >
      {children}
    </button>
  )
}

function ProviderScreen({ onSessionEnded }) {
  const [queue, setQueue] = useState(null)
  const [updatedAt, setUpdatedAt] = useState(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState(null)
  const [busy, setBusy] = useState(false)
  const [confirmDone, setConfirmDone] = useState(false)
  const requestRef = useRef(0)

  const load = useCallback(async () => {
    requestRef.current += 1
    const requestId = requestRef.current
    try {
      const result = await getResult('/api/staff/queue/')
      if (requestId !== requestRef.current) return
      if (result.ok) { setQueue(result.body); setUpdatedAt(new Date()); setError('') }
      else if (result.status === 401 || result.status === 403) onSessionEnded()
      else if (result.status === 409) setError((result.body?.detail || 'This account is not linked to a provider.') + ' Ask an administrator to link your account to a provider.')
      else setError('Could not load the queue. We will try again.')
    } catch {
      if (requestId === requestRef.current) setError('Cannot reach the server. We will try again.')
    }
  }, [onSessionEnded])

  useEffect(() => {
    load()
    const timer = setInterval(() => { if (!document.hidden) load() }, POLL_MS)
    function loadWhenVisible() { if (!document.hidden) load() }
    document.addEventListener('visibilitychange', loadWhenVisible)
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', loadWhenVisible) }
  }, [load])

  function explain(result, fallback) {
    if (result.status === 409) return result.body?.detail || fallback
    if (result.status === 404) return 'This booking was not found.'
    if (result.status === 403) return 'You are not allowed to do this, or your session has ended.'
    if (result.status === 429) return 'Too many attempts. Please wait a moment.'
    return 'Something went wrong. Please try again.'
  }

  async function callNext() {
    if (busy) return
    setBusy(true); setNotice(null); setConfirmDone(false)
    try {
      const result = await postJson('/api/staff/queue/call-next/')
      if (result.ok) setNotice({ ok: true, text: `Called ${result.body.patient_name}.` })
      else setNotice({ ok: false, text: explain(result, 'This is not possible now.') })
      await load()
    } catch {
      setNotice({ ok: false, text: 'Cannot reach the server. Please try again.' })
    } finally {
      setBusy(false)
    }
  }

  async function finishCurrent() {
    if (busy || !queue || !queue.in_progress) return
    const patient = queue.in_progress
    setBusy(true); setNotice(null)
    try {
      const result = await postJson(`/api/staff/bookings/${encodeURIComponent(patient.code)}/done/`)
      if (result.ok) setNotice({ ok: true, text: `${patient.patient_name}: consultation finished.` })
      else setNotice({ ok: false, text: explain(result, 'This is not possible now.') })
      setConfirmDone(false)
      await load()
    } catch {
      setNotice({ ok: false, text: 'Cannot reach the server. Please try again.' })
    } finally {
      setBusy(false)
    }
  }

  const inRoom = queue ? queue.in_progress : null
  const waiting = queue ? queue.waiting : []
  const canCallNext = !busy && queue !== null && !inRoom && waiting.length > 0

  return (
    <section>
      <h2 className="text-xl font-semibold mb-4">{queue ? `Queue of ${queue.provider}` : 'Your queue'}</h2>

      <div className="flex items-center gap-3 mb-4">
        <Btn color="gray" onClick={load}>Refresh</Btn>
        {updatedAt && (
          <span className="text-xs text-gray-500">
            Last updated at {updatedAt.toLocaleTimeString()}. Updates by itself every 15 seconds.
          </span>
        )}
      </div>

      {error && <p className="text-red-600 mb-3">{error}</p>}
      {notice && <p className={`mb-3 ${notice.ok ? 'text-green-700' : 'text-red-600'}`} aria-live="polite">{notice.text}</p>}
      {queue === null && !error && <p className="text-gray-500">Loading...</p>}

      {queue && (
        <>
          <h3 className="font-semibold mb-2">With you now</h3>
          {inRoom ? (
            <div className="border-2 border-green-600 bg-green-50 rounded-lg p-4 mb-4">
              <div className="font-bold mb-1">
                {inRoom.patient_name}{' '}
                <a href={`tel:${inRoom.patient_phone}`} className="text-blue-600 font-normal">{inRoom.patient_phone}</a>
              </div>
              <div className="text-xs text-gray-500 mb-3">
                {inRoom.service}. Arrived {clinicTime(inRoom.checked_in_at)}. Code {inRoom.code}
              </div>
              {!confirmDone && (
                <Btn color="green" busy={busy} onClick={() => setConfirmDone(true)}>Done</Btn>
              )}
              {confirmDone && (
                <div>
                  <p className="font-bold text-sm mb-2">Finish this consultation? This cannot be undone.</p>
                  <Btn color="green" busy={busy} onClick={finishCurrent}>{busy ? 'Saving...' : 'Yes, it is done'}</Btn>
                  <Btn color="gray" disabled={busy} onClick={() => setConfirmDone(false)}>No, go back</Btn>
                </div>
              )}
            </div>
          ) : (
            <p className="text-gray-500 mb-4">Nobody is with you now.</p>
          )}

          <div className="flex items-center gap-3 mb-4">
            <button
              disabled={!canCallNext}
              onClick={callNext}
              className={`bg-blue-700 text-white px-4 py-2 rounded text-sm ${canCallNext ? 'hover:bg-blue-800 cursor-pointer' : 'opacity-50 cursor-not-allowed'}`}
            >
              Call next patient
            </button>
            {inRoom && <span className="text-sm text-gray-500">Finish the current patient first.</span>}
            {!inRoom && waiting.length === 0 && <span className="text-sm text-gray-500">No patients are waiting.</span>}
          </div>

          <h3 className="font-semibold mb-2">Waiting ({waiting.length}), in order of arrival</h3>
          {waiting.length === 0 && <p className="text-gray-500">The waiting list is empty.</p>}
          {waiting.map((p) => (
            <div key={p.code} className="border border-gray-300 rounded-lg p-3 mb-3">
              <div className="flex justify-between flex-wrap gap-2 mb-1">
                <strong className="text-sm">{p.position}. {p.patient_name}</strong>
                <span className="text-sm text-gray-500">Arrived {clinicTime(p.checked_in_at)}{p.is_walk_in ? ', walk-in' : ''}</span>
              </div>
              <div className="text-sm mb-1">
                <a href={`tel:${p.patient_phone}`} className="text-blue-600">{p.patient_phone}</a>
              </div>
              <div className="text-xs text-gray-500">{p.service}. Code {p.code}</div>
            </div>
          ))}
        </>
      )}
    </section>
  )
}

export default ProviderScreen
