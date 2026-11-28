import { useEffect, useState } from 'react'
import { getResult, postJson, patchJson, deleteJson } from './api'

function msgs(value) { return [].concat(value).join(' ') }

const apiGet = getResult
const apiPost = postJson
const apiPatch = patchJson
const apiDelete = deleteJson

// ── shared UI ─────────────────────────────────────────────────────────────────

function Btn({ color = 'blue', busy, disabled, onClick, type = 'button', small, children }) {
  const colors = {
    blue: 'bg-blue-700 hover:bg-blue-800',
    gray: 'bg-gray-500 hover:bg-gray-600',
    red: 'bg-red-600 hover:bg-red-700',
  }
  const size = small ? 'px-3 py-1 text-xs' : 'px-4 py-2 text-sm'
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled || busy}
      className={`${colors[color]} ${size} text-white rounded mr-2 disabled:opacity-60 ${busy ? 'cursor-wait' : 'cursor-pointer'}`}
    >
      {children}
    </button>
  )
}

function Field({ label, error, children }) {
  return (
    <label className="block mb-3">
      <span className="text-sm font-medium text-gray-700">{label}</span>
      {children}
      {error && <p className="text-red-600 text-xs mt-1">{msgs(error)}</p>}
    </label>
  )
}

const inputCls = 'mt-1 block w-full border border-gray-300 rounded px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500'

const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

// ── Services ──────────────────────────────────────────────────────────────────

function ServiceForm({ initial, onSave, onCancel }) {
  const [name, setName] = useState(initial?.name ?? '')
  const [minutes, setMinutes] = useState(initial?.slot_minutes ?? 30)
  const [saving, setSaving] = useState(false)
  const [errors, setErrors] = useState({})

  async function handleSubmit(e) {
    e.preventDefault()
    setSaving(true); setErrors({})
    const data = { name: name.trim(), slot_minutes: Number(minutes) }
    const result = initial
      ? await apiPatch(`/api/admin/services/${initial.id}/`, data)
      : await apiPost('/api/admin/services/', data)
    setSaving(false)
    if (result.ok) onSave(result.body)
    else if (result.status === 400) setErrors(result.body || {})
    else setErrors({ detail: 'Something went wrong.' })
  }

  return (
    <form onSubmit={handleSubmit} className="border border-gray-200 rounded-lg p-4 mb-4 bg-gray-50">
      <h3 className="font-semibold mb-3">{initial ? 'Edit service' : 'New service'}</h3>
      <Field label="Name" error={errors.name}>
        <input className={inputCls} value={name} onChange={e => setName(e.target.value)} required maxLength={100} />
      </Field>
      <Field label="Slot duration (minutes)" error={errors.slot_minutes}>
        <input className={inputCls} type="number" min={10} max={60} value={minutes} onChange={e => setMinutes(e.target.value)} required />
      </Field>
      {errors.detail && <p className="text-red-600 text-sm mb-3">{errors.detail}</p>}
      <Btn type="submit" busy={saving}>{saving ? 'Saving...' : 'Save'}</Btn>
      <Btn color="gray" onClick={onCancel}>Cancel</Btn>
    </form>
  )
}

function ServicesPanel() {
  const [items, setItems] = useState(null)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState(null)
  const [deleting, setDeleting] = useState(null)

  async function load() {
    const result = await apiGet('/api/admin/services/')
    if (result.ok) setItems(result.body)
    else setError('Could not load services.')
  }

  useEffect(() => { load() }, [])

  async function handleDelete(item) {
    setDeleting(item.id)
    const result = await apiDelete(`/api/admin/services/${item.id}/`)
    if (result.ok) await load()
    else setError('Could not delete. It may be in use.')
    setDeleting(null)
  }

  if (items === null && !error) return <p className="text-gray-500">Loading...</p>

  return (
    <div>
      {error && <p className="text-red-600 mb-3">{error}</p>}
      {editing === 'new' && <ServiceForm onSave={() => { setEditing(null); load() }} onCancel={() => setEditing(null)} />}
      {editing && editing !== 'new' && <ServiceForm initial={editing} onSave={() => { setEditing(null); load() }} onCancel={() => setEditing(null)} />}
      {!editing && <div className="mb-4"><Btn onClick={() => setEditing('new')}>+ New service</Btn></div>}
      {items && items.length === 0 && <p className="text-gray-500">No services yet.</p>}
      {items && items.map(item => (
        <div key={item.id} className="border border-gray-200 rounded-lg px-4 py-3 mb-2 flex justify-between items-center">
          <div>
            <span className="font-medium">{item.name}</span>
            <span className="text-xs text-gray-500 ml-2">{item.slot_minutes} min</span>
          </div>
          <div>
            <Btn small onClick={() => setEditing(item)}>Edit</Btn>
            <Btn small color="red" busy={deleting === item.id} onClick={() => handleDelete(item)}>Delete</Btn>
          </div>
        </div>
      ))}
    </div>
  )
}

