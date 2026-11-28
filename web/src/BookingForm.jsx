import { useState } from 'react'
import { postJson } from './api'

function messages(value) {
  return [].concat(value).join(' ')
}

function BookingForm({ provider, service, slot, date, onBooked, onSlotTaken }) {
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState('')
  const [fieldErrors, setFieldErrors] = useState({})

  async function handleSubmit(event) {
    event.preventDefault()
    if (submitting) return
    setSubmitting(true)
    setFormError('')
    setFieldErrors({})
    try {
      const result = await postJson('/api/bookings/', {
        provider: provider.id,
        service: service.id,
        start_at: slot.start_at,
        patient_name: name.trim(),
        patient_phone: phone.trim(),
        patient_email: email.trim(),
      })
      if (result.ok) {
        onBooked(result.body)
      } else if (result.status === 409) {
        onSlotTaken(result.body?.detail || 'Sorry, that time is no longer available.')
      } else if (result.status === 400 && result.body) {
        const { detail, ...fields } = result.body
        setFieldErrors(fields)
        if (detail) setFormError(detail)
      } else if (result.status === 429) {
        setFormError('Too many attempts. Please wait a while and try again.')
      } else {
        setFormError('Something went wrong. Please try again.')
      }
    } catch {
      setFormError('Cannot reach the server. Check your connection and try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form onSubmit={handleSubmit}>
      <h2 className="text-xl font-semibold mt-6 mb-2">5. Your details</h2>
      <p className="text-sm text-gray-600 mb-4">
        {service.name} with {provider.name} on {date} at {slot.time}
      </p>

      <label className="block mb-4">
        Your name
        <input
          className="mt-1 block w-full border border-gray-300 rounded px-3 py-2 text-base focus:outline-none focus:ring-2 focus:ring-blue-500"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          maxLength={100}
          autoComplete="name"
        />
        {fieldErrors.patient_name && (
          <p className="text-red-600 text-sm mt-1">{messages(fieldErrors.patient_name)}</p>
        )}
      </label>

      <label className="block mb-4">
        Phone number
        <input
          className="mt-1 block w-full border border-gray-300 rounded px-3 py-2 text-base focus:outline-none focus:ring-2 focus:ring-blue-500"
          type="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="+235 66 12 34 56"
          required
          maxLength={30}
          autoComplete="tel"
        />
        {fieldErrors.patient_phone && (
          <p className="text-red-600 text-sm mt-1">{messages(fieldErrors.patient_phone)}</p>
        )}
      </label>

      <label className="block mb-4">
        Email (optional, for reminders)
        <input
          className="mt-1 block w-full border border-gray-300 rounded px-3 py-2 text-base focus:outline-none focus:ring-2 focus:ring-blue-500"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoComplete="email"
        />
        {fieldErrors.patient_email && (
          <p className="text-red-600 text-sm mt-1">{messages(fieldErrors.patient_email)}</p>
        )}
      </label>

      {formError && <p className="text-red-600 text-sm mb-3">{formError}</p>}

      <button
        type="submit"
        disabled={submitting}
        className="bg-blue-700 text-white px-5 py-2 rounded text-base hover:bg-blue-800 disabled:opacity-60 disabled:cursor-wait"
      >
        {submitting ? 'Booking...' : 'Book this time'}
      </button>
    </form>
  )
}

export default BookingForm
