import { useEffect, useState } from 'react'
import { getResult, postJson } from './api'

const POLL_MS = 30000
const LIVE_STATUSES = ['checked_in', 'in_progress']

const STATUS_TEXT = {
  booked: 'Booked',
  checked_in: 'Checked in, waiting to be called',
  in_progress: 'With the provider now',
  done: 'Done',
  cancelled: 'Cancelled',
  no_show: 'Marked as a no-show',
}

function clinicDate(iso) { return iso.slice(0, 10) }
function clinicTime(iso) { return iso.slice(11, 16) }

function ManageBooking() {
  const [code, setCode] = useState('')
  const [booking, setBooking] = useState(null)
  const [message, setMessage] = useState('')
  const [looking, setLooking] = useState(false)
  const [phone, setPhone] = useState('')
  const [phoneError, setPhoneError] = useState('')
  const [confirming, setConfirming] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const [cancelMessage, setCancelMessage] = useState('')
  const [liveNote, setLiveNote] = useState('')

  const bookingCode = booking ? booking.code : null
  const isLive = booking ? LIVE_STATUSES.includes(booking.status) : false

  useEffect(() => {
    if (!bookingCode || !isLive) return undefined
    let stopped = false

    async function refresh() {
      if (document.hidden) return
      try {
        const result = await getResult(`/api/bookings/${encodeURIComponent(bookingCode)}/queue/`)
        if (stopped) return
        if (result.ok) { setBooking(result.body); setLiveNote('') }
        else if (result.status === 429) setLiveNote('Updates are paused for a while. Please try again later.')
        else setLiveNote('Could not refresh. We will try again.')
      } catch {
        if (!stopped) setLiveNote('No connection. We will try again.')
      }
    }

    function refreshWhenVisible() { if (!document.hidden) refresh() }
    const timer = setInterval(refresh, POLL_MS)
    document.addEventListener('visibilitychange', refreshWhenVisible)
    return () => {
      stopped = true
      clearInterval(timer)
      document.removeEventListener('visibilitychange', refreshWhenVisible)
    }
  }, [bookingCode, isLive])

  function resetCancel() { setPhone(''); setPhoneError(''); setConfirming(false); setCancelMessage('') }

  async function handleLookup(event) {
    event.preventDefault()
    const clean = code.trim().toUpperCase()
    if (!clean || looking) return
    setLooking(true); setMessage(''); setLiveNote(''); setBooking(null); resetCancel()
    try {
      const result = await getResult(`/api/bookings/${encodeURIComponent(clean)}/queue/`)
      if (result.ok) setBooking(result.body)
      else if (result.status === 404) setMessage('No booking found with this code. Check the code and try again.')
      else if (result.status === 429) setMessage('Too many attempts. Please wait a while and try again.')
      else setMessage('Something went wrong. Please try again.')
    } catch {
      setMessage('Cannot reach the server. Check your connection and try again.')
    } finally {
      setLooking(false)
    }
  }

  function askToConfirm() {
    setPhoneError(''); setCancelMessage('')
    if (!phone.trim()) { setPhoneError('Enter the phone number you used when you booked.'); return }
    setConfirming(true)
  }

  async function handleCancel() {
    if (cancelling) return
    setCancelling(true); setPhoneError(''); setCancelMessage('')
    try {
      const result = await postJson(`/api/bookings/${encodeURIComponent(booking.code)}/cancel/`, { patient_phone: phone.trim() })
      if (result.ok) {
        setBooking({ ...booking, ...result.body, position: null, people_ahead: null, estimated_wait_minutes: null })
        setConfirming(false)
      } else if (result.status === 400 && result.body?.patient_phone) {
        setPhoneError([].concat(result.body.patient_phone).join(' ')); setConfirming(false)
      } else if (result.status === 404) {
        setCancelMessage('We could not cancel this booking. Check the phone number you used when you booked.'); setConfirming(false)
      } else if (result.status === 409) {
        setCancelMessage(result.body?.detail || 'This booking can no longer be cancelled.'); setConfirming(false)
      } else if (result.status === 429) {
        setCancelMessage('Too many attempts. Please wait a while and try again.'); setConfirming(false)
      } else {
        setCancelMessage('Something went wrong. Please try again.'); setConfirming(false)
      }
    } catch {
      setCancelMessage('Cannot reach the server. Check your connection and try again.'); setConfirming(false)
    } finally {
      setCancelling(false)
    }
  }

  return (
    <main className="max-w-lg mx-auto px-4 py-8 text-left">
      <h1 className="text-3xl font-bold mb-6">ClinicQ</h1>
      <h2 className="text-xl font-semibold mb-4">Find my booking</h2>

      <form onSubmit={handleLookup} className="mb-4">
        <label className="block mb-3">
          Booking code
          <input
            className="mt-1 block w-full border border-gray-300 rounded px-3 py-2 text-base focus:outline-none focus:ring-2 focus:ring-blue-500"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="For example 455J7SH3"
            maxLength={20}
            autoComplete="off"
          />
        </label>
        <button
          type="submit"
          disabled={looking}
          className="bg-blue-700 text-white px-5 py-2 rounded hover:bg-blue-800 disabled:opacity-60 disabled:cursor-wait"
        >
          {looking ? 'Looking...' : 'Look up'}
        </button>
      </form>

      {message && <p className="text-red-600 mb-3">{message}</p>}

      {booking && (
        <section className="border border-gray-300 rounded-lg p-4">
          <p className="text-2xl font-bold tracking-widest mb-2">{booking.code}</p>
          <p className="mb-2">
            {booking.service} with {booking.provider}<br />
            {clinicDate(booking.start_at)} at {clinicTime(booking.start_at)}
          </p>
          <p className="mb-3"><strong>Status:</strong> {STATUS_TEXT[booking.status] || booking.status}</p>

          {booking.status === 'checked_in' && booking.people_ahead !== null && (
            <div className="bg-indigo-50 rounded-lg px-4 py-3 mb-3" aria-live="polite">
              <p className="font-bold">
                {booking.people_ahead === 0
                  ? 'You are next.'
                  : booking.people_ahead === 1
                    ? '1 person is ahead of you.'
                    : `${booking.people_ahead} people are ahead of you.`}
              </p>
              {booking.people_ahead > 0 && (
                <p className="text-sm mt-1">
                  Estimated wait: about {booking.estimated_wait_minutes} minutes. This is only an estimate.
                </p>
              )}
            </div>
          )}

          {booking.status === 'in_progress' && (
            <div className="bg-indigo-50 rounded-lg px-4 py-3 mb-3" aria-live="polite">
              <p className="font-bold">It is your turn. Please go to {booking.provider}.</p>
            </div>
          )}

          {booking.status === 'done' && <p className="mb-3">Your visit is finished. Thank you.</p>}
          {isLive && <p className="text-sm text-gray-500 mb-2">This page updates by itself every 30 seconds.</p>}
          {liveNote && <p className="text-sm text-gray-500 mb-2">{liveNote}</p>}
          {booking.status === 'cancelled' && <p className="mb-3">This booking is cancelled. The time is free for other patients.</p>}

          {booking.status === 'booked' && (
            <>
              <label className="block mb-2">
                Phone number used for the booking
                <input
                  className="mt-1 block w-full border border-gray-300 rounded px-3 py-2 text-base focus:outline-none focus:ring-2 focus:ring-blue-500"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+235 66 12 34 56"
                  maxLength={30}
                  autoComplete="tel"
                />
              </label>
              {phoneError && <p className="text-red-600 text-sm mb-2">{phoneError}</p>}
              {cancelMessage && <p className="text-red-600 text-sm mb-2">{cancelMessage}</p>}

              {!confirming && (
                <button
                  className="bg-red-700 text-white px-4 py-2 rounded hover:bg-red-800 mt-1"
                  onClick={askToConfirm}
                >
                  Cancel this booking
                </button>
              )}

              {confirming && (
                <div className="mt-2">
                  <p className="font-bold mb-2">Are you sure? You will lose this time and cannot undo it.</p>
                  <button
                    className="bg-red-700 text-white px-4 py-2 rounded hover:bg-red-800 mr-2 disabled:opacity-60 disabled:cursor-wait"
                    onClick={handleCancel}
                    disabled={cancelling}
                  >
                    {cancelling ? 'Cancelling...' : 'Yes, cancel it'}
                  </button>
                  <button
                    className="bg-gray-500 text-white px-4 py-2 rounded hover:bg-gray-600 disabled:opacity-60"
                    onClick={() => setConfirming(false)}
                    disabled={cancelling}
                  >
                    No, keep it
                  </button>
                </div>
              )}
            </>
          )}
        </section>
      )}
    </main>
  )
}

export default ManageBooking