// ── Providers ─────────────────────────────────────────────────────────────────

function ProviderForm({ initial, services, staffList, onSave, onCancel }) {
  const [name, setName] = useState(initial?.name ?? '')
  const [selectedServices, setSelectedServices] = useState(initial?.services ?? [])
  const [userId, setUserId] = useState(initial?.user ?? '')
  const [saving, setSaving] = useState(false)
  const [errors, setErrors] = useState({})

  function toggleService(id) {
    setSelectedServices(prev => prev.includes(id) ? prev.filter(s => s !== id) : [...prev, id])
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setSaving(true); setErrors({})
    const data = {
      name: name.trim(),
      services: selectedServices,
      user: userId === '' ? null : Number(userId),
    }
    const result = initial
      ? await apiPatch(`/api/admin/providers/${initial.id}/`, data)
      : await apiPost('/api/admin/providers/', data)
    setSaving(false)
    if (result.ok) onSave(result.body)
    else if (result.status === 400) setErrors(result.body || {})
    else setErrors({ detail: 'Something went wrong.' })
  }

  const providerStaff = staffList.filter(u => u.role === 'provider')

  return (
    <form onSubmit={handleSubmit} className="border border-gray-200 rounded-lg p-4 mb-4 bg-gray-50">
      <h3 className="font-semibold mb-3">{initial ? 'Edit provider' : 'New provider'}</h3>
      <Field label="Name" error={errors.name}>
        <input className={inputCls} value={name} onChange={e => setName(e.target.value)} required maxLength={100} />
      </Field>
      <div className="mb-3">
        <span className="text-sm font-medium text-gray-700">Services offered</span>
        <div className="mt-1 flex flex-wrap gap-3">
          {services.map(s => (
            <label key={s.id} className="flex items-center gap-1 text-sm cursor-pointer">
              <input type="checkbox" checked={selectedServices.includes(s.id)} onChange={() => toggleService(s.id)} />
              {s.name}
            </label>
          ))}
        </div>
        {errors.services && <p className="text-red-600 text-xs mt-1">{msgs(errors.services)}</p>}
      </div>
      <Field label="Linked staff account (provider role)" error={errors.user}>
        <select className={inputCls} value={userId} onChange={e => setUserId(e.target.value)}>
          <option value="">— None —</option>
          {providerStaff.map(u => (
            <option key={u.id} value={u.id}>
              {u.first_name} {u.last_name} ({u.email})
            </option>
          ))}
        </select>
      </Field>
      {errors.detail && <p className="text-red-600 text-sm mb-3">{errors.detail}</p>}
      <Btn type="submit" busy={saving}>{saving ? 'Saving...' : 'Save'}</Btn>
      <Btn color="gray" onClick={onCancel}>Cancel</Btn>
    </form>
  )
}

