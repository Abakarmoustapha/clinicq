import { useEffect, useState } from 'react'
import { getJson } from './api'
import BookingForm from './BookingForm'

function toIso(d) {
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${month}-${day}`
}

const TODAY = new Date()
const LAST_DAY = new Date()
LAST_DAY.setDate(LAST_DAY.getDate() + 30)

function ChipButton({ active, onClick, children }) {
  return (
    <button
      onClick={onClick}
      className={`px-4 py-2 mr-2 mb-2 rounded border text-base cursor-pointer ${
        active
          ? 'bg-blue-700 text-white border-blue-700'
          : 'bg-white text-gray-800 border-gray-400 hover:border-blue-500'
      }`}
    >
      {children}
    </button>
  )
}

function App() {
  const [services, setServices] = useState([])
  const [service, setService] = useState(null)
  const [providers, setProviders] = useState(null)
  const [provider, setProvider] = useState(null)
  const [date, setDate] = useState(toIso(TODAY))
  const [slots, setSlots] = useState(null)
  const [slot, setSlot] = useState(null)
  const [refresh, setRefresh] = useState(0)
  const [notice, setNotice] = useState('')
  const [confirmation, setConfirmation] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let ignore = false
    getJson('/api/services/')
      .then((data) => { if (!ignore) setServices(data) })
      .catch((e) => { if (!ignore) setError(e.message) })
    return () => { ignore = true }
  }, [])

  useEffect(() => {
    if (!service) return
    let ignore = false
    getJson(`/api/providers/?service=${service.id}`)
      .then((data) => { if (!ignore) setProviders(data) })
      .catch((e) => { if (!ignore) setError(e.message) })
    return () => { ignore = true }
  }, [service])

  useEffect(() => {
    if (!service || !provider || !date) return
    let ignore = false
    getJson(`/api/slots/?provider=${provider.id}&service=${service.id}&date=${date}`)
      .then((data) => { if (!ignore) setSlots(data.slots) })
      .catch((e) => { if (!ignore) setError(e.message) })
    return () => { ignore = true }
  }, [service, provider, date, refresh])

  function chooseService(selected) {
    if (service?.id === selected.id) return
    setError(''); setNotice(''); setService(selected)
    setProviders(null); setProvider(null); setSlots(null); setSlot(null)
  }

  function chooseProvider(selected) {
    if (provider?.id === selected.id) return
    setError(''); setNotice(''); setProvider(selected); setSlots(null); setSlot(null)
  }

  function changeDate(value) {
    if (!value || value === date) return
    setError(''); setNotice(''); setDate(value); setSlots(null); setSlot(null)
  }

  function chooseSlot(selected) { setNotice(''); setSlot(selected) }

  function handleSlotTaken(message) {
    setNotice(message); setSlot(null); setSlots(null); setRefresh((n) => n + 1)
  }

  function handleBooked(booking) {
    setConfirmation({ code: booking.code, service: booking.service, provider: booking.provider, date, time: slot.time })
  }

  function startOver() {
    setService(null); setProviders(null); setProvider(null)
    setDate(toIso(TODAY)); setSlots(null); setSlot(null)
    setNotice(''); setError(''); setConfirmation(null)
  }

  if (confirmation) {
    return (
      <main className="max-w-lg mx-auto px-4 py-8">
        <h1 className="text-3xl font-bold mb-6">ClinicQ</h1>
        <h2 className="text-xl font-semibold mb-2">Booking confirmed</h2>
        <p className="mb-2">Your booking code is:</p>
        <p className="text-4xl font-bold tracking-widest mb-4">{confirmation.code}</p>
        <p className="mb-4">
          {confirmation.service} with {confirmation.provider}<br />
          {confirmation.date} at {confirmation.time}
        </p>
        <p className="mb-6 text-sm text-gray-600">
          <strong>Write this code down.</strong> You need it, with your phone number,
          to cancel or to follow your place in the queue.
        </p>
        <button
          className="bg-blue-700 text-white px-4 py-2 rounded hover:bg-blue-800"
          onClick={startOver}
        >
          Make another booking
        </button>
      </main>
    )
  }

  return (
    <main className="max-w-lg mx-auto px-4 py-8 text-left">
      <h1 className="text-3xl font-bold mb-6">ClinicQ</h1>
      {error && <p className="text-red-600 mb-4">Something went wrong: {error}</p>}

      <h2 className="text-xl font-semibold mt-4 mb-2">1. Choose a service</h2>
      {services.map((s) => (
        <ChipButton key={s.id} active={service?.id === s.id} onClick={() => chooseService(s)}>
          {s.name} ({s.slot_minutes} min)
        </ChipButton>
      ))}

      {service && (
        <>
          <h2 className="text-xl font-semibold mt-6 mb-2">2. Choose a provider</h2>
          {providers === null && <p className="text-gray-500">Loading...</p>}
          {providers && providers.length === 0 && <p>No provider offers this service yet.</p>}
          {providers && providers.map((p) => (
            <ChipButton key={p.id} active={provider?.id === p.id} onClick={() => chooseProvider(p)}>
              {p.name}
            </ChipButton>
          ))}
        </>
      )}

      {provider && (
        <>
          <h2 className="text-xl font-semibold mt-6 mb-2">3. Choose a day</h2>
          <input
            type="date"
            value={date}
            min={toIso(TODAY)}
            max={toIso(LAST_DAY)}
            onChange={(e) => changeDate(e.target.value)}
            className="border border-gray-300 rounded px-3 py-2 text-base"
          />

          <h2 className="text-xl font-semibold mt-6 mb-2">4. Choose a time</h2>
          {notice && <p className="text-amber-700 mb-2">{notice} Please choose another time.</p>}
          {slots === null && <p className="text-gray-500">Loading...</p>}
          {slots && slots.length === 0 && <p>No free times on this day. Try another day.</p>}
          {slots && slots.map((s) => (
            <ChipButton key={s.start_at} active={slot?.start_at === s.start_at} onClick={() => chooseSlot(s)}>
              {s.time}
            </ChipButton>
          ))}
        </>
      )}

      {slot && (
        <BookingForm
          provider={provider}
          service={service}
          slot={slot}
          date={date}
          onBooked={handleBooked}
          onSlotTaken={handleSlotTaken}
        />
      )}
    </main>
  )
}

export default App
