import { useCallback, useEffect, useRef, useState } from 'react'
import { getJson, getResult, postJson } from './api'

const POLL_MS = 30000

const STATUS_TEXT = {
  booked: 'Booked',
  checked_in: 'Checked in',
  in_progress: 'With the provider',
  done: 'Done',
  cancelled: 'Cancelled',
  no_show: 'No-show',
}

function clinicTime(iso) { return iso ? iso.slice(11, 16) : '' }
function messages(value) { return [].concat(value).join(' ') }

function Btn({ color = 'blue', busy, disabled, onClick, children, type = 'button' }) {
  const colors = {
    blue: 'bg-blue-700 hover:bg-blue-800',
    gray: 'bg-gray-500 hover:bg-gray-600',
    amber: 'bg-amber-600 hover:bg-amber-700',
  }
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled || busy}
      className={`${colors[color]} text-white px-4 py-2 rounded text-sm mr-2 disabled:opacity-60 ${busy ? 'cursor-wait' : 'cursor-pointer'}`}
    >
      {children}
    </button>
  )
}

function WalkInForm({ services, onAdded }) {
  const [serviceId, setServiceId] = useState('')
  const [providers, setProviders] = useState(null)
  const [providerId, setProviderId] = useState('')
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState('')
  const [fieldErrors, setFieldErrors] = useState({})

  useEffect(() => {
    if (!serviceId) return undefined
    let ignore = false
    getJson(`/api/providers/?service=${serviceId}`)
      .then((data) => { if (!ignore) setProviders(data) })
      .catch(() => { if (!ignore) setFormError('Could not load the providers.') })
    return () => { ignore = true }
  }, [serviceId])

  function chooseService(value) {
    setServiceId(value); setProviders(null); setProviderId(''); setFormError(''); setFieldErrors({})
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (submitting) return
    setSubmitting(true); setFormError(''); setFieldErrors({})
    try {
      const result = await postJson('/api/staff/walk-ins/', {
        provider: Number(providerId), service: Number(serviceId),
        patient_name: name.trim(), patient_phone: phone.trim(),
      })
      if (result.ok) {
        onAdded(result.body); setName(''); setPhone('')
      } else if (result.status === 400 && result.body) {
        const { detail, ...fields } = result.body
        setFieldErrors(fields)
        if (detail) setFormError(detail)
      } else if (result.status === 409) {
        setFormError(result.body?.detail || 'This walk-in cannot be added.')
      } else if (result.status === 403) {
        setFormError('You are not allowed to add walk-ins, or your session has ended.')
      } else {
        setFormError('Something went wrong. Please try again.')
      }
    } catch {
      setFormError('Cannot reach the server. Check your connection and try again.')
    } finally {
      setSubmitting(false)
    }
  }

  const ready = serviceId && providerId && name.trim() && phone.trim()
  const fieldCls = 'mt-1 block w-full border border-gray-300 rounded px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500'

  return (
    <form onSubmit={handleSubmit} className="border border-gray-200 rounded-lg p-4 mb-4 bg-gray-50">
      <h3 className="font-semibold mb-3">Add a walk-in</h3>

      <label className="block mb-3">
        Service
        <select className={fieldCls} value={serviceId} onChange={(e) => chooseService(e.target.value)}>
          <option value="">Choose a service</option>
          {services.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        {fieldErrors.service && <p className="text-red-600 text-sm mt-1">{messages(fieldErrors.service)}</p>}
      </label>

      {serviceId && (
        <label className="block mb-3">
          Provider
          <select className={fieldCls} value={providerId} onChange={(e) => setProviderId(e.target.value)} disabled={providers === null}>
            <option value="">{providers === null ? 'Loading...' : 'Choose a provider'}</option>
            {(providers || []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          {providers && providers.length === 0 && <p className="text-red-600 text-sm mt-1">No provider offers this service.</p>}
          {fieldErrors.provider && <p className="text-red-600 text-sm mt-1">{messages(fieldErrors.provider)}</p>}
        </label>
      )}

      <label className="block mb-3">
        Patient name
        <input className={fieldCls} value={name} onChange={(e) => setName(e.target.value)} maxLength={100} autoComplete="off" />
        {fieldErrors.patient_name && <p className="text-red-600 text-sm mt-1">{messages(fieldErrors.patient_name)}</p>}
      </label>

      <label className="block mb-3">
        Patient phone
        <input className={fieldCls} type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+235 66 12 34 56" maxLength={30} autoComplete="off" />
        {fieldErrors.patient_phone && <p className="text-red-600 text-sm mt-1">{messages(fieldErrors.patient_phone)}</p>}
      </label>

      {formError && <p className="text-red-600 text-sm mb-3">{formError}</p>}
      <Btn type="submit" busy={submitting} disabled={!ready}>
        {submitting ? 'Adding...' : 'Add to the queue'}
      </Btn>
    </form>
  )
}

function ReceptionScreen({ onSessionEnded }) {
  const [day, setDay] = useState('')
  const [list, setList] = useState(null)
  const [serverToday, setServerToday] = useState(null)
  const [updatedAt, setUpdatedAt] = useState(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState(null)
  const [busyCode, setBusyCode] = useState(null)
  const [services, setServices] = useState([])
  const [showWalkIn, setShowWalkIn] = useState(false)
  const requestRef = useRef(0)

  const load = useCallback(async (selectedDay) => {
    requestRef.current += 1
    const requestId = requestRef.current
    const url = selectedDay ? `/api/staff/bookings/?date=${encodeURIComponent(selectedDay)}` : '/api/staff/bookings/'
    try {
      const result = await getResult(url)
      if (requestId !== requestRef.current) return
      if (result.ok) {
        setList(result.body); setUpdatedAt(new Date()); setError('')
        if (!selectedDay) setServerToday(result.body.date)
      } else if (result.status === 401 || result.status === 403) {
        onSessionEnded()
      } else if (result.status === 400) {
        setError('That date is not valid.')
      } else {
        setError('Could not load the list. We will try again.')
      }
    } catch {
      if (requestId === requestRef.current) setError('Cannot reach the server. We will try again.')
    }
  }, [onSessionEnded])

  useEffect(() => { if (serverToday === null && day !== '') load('') }, [serverToday, day, load])
  useEffect(() => {
    load(day)
    const timer = setInterval(() => { if (!document.hidden) load(day) }, POLL_MS)
    return () => clearInterval(timer)
  }, [day, load])

  useEffect(() => {
    let ignore = false
    getJson('/api/services/').then((data) => { if (!ignore) setServices(data) }).catch(() => {})
    return () => { ignore = true }
  }, [])

  async function act(booking, action, doneText) {
    if (busyCode) return
    setBusyCode(booking.code); setNotice(null)
    try {
      const result = await postJson(`/api/staff/bookings/${encodeURIComponent(booking.code)}/${action}/`)
      if (result.ok) setNotice({ ok: true, text: `${booking.patient_name}: ${doneText}` })
      else if (result.status === 409) setNotice({ ok: false, text: result.body?.detail || 'This is not possible now.' })
      else if (result.status === 404) setNotice({ ok: false, text: 'This booking was not found.' })
      else if (result.status === 403) setNotice({ ok: false, text: 'You are not allowed to do this, or your session has ended.' })
      else if (result.status === 429) setNotice({ ok: false, text: 'Too many attempts. Please wait a moment.' })
      else setNotice({ ok: false, text: 'Something went wrong. Please try again.' })
      await load(day)
    } catch {
      setNotice({ ok: false, text: 'Cannot reach the server. Please try again.' })
    } finally {
      setBusyCode(null)
    }
  }

  function handleAdded(walkIn) {
    setNotice({ ok: true, text: `${walkIn.patient_name} was added to the queue. Code: ${walkIn.code}` })
    load(day)
  }

  function changeDay(value) { setNotice(null); setDay(value) }

  const shownDate = list ? list.date : day
  const known = list !== null && serverToday !== null
  const isToday = known && list.date === serverToday
  const isTodayOrPast = known && list.date <= serverToday

  return (
    <section>
      <h2 className="text-xl font-semibold mb-4">Reception</h2>

      <div className="flex flex-wrap items-center gap-2 mb-3">
        <label className="flex items-center gap-2 text-sm">
          Day
          <input
            type="date"
            value={shownDate}
            onChange={(e) => e.target.value && changeDay(e.target.value)}
            className="border border-gray-300 rounded px-2 py-1 text-sm"
          />
        </label>
        <Btn color="gray" onClick={() => changeDay('')}>Today</Btn>
        <Btn color="gray" onClick={() => load(day)}>Refresh</Btn>
      </div>

      {updatedAt && <p className="text-xs text-gray-500 mb-2">Last updated at {updatedAt.toLocaleTimeString()}</p>}
      {error && <p className="text-red-600 mb-2">{error}</p>}
      {notice && <p className={`mb-2 ${notice.ok ? 'text-green-700' : 'text-red-600'}`} aria-live="polite">{notice.text}</p>}

      <div className="mb-4">
        <Btn onClick={() => setShowWalkIn(!showWalkIn)}>
          {showWalkIn ? 'Hide the walk-in form' : 'Add a walk-in'}
        </Btn>
      </div>
      {showWalkIn && <WalkInForm services={services} onAdded={handleAdded} />}

      {list === null && !error && <p className="text-gray-500">Loading...</p>}
      {list && list.bookings.length === 0 && (
        <p className="text-gray-600">No bookings on {list.date}. Use the day box to look at another day.</p>
      )}
      {list && list.bookings.length > 0 && (
        <p className="text-sm text-gray-500 mb-3">
          {list.bookings.length} booking{list.bookings.length === 1 ? '' : 's'} on {list.date}. This list updates by itself every 30 seconds.
        </p>
      )}

      {list && list.bookings.map((b) => (
        <div key={b.code} className="border border-gray-300 rounded-lg p-3 mb-3">
          <div className="flex justify-between flex-wrap gap-2 mb-1">
            <strong className="text-sm">
              {b.is_walk_in ? `Walk-in, arrived ${clinicTime(b.checked_in_at)}` : clinicTime(b.start_at)}
            </strong>
            <span className="text-sm">{STATUS_TEXT[b.status] || b.status}</span>
          </div>
          <div className="text-sm mb-1">
            {b.patient_name}{' '}
            <a href={`tel:${b.patient_phone}`} className="text-blue-600">{b.patient_phone}</a>
          </div>
          <div className="text-xs text-gray-500 mb-2">{b.service} with {b.provider}. Code {b.code}</div>

          {b.status === 'booked' && isTodayOrPast && (
            <div className="flex flex-wrap gap-1">
              {isToday && (
                <Btn busy={busyCode === b.code} disabled={busyCode !== null} onClick={() => act(b, 'check-in', 'checked in.')}>
                  Check in
                </Btn>
              )}
              <Btn color="amber" busy={busyCode === b.code} disabled={busyCode !== null} onClick={() => act(b, 'no-show', 'marked as a no-show.')}>
                No-show
              </Btn>
            </div>
          )}
        </div>
      ))}
    </section>
  )
}

export default ReceptionScreen