function WorkingHoursForm({ providerId, initial, onSave, onCancel }) {
  const [weekday, setWeekday] = useState(initial?.weekday ?? 0)
  const [start, setStart] = useState(initial?.start_time ?? '09:00')
  const [end, setEnd] = useState(initial?.end_time ?? '17:00')
  const [saving, setSaving] = useState(false)
  const [errors, setErrors] = useState({})

  async function handleSubmit(e) {
    e.preventDefault()
    setSaving(true); setErrors({})
    const data = { provider: providerId, weekday: Number(weekday), start_time: start, end_time: end }
    const result = initial
      ? await apiPatch(`/api/admin/working-hours/${initial.id}/`, data)
      : await apiPost('/api/admin/working-hours/', data)
    setSaving(false)
    if (result.ok) onSave(result.body)
    else if (result.status === 400) setErrors(result.body || {})
    else setErrors({ detail: 'Something went wrong.' })
  }

  return (
    <form onSubmit={handleSubmit} className="border border-blue-100 rounded-lg p-3 mb-2 bg-blue-50">
      <div className="flex flex-wrap gap-3 items-end">
        <Field label="Day" error={errors.weekday}>
          <select className={inputCls} value={weekday} onChange={e => setWeekday(e.target.value)}>
            {DAY_NAMES.map((d, i) => <option key={i} value={i}>{d}</option>)}
          </select>
        </Field>
        <Field label="Start" error={errors.start_time}>
          <input className={inputCls} type="time" value={start} onChange={e => setStart(e.target.value)} required />
        </Field>
        <Field label="End" error={errors.end_time}>
          <input className={inputCls} type="time" value={end} onChange={e => setEnd(e.target.value)} required />
        </Field>
      </div>
      {errors.detail && <p className="text-red-600 text-xs mb-2">{errors.detail}</p>}
      <Btn type="submit" small busy={saving}>{saving ? 'Saving...' : 'Save'}</Btn>
      <Btn small color="gray" onClick={onCancel}>Cancel</Btn>
    </form>
  )
}

function ProviderCard({ item, services, staffList, onUpdated }) {
  const [expanded, setExpanded] = useState(false)
  const [editingProvider, setEditingProvider] = useState(false)
  const [hours, setHours] = useState(null)
  const [addingHours, setAddingHours] = useState(false)
  const [editingHours, setEditingHours] = useState(null)
  const [deleting, setDeleting] = useState(null)
  const [hoursError, setHoursError] = useState('')

  async function loadHours() {
    const result = await apiGet(`/api/admin/working-hours/?provider=${item.id}`)
    if (result.ok) setHours(result.body)
    else setHoursError('Could not load working hours.')
  }

  function toggleExpand() {
    if (!expanded && hours === null) loadHours()
    setExpanded(e => !e)
  }

  async function deleteHours(h) {
    setDeleting(h.id)
    const result = await apiDelete(`/api/admin/working-hours/${h.id}/`)
    if (result.ok) await loadHours()
    else setHoursError('Could not delete.')
    setDeleting(null)
  }

  const serviceNames = item.services
    .map(id => services.find(s => s.id === id)?.name)
    .filter(Boolean).join(', ')

  const linkedUser = staffList.find(u => u.id === item.user)

  return (
    <div className="border border-gray-200 rounded-lg mb-3">
      <div className="px-4 py-3 flex justify-between items-center">
        <div>
          <span className="font-medium">{item.name}</span>
          <span className="text-xs text-gray-500 ml-2">{serviceNames || 'No services'}</span>
          {linkedUser && (
            <span className="text-xs bg-blue-50 text-blue-700 rounded px-2 py-0.5 ml-2">
              {linkedUser.email}
            </span>
          )}
        </div>
        <div>
          <Btn small onClick={() => setEditingProvider(true)}>Edit</Btn>
          <Btn small color="gray" onClick={toggleExpand}>{expanded ? 'Hide hours' : 'Hours'}</Btn>
        </div>
      </div>

      {editingProvider && (
        <div className="px-4 pb-4">
          <ProviderForm
            initial={item}
            services={services}
            staffList={staffList}
            onSave={() => { setEditingProvider(false); onUpdated() }}
            onCancel={() => setEditingProvider(false)}
          />
        </div>
      )}

      {expanded && (
        <div className="border-t border-gray-100 px-4 py-3">
          <div className="flex justify-between items-center mb-2">
            <span className="text-sm font-medium">Working hours</span>
            {!addingHours && <Btn small onClick={() => setAddingHours(true)}>+ Add</Btn>}
          </div>
          {hoursError && <p className="text-red-600 text-xs mb-2">{hoursError}</p>}
          {addingHours && (
            <WorkingHoursForm
              providerId={item.id}
              onSave={() => { setAddingHours(false); loadHours() }}
              onCancel={() => setAddingHours(false)}
            />
          )}
          {hours === null && <p className="text-xs text-gray-500">Loading...</p>}
          {hours && hours.length === 0 && <p className="text-xs text-gray-500">No working hours set.</p>}
          {hours && hours.map(h => (
            <div key={h.id}>
              {editingHours === h.id ? (
                <WorkingHoursForm
                  providerId={item.id}
                  initial={h}
                  onSave={() => { setEditingHours(null); loadHours() }}
                  onCancel={() => setEditingHours(null)}
                />
              ) : (
                <div className="flex justify-between items-center text-sm py-1 border-b border-gray-100 last:border-0">
                  <span>{DAY_NAMES[h.weekday]}: {h.start_time.slice(0, 5)} – {h.end_time.slice(0, 5)}</span>
                  <div>
                    <Btn small onClick={() => setEditingHours(h.id)}>Edit</Btn>
                    <Btn small color="red" busy={deleting === h.id} onClick={() => deleteHours(h)}>Delete</Btn>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function ProvidersPanel() {
  const [items, setItems] = useState(null)
  const [services, setServices] = useState([])
  const [staffList, setStaffList] = useState([])
  const [error, setError] = useState('')
  const [adding, setAdding] = useState(false)

  async function load() {
    const [pRes, sRes, uRes] = await Promise.all([
      apiGet('/api/admin/providers/'),
      apiGet('/api/admin/services/'),
      apiGet('/api/admin/staff/'),
    ])
    if (pRes.ok) setItems(pRes.body)
    else setError('Could not load providers.')
    if (sRes.ok) setServices(sRes.body)
    if (uRes.ok) setStaffList(uRes.body)
  }

  useEffect(() => { load() }, [])

  if (items === null && !error) return <p className="text-gray-500">Loading...</p>

  return (
    <div>
      {error && <p className="text-red-600 mb-3">{error}</p>}
      {adding && (
        <ProviderForm
          services={services}
          staffList={staffList}
          onSave={() => { setAdding(false); load() }}
          onCancel={() => setAdding(false)}
        />
      )}
      {!adding && <div className="mb-4"><Btn onClick={() => setAdding(true)}>+ New provider</Btn></div>}
      {items && items.length === 0 && <p className="text-gray-500">No providers yet.</p>}
      {items && items.map(item => (
        <ProviderCard key={item.id} item={item} services={services} staffList={staffList} onUpdated={load} />
      ))}
    </div>
  )
}

// ── Staff ─────────────────────────────────────────────────────────────────────

const ROLE_OPTIONS = [
  { value: 'receptionist', label: 'Receptionist' },
  { value: 'provider', label: 'Provider' },
]
const ROLE_TEXT = { receptionist: 'Receptionist', provider: 'Provider' }

function StaffForm({ initial, onSave, onCancel }) {
  const [email, setEmail] = useState(initial?.email ?? '')
  const [firstName, setFirstName] = useState(initial?.first_name ?? '')
  const [lastName, setLastName] = useState(initial?.last_name ?? '')
  const [role, setRole] = useState(initial?.role ?? 'receptionist')
  const [password, setPassword] = useState('')
  const [saving, setSaving] = useState(false)
  const [errors, setErrors] = useState({})

  async function handleSubmit(e) {
    e.preventDefault()
    setSaving(true); setErrors({})
    const data = { email: email.trim(), first_name: firstName.trim(), last_name: lastName.trim(), role }
    if (!initial || password) data.password = password
    const result = initial
      ? await apiPatch(`/api/admin/staff/${initial.id}/`, data)
      : await apiPost('/api/admin/staff/', data)
    setSaving(false)
    if (result.ok) onSave(result.body)
    else if (result.status === 400) setErrors(result.body || {})
    else setErrors({ detail: 'Something went wrong.' })
  }

  return (
    <form onSubmit={handleSubmit} className="border border-gray-200 rounded-lg p-4 mb-4 bg-gray-50">
      <h3 className="font-semibold mb-3">{initial ? 'Edit staff member' : 'New staff member'}</h3>
      <div className="grid grid-cols-2 gap-3">
        <Field label="First name" error={errors.first_name}>
          <input className={inputCls} value={firstName} onChange={e => setFirstName(e.target.value)} maxLength={150} />
        </Field>
        <Field label="Last name" error={errors.last_name}>
          <input className={inputCls} value={lastName} onChange={e => setLastName(e.target.value)} maxLength={150} />
        </Field>
      </div>
      <Field label="Email" error={errors.email}>
        <input className={inputCls} type="email" value={email} onChange={e => setEmail(e.target.value)} required />
      </Field>
      <Field label="Role" error={errors.role}>
        <select className={inputCls} value={role} onChange={e => setRole(e.target.value)}>
          {ROLE_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      </Field>
      <Field label={initial ? 'New password (leave blank to keep current)' : 'Password'} error={errors.password}>
        <input className={inputCls} type="password" value={password} onChange={e => setPassword(e.target.value)} maxLength={128} required={!initial} autoComplete="new-password" />
      </Field>
      {errors.detail && <p className="text-red-600 text-sm mb-3">{errors.detail}</p>}
      <Btn type="submit" busy={saving}>{saving ? 'Saving...' : 'Save'}</Btn>
      <Btn color="gray" onClick={onCancel}>Cancel</Btn>
    </form>
  )
}

function StaffPanel() {
  const [items, setItems] = useState(null)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState(null)
  const [deleting, setDeleting] = useState(null)

  async function load() {
    const result = await apiGet('/api/admin/staff/')
    if (result.ok) setItems(result.body)
    else setError('Could not load staff.')
  }

  useEffect(() => { load() }, [])

  async function handleDelete(item) {
    if (!confirm(`Delete ${item.email}? This cannot be undone.`)) return
    setDeleting(item.id)
    const result = await apiDelete(`/api/admin/staff/${item.id}/`)
    if (result.ok) await load()
    else setError('Could not delete this account.')
    setDeleting(null)
  }

  if (items === null && !error) return <p className="text-gray-500">Loading...</p>

  return (
    <div>
      {error && <p className="text-red-600 mb-3">{error}</p>}
      {editing === 'new' && <StaffForm onSave={() => { setEditing(null); load() }} onCancel={() => setEditing(null)} />}
      {editing && editing !== 'new' && <StaffForm initial={editing} onSave={() => { setEditing(null); load() }} onCancel={() => setEditing(null)} />}
      {!editing && <div className="mb-4"><Btn onClick={() => setEditing('new')}>+ New staff member</Btn></div>}
      {items && items.length === 0 && <p className="text-gray-500">No staff members yet.</p>}
      {items && items.map(item => (
        <div key={item.id} className="border border-gray-200 rounded-lg px-4 py-3 mb-2 flex justify-between items-center">
          <div>
            <span className="font-medium">{item.first_name} {item.last_name}</span>
            <span className="text-xs text-gray-500 ml-2">{item.email}</span>
            <span className="text-xs bg-gray-100 text-gray-600 rounded px-2 py-0.5 ml-2">{ROLE_TEXT[item.role] || item.role}</span>
          </div>
          <div>
            <Btn small onClick={() => setEditing(item)}>Edit</Btn>
            <Btn small color="red" busy={deleting === item.id} onClick={() => handleDelete(item)}>Delete</Btn>
          </div>
        </div>
      ))}
    </div>
  )
}

// ── Root ──────────────────────────────────────────────────────────────────────

const SECTIONS = [
  { key: 'services', label: 'Services' },
  { key: 'providers', label: 'Providers & Hours' },
  { key: 'staff', label: 'Staff' },
]

function AdminApp() {
  const [section, setSection] = useState('services')

  return (
    <main className="max-w-3xl mx-auto px-4 py-8 text-left">
      <h1 className="text-3xl font-bold mb-2">ClinicQ</h1>
      <h2 className="text-xl font-semibold mb-6">Admin panel</h2>

      <div className="flex gap-1 mb-6 border-b border-gray-200">
        {SECTIONS.map(s => (
          <button
            key={s.key}
            onClick={() => setSection(s.key)}
            className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px ${
              section === s.key
                ? 'border-blue-700 text-blue-700'
                : 'border-transparent text-gray-500 hover:text-gray-700'
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>

      {section === 'services' && <ServicesPanel />}
      {section === 'providers' && <ProvidersPanel />}
      {section === 'staff' && <StaffPanel />}
    </main>
  )
}

export default AdminApp
