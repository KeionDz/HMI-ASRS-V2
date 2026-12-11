import { Fragment, useEffect, useState } from 'react'
import { Copy, RefreshCw, Trash2, Wrench, X } from 'lucide-react'
import { ASRS_PROFILE, storageLocations, useLiveDevice, type StorageLocation } from '../api/liveDevices'
import './DevPanel.css'

// Developer panel: the floating DEV button (as in HMI V1 and V3). Shows what
// the HMI server received (operator screen, SEER M4, Postman), what it sent to
// the Mao Yuan ASRS and to SEER M4, its log, and its configuration. Everything comes from
// /api/dev/*, which the backend switches off with DEV_PANEL_ENABLED=false;
// the button is then hidden. The ASRS test tab is the one place that moves
// equipment: scissor lift, shutter door, store and retrieve, through
// /api/devices, each after a confirmation.

type Tab = 'overview' | 'equipment' | 'robot' | 'requests' | 'asrs' | 'm4' | 'logs' | 'events'

const TABS: Array<[Tab, string]> = [
  ['overview', 'Overview'],
  ['equipment', 'ASRS test'],
  ['robot', 'Robot API (M4)'],
  ['requests', 'All requests'],
  ['asrs', 'HMI → ASRS'],
  ['m4', 'HMI → M4'],
  ['logs', 'Server log'],
  ['events', 'Robot events'],
]

type Incoming = {
  id: number
  at: string
  kind: string
  method: string
  path: string
  status: number
  durationMs: number
  ip: string | null
  userAgent: string | null
  apiKeySent: boolean
  requestBody: unknown
  responseBody: unknown
}

type Outgoing = {
  id: number
  at: string
  target: 'asrs' | 'm4'
  endpoint: string
  method: string
  url: string
  actor: string
  ok: boolean
  httpStatus: number | null
  durationMs: number
  request: unknown
  response: unknown
  error: string | null
}

type LogRow = {
  id: number
  timestamp: string
  level: string
  category: string
  source: string
  actor: string
  message: string
  details: unknown
}

type RobotEventRow = Record<string, unknown> & { id: number }

type Status = {
  version: string
  serverTime: string
  uptimeSeconds: number
  database: { ok: boolean; error?: string }
  asrs: { configured: boolean; baseUrl: string | null; timeoutMs: number; statusMethod: 'GET' | 'POST'; ids: Record<string, string> }
  m4: {
    configured: boolean
    missing: string[]
    baseUrl: string | null
    scene: string | null
    // The mapping, or why M4_ROBOTS is invalid.
    robots: Array<{ robotId: string; m4Name: string }> | string
    poll: { running: boolean; intervalMs: number | null; lastOkAt: string | null; ok: boolean | null; error: string | null; robotsOnline: string[] }
  }
  robotApi: { enabled: boolean; keyCount: number; publicUrl: string | null; hostUrls: string[] }
  mqtt: { configured: boolean }
  scheduleExecutor: boolean
  traffic: {
    last5Minutes: { requests: number; robotRequests: number; errors: number }
    lastRobotRequest: { at: string; method: string; path: string; status: number; ip: string | null } | null
    lastAsrsCall: LastCall | null
    lastM4Call: LastCall | null
  }
}

type LastCall = { at: string; endpoint: string; ok: boolean; durationMs: number; error: string | null }

// A status read for the ASRS test tab: the ASRS fields, or why there are none.
type Reading = { data?: Record<string, unknown>; error?: string } | null

type CommandKey = 'lift-up' | 'lift-down' | 'shutter-open' | 'shutter-close' | 'retrieve' | 'store'

const COMMANDS: Record<CommandKey, { label: string; path: string }> = {
  'lift-up': { label: 'scissor lift UP (LiftUp)', path: '/api/devices/scissor-lift/up' },
  'lift-down': { label: 'scissor lift DOWN (LiftDown)', path: '/api/devices/scissor-lift/down' },
  'shutter-open': { label: 'shutter door OPEN (OpenShutterDoor)', path: '/api/devices/shutter-door/open' },
  'shutter-close': { label: 'shutter door CLOSE (CloseShutterDoor)', path: '/api/devices/shutter-door/close' },
  retrieve: { label: 'retrieve pallet (Pallet)', path: '/api/devices/asrs/retrieve' },
  store: { label: 'store pallet (PalletReturn)', path: '/api/devices/asrs/store' },
}

type CommandResult = {
  id: number
  at: string
  command: CommandKey
  ok: boolean
  httpStatus: number | null
  resultCode: number | null
  message: string
  interId: string | null
  sent: unknown
}

const LIFT_FIELDS = ['MovementStatus', 'CurrentLevel', 'Online', 'OperatingMode', 'EmergencyStopStatus', 'InterlockStatus', 'Overload', 'WeightKg', 'AlarmCode', 'FaultCode', 'safeToMove']
const SHUTTER_FIELDS = ['MovementStatus', 'Online', 'OperatingMode', 'EmergencyStopStatus', 'AlarmCode', 'FaultCode']

// ASRS field name, request field, example from the interface document.
const RETRIEVE_FIELDS = [
  ['TaskID', 'taskId', 'T-001'],
  ['PalletCode', 'palletCode', 'PALLET-001'],
  ['BeginCell', 'beginCell', '10-11-01 (cell: depth-row-level)'],
  ['EndStation', 'endStation', 'ST-01 (output station)'],
] as const
const STORE_FIELDS = [
  ['TaskID', 'taskId', 'T-001'],
  ['PalletCode', 'palletCode', 'PALLET-001'],
  ['BeginStation', 'beginStation', 'ST-01 (input station)'],
  ['EndLevel', 'endLevel', '3 (storage level)'],
] as const

type RetrieveForm = Record<(typeof RETRIEVE_FIELDS)[number][1], string>
type StoreForm = Record<(typeof STORE_FIELDS)[number][1], string>

// Id and time of a command result, taken when the command is sent.
let lastResultId = 0
const stamp = () => ({ id: ++lastResultId, at: new Date().toISOString() })

// A test TaskID, e.g. HMI-20261210-104512 (the real values come from the HMI
// configuration later, §3.3).
const newTaskId = () => {
  const now = new Date()
  const pad = (value: number) => String(value).padStart(2, '0')
  return `HMI-${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`
}

// The Pallet command wants BeginCell as depth-row-level, the profile's
// LocationId (level, row, depth) read backwards in pairs: 011110 → 10-11-01.
// Confirmed on site 10 Dec 2026 (PALLET-027 retrieved from 10-11-01; 011115
// and 01-11-15 were refused).
const cellFromLocation = (locationId: string) =>
  /^\d{6}$/.test(locationId) ? `${locationId.slice(4)}-${locationId.slice(2, 4)}-${locationId.slice(0, 2)}` : locationId

// Output station for a retrieve at Park Royal, confirmed on site 10 Dec 2026.
const END_STATION = 'ST-01'

const shown = (value: unknown) =>
  value === undefined || value === null || value === '' ? '—' : typeof value === 'object' ? JSON.stringify(value) : String(value)

type ConnectionCheck = Array<{ name: string; ok: boolean; durationMs: number; status?: number; error?: string; result?: unknown }>

const time = (iso: string) => new Date(iso).toLocaleTimeString('en-GB', { hour12: false })
const ago = (iso: string) => {
  const seconds = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000))
  return seconds < 60 ? `${seconds}s ago` : seconds < 3600 ? `${Math.round(seconds / 60)} min ago` : `${Math.round(seconds / 3600)} h ago`
}
const pretty = (value: unknown) => (typeof value === 'string' ? value : JSON.stringify(value, null, 2))
const statusClass = (status: number | null, ok = true) =>
  status === null ? 'bad' : status >= 500 || !ok ? 'bad' : status >= 400 ? 'warn' : 'good'

async function getJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { cache: 'no-store', ...init })
  const body = await response.json().catch(() => null)
  if (!response.ok) {
    const message = (body as { error?: { message?: string } } | null)?.error?.message
    throw new Error(message ?? `HMI server answered ${response.status}`)
  }
  return (body as { data: T }).data
}

async function readDevice(url: string): Promise<Reading> {
  try {
    return { data: await getJson<Record<string, unknown>>(url) }
  } catch (readError) {
    const message = readError instanceof Error ? readError.message : String(readError)
    return { error: message === 'Failed to fetch' ? 'The HMI server cannot be reached' : message }
  }
}

export default function DevPanel() {
  // null = still checking. Hidden only when the server says the panel is off
  // (404); if the server cannot be reached the button stays, so the panel can
  // say so.
  const [available, setAvailable] = useState<boolean | null>(import.meta.env.DEV ? true : null)
  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState<Tab>('overview')
  const [auto, setAuto] = useState(true)
  const [tick, setTick] = useState(0)
  const [errorsOnly, setErrorsOnly] = useState(false)
  const [expanded, setExpanded] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [confirmClear, setConfirmClear] = useState(false)

  const [status, setStatus] = useState<Status | null>(null)
  const [incoming, setIncoming] = useState<Incoming[]>([])
  const [outgoing, setOutgoing] = useState<Outgoing[]>([])
  const [logs, setLogs] = useState<LogRow[]>([])
  const [events, setEvents] = useState<RobotEventRow[]>([])
  const [checks, setChecks] = useState<{ asrs?: ConnectionCheck; m4?: ConnectionCheck }>({})
  const [checking, setChecking] = useState<'asrs' | 'm4' | null>(null)

  const [lift, setLift] = useState<Reading>(null)
  const [shutter, setShutter] = useState<Reading>(null)
  const [retrieveForm, setRetrieveForm] = useState<RetrieveForm>({ taskId: '', palletCode: '', beginCell: '', endStation: END_STATION })
  const [storeForm, setStoreForm] = useState<StoreForm>({ taskId: '', palletCode: '', beginStation: '', endLevel: '' })
  const [confirming, setConfirming] = useState<CommandKey | null>(null)
  const [sending, setSending] = useState<CommandKey | null>(null)
  const [results, setResults] = useState<CommandResult[]>([])
  const [storageFilter, setStorageFilter] = useState<'all' | 'pallets' | 'free'>('all')
  // The pallet list: ASRSProfile, read every 5 s while the ASRS test tab is open.
  const profile = useLiveDevice(ASRS_PROFILE, open && tab === 'equipment')

  useEffect(() => {
    if (import.meta.env.DEV) return
    fetch('/api/dev/status', { cache: 'no-store' })
      .then((response) => setAvailable(response.status !== 404))
      .catch(() => setAvailable(true))
  }, [])

  useEffect(() => {
    if (!open || !auto) return
    const timer = window.setInterval(() => setTick((value) => value + 1), 2_000)
    return () => window.clearInterval(timer)
  }, [open, auto])

  useEffect(() => {
    if (!open) return
    let active = true
    const load = async () => {
      try {
        if (tab === 'overview') {
          const next = await getJson<Status>('/api/dev/status')
          if (active) setStatus(next)
        } else if (tab === 'equipment') {
          const [nextStatus, nextLift, nextShutter] = await Promise.all([
            getJson<Status>('/api/dev/status'),
            readDevice('/api/devices/scissor-lift'),
            readDevice('/api/devices/shutter-door'),
          ])
          if (active) {
            setStatus(nextStatus)
            setLift(nextLift)
            setShutter(nextShutter)
          }
        } else if (tab === 'robot' || tab === 'requests') {
          const query = new URLSearchParams({ limit: '200' })
          if (tab === 'robot') query.set('kind', 'robot')
          if (errorsOnly) query.set('errors', '1')
          const next = await getJson<Incoming[]>(`/api/dev/requests?${query}`)
          if (active) setIncoming(next)
        } else if (tab === 'asrs' || tab === 'm4') {
          const next = await getJson<Outgoing[]>(`/api/dev/outgoing?limit=200&target=${tab}`)
          if (active) setOutgoing(next)
        } else if (tab === 'logs') {
          const response = await fetch('/api/logs?pageSize=100', { cache: 'no-store' })
          if (!response.ok) throw new Error(`HMI server answered ${response.status}`)
          const body = (await response.json()) as { data: LogRow[] }
          if (active) setLogs(body.data)
        } else {
          const next = await getJson<RobotEventRow[]>('/api/agv/robot-events?limit=100')
          if (active) setEvents(next)
        }
        if (active) setError('')
      } catch (loadError) {
        if (active) {
          const message = loadError instanceof Error ? loadError.message : String(loadError)
          setError(message === 'Failed to fetch' ? 'The HMI server cannot be reached. Is the backend running?' : message)
        }
      }
    }
    void load()
    return () => {
      active = false
    }
  }, [open, tab, tick, errorsOnly])

  if (!available) return null

  const switchTab = (next: Tab) => {
    setTab(next)
    setOutgoing([])
    setExpanded(null)
    setConfirmClear(false)
    setConfirming(null)
  }

  const currentRows = (): unknown => {
    switch (tab) {
      case 'overview':
        return { status, checks }
      case 'equipment':
        return { asrs: status?.asrs, scissorLift: lift, shutterDoor: shutter, storage: profile.data, results }
      case 'robot':
      case 'requests':
        return incoming
      case 'asrs':
      case 'm4':
        return outgoing
      case 'logs':
        return logs
      case 'events':
        return events
    }
  }

  const copyTab = async () => {
    const text = JSON.stringify({ copiedAt: new Date().toISOString(), tab, data: currentRows() }, null, 2)
    try {
      await navigator.clipboard.writeText(text)
      setNotice('Copied to the clipboard')
    } catch {
      setNotice('Copy is not allowed here')
    }
    window.setTimeout(() => setNotice(''), 2_500)
  }

  const clearJournal = async () => {
    setConfirmClear(false)
    try {
      await getJson('/api/dev/clear', { method: 'POST' })
      setIncoming([])
      setOutgoing([])
      setTick((value) => value + 1)
    } catch (clearError) {
      setError(clearError instanceof Error ? clearError.message : String(clearError))
    }
  }

  // Read-only connection checks: nothing moves or stops.
  const runCheck = async (target: 'asrs' | 'm4') => {
    setChecking(target)
    try {
      const result = await getJson<ConnectionCheck>(`/api/dev/${target}-check`, { method: 'POST' })
      setChecks((current) => ({ ...current, [target]: result }))
    } catch (checkError) {
      const failed = [{ name: 'HMI server', ok: false, durationMs: 0, error: checkError instanceof Error ? checkError.message : String(checkError) }]
      setChecks((current) => ({ ...current, [target]: failed }))
    } finally {
      setChecking(null)
      setTick((value) => value + 1)
    }
  }

  // ASRS test tab: one equipment command, sent after the confirmation.
  // 200 = accepted, 409 = refused by the ASRS (or a command of the same kind is
  // still being sent); either way the ASRS's code and message are shown.
  const sendCommand = async (key: CommandKey) => {
    setConfirming(null)
    setSending(key)
    const body = key === 'retrieve' ? retrieveForm : key === 'store' ? storeForm : {}
    const sent = { ...body, actor: 'dev-panel' }
    const base = { ...stamp(), command: key, sent }
    let result: CommandResult
    try {
      const response = await fetch(COMMANDS[key].path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(sent),
        cache: 'no-store',
      })
      const json = (await response.json().catch(() => null)) as {
        data?: { accepted: boolean; interId: string; resultCode: number; resultMessage: string }
        error?: { message?: string }
      } | null
      const data = json?.data
      result = data
        ? {
            ...base,
            ok: data.accepted,
            httpStatus: response.status,
            resultCode: data.resultCode,
            message: data.resultMessage || (data.accepted ? 'Accepted' : 'Refused'),
            interId: data.interId,
          }
        : {
            ...base,
            ok: false,
            httpStatus: response.status,
            resultCode: null,
            message: json?.error?.message ?? `HMI server answered ${response.status}`,
            interId: null,
          }
    } catch {
      result = { ...base, ok: false, httpStatus: null, resultCode: null, message: 'The HMI server cannot be reached', interId: null }
    }
    setResults((current) => [result, ...current].slice(0, 30))
    // An accepted task is under way: the next one needs its own TaskID.
    if (result.ok && key === 'retrieve') setRetrieveForm((current) => ({ ...current, taskId: newTaskId() }))
    if (result.ok && key === 'store') setStoreForm((current) => ({ ...current, taskId: newTaskId() }))
    setSending(null)
    setTick((value) => value + 1)
  }

  const commandButton = (key: CommandKey, text: string, disabled = false) =>
    confirming === key ? (
      <span className="dev-confirm">
        Send {COMMANDS[key].label}?
        <button type="button" onClick={() => void sendCommand(key)}>Yes, send</button>
        <button type="button" onClick={() => setConfirming(null)}>Cancel</button>
      </span>
    ) : (
      <button type="button" className="dev-action dev-move" disabled={disabled || sending !== null} onClick={() => setConfirming(key)}>
        {sending === key ? 'Sending…' : text}
      </button>
    )

  const readingList = (reading: Reading, fields: string[]) =>
    !reading ? (
      <p className="dev-muted">Loading…</p>
    ) : reading.error ? (
      <p className="bad">{reading.error}</p>
    ) : (
      <dl>
        {fields.map((field) => (
          <Fragment key={field}>
            <dt>{field}</dt>
            <dd>{shown(reading.data?.[field])}</dd>
          </Fragment>
        ))}
      </dl>
    )

  // The ASRS field names still empty, shown next to a disabled Send button so
  // it is clear why it does nothing ("Use for Retrieve" leaves EndStation empty).
  const missingFields = (fields: readonly (readonly [string, string, string])[], form: Record<string, string>) =>
    fields.filter(([, key]) => !form[key]?.trim()).map(([label]) => label)
  const retrieveMissing = missingFields(RETRIEVE_FIELDS, retrieveForm)
  const storeMissing = missingFields(STORE_FIELDS, storeForm)
  const retrieveReady = retrieveMissing.length === 0
  const storeReady = storeMissing.length === 0

  const locations = storageLocations(profile.data)
  const palletCount = locations.filter((location) => location.occupied).length
  const shownLocations = locations
    .filter((location) => (storageFilter === 'pallets' ? location.occupied : storageFilter === 'free' ? !location.occupied : true))
    .sort((a, b) => a.locationId.localeCompare(b.locationId))

  // Retrieve this pallet from its cell.
  const pickForRetrieve = (location: StorageLocation) => {
    setRetrieveForm((current) => ({
      ...current,
      taskId: current.taskId || newTaskId(),
      palletCode: location.palletId,
      beginCell: cellFromLocation(location.locationId),
      endStation: current.endStation || END_STATION,
    }))
    setConfirming(null)
  }

  // Store into this free slot's level (PalletReturn takes a level, not a cell).
  // The pallet is the one last retrieved, unless one is typed in already.
  const pickForStore = (location: StorageLocation) => {
    setStoreForm((current) => ({
      ...current,
      taskId: current.taskId || newTaskId(),
      palletCode: current.palletCode || retrieveForm.palletCode,
      endLevel: location.level === null ? current.endLevel : String(location.level),
    }))
    setConfirming(null)
  }

  const lastCall = (call: LastCall | null) =>
    call ? `${call.endpoint} ${call.ok ? 'OK' : call.error ?? 'refused'} (${call.durationMs} ms, ${ago(call.at)})` : 'None since the server started'

  const checkList = (items: ConnectionCheck | undefined) =>
    items && (
      <ul className="dev-check">
        {items.map((item) => (
          <li key={item.name} className={item.ok ? 'good' : 'bad'}>
            {item.name}: {item.ok ? `OK (${item.durationMs} ms)` : `${item.status ?? ''} ${item.error ?? ''}`}
          </li>
        ))}
      </ul>
    )

  if (!open) {
    return (
      <button type="button" className="dev-fab" onClick={() => setOpen(true)} title="Developer panel: API requests and logs">
        <Wrench size={16} />
        DEV
      </button>
    )
  }

  const toggle = (id: number) => setExpanded((current) => (current === id ? null : id))

  return (
    <section className="dev-panel" role="dialog" aria-label="Developer panel">
      <header className="dev-head">
        <strong>
          <Wrench size={15} /> Developer panel
        </strong>
        <span className="dev-tools">
          {notice && <em>{notice}</em>}
          <label>
            <input type="checkbox" checked={auto} onChange={(event) => setAuto(event.target.checked)} /> Auto-refresh 2 s
          </label>
          <button type="button" onClick={() => setTick((value) => value + 1)} title="Refresh now">
            <RefreshCw size={14} />
          </button>
          <button type="button" onClick={() => void copyTab()} title="Copy this tab as JSON (to send to the developers)">
            <Copy size={14} />
          </button>
          <button type="button" onClick={() => setOpen(false)} title="Close">
            <X size={15} />
          </button>
        </span>
      </header>

      <nav className="dev-tabs">
        {TABS.map(([id, label]) => (
          <button key={id} type="button" className={tab === id ? 'active' : ''} onClick={() => switchTab(id)}>
            {label}
          </button>
        ))}
      </nav>

      {error && <p className="dev-error">{error}</p>}

      <div className="dev-body">
        {tab === 'overview' && (
          <div className="dev-overview">
            {!status ? (
              <p className="dev-muted">Loading…</p>
            ) : (
              <>
                <article>
                  <h4>HMI server</h4>
                  <dl>
                    <dt>Version</dt><dd>{status.version}</dd>
                    <dt>Server time</dt><dd>{new Date(status.serverTime).toLocaleString('en-GB')}</dd>
                    <dt>Running for</dt><dd>{Math.floor(status.uptimeSeconds / 60)} min</dd>
                    <dt>Database</dt><dd className={status.database.ok ? 'good' : 'bad'}>{status.database.ok ? 'OK' : status.database.error}</dd>
                  </dl>
                </article>
                <article>
                  <h4>Robot API: SEER M4 → HMI</h4>
                  <dl>
                    <dt>State</dt>
                    <dd className={status.robotApi.enabled ? 'good' : 'bad'}>
                      {status.robotApi.enabled ? `On (${status.robotApi.keyCount} key${status.robotApi.keyCount === 1 ? '' : 's'})` : 'Off: ROBOT_API_KEYS is empty'}
                    </dd>
                    <dt>Address</dt>
                    <dd>
                      {status.robotApi.publicUrl ??
                        (status.robotApi.hostUrls.length > 0 ? status.robotApi.hostUrls.join(' · ') : 'http://<this PC IP>:8090/api/robot/v1')}
                    </dd>
                    <dt>Last call</dt>
                    <dd>
                      {status.traffic.lastRobotRequest
                        ? `${status.traffic.lastRobotRequest.method} ${status.traffic.lastRobotRequest.path} → ${status.traffic.lastRobotRequest.status}, ${ago(status.traffic.lastRobotRequest.at)} from ${status.traffic.lastRobotRequest.ip ?? '?'}`
                        : 'None received since the server started'}
                    </dd>
                  </dl>
                </article>
                <article>
                  <h4>HMI → Mao Yuan ASRS</h4>
                  <dl>
                    <dt>Address</dt>
                    <dd className={status.asrs.configured ? '' : 'bad'}>{status.asrs.baseUrl ?? 'Not set: ASRS_BASE_URL is empty'}</dd>
                    <dt>Status reads</dt><dd>{status.asrs.statusMethod} (ASRS_STATUS_METHOD)</dd>
                    <dt>IDs</dt><dd>{Object.entries(status.asrs.ids).map(([key, value]) => `${key} ${value}`).join(' · ')}</dd>
                    <dt>Last call</dt>
                    <dd className={status.traffic.lastAsrsCall ? (status.traffic.lastAsrsCall.ok ? 'good' : 'bad') : ''}>
                      {lastCall(status.traffic.lastAsrsCall)}
                    </dd>
                  </dl>
                  <button type="button" className="dev-action" onClick={() => void runCheck('asrs')} disabled={checking !== null}>
                    {checking === 'asrs' ? 'Checking…' : 'Test ASRS connection (status reads only, nothing moves)'}
                  </button>
                  {checkList(checks.asrs)}
                </article>
                <article>
                  <h4>HMI → SEER M4</h4>
                  <dl>
                    <dt>Address</dt>
                    <dd className={status.m4.configured ? '' : 'bad'}>
                      {status.m4.configured ? status.m4.baseUrl : `Not set: ${status.m4.missing.join(', ')}`}
                    </dd>
                    <dt>Scene</dt><dd>{status.m4.scene ?? '—'}</dd>
                    <dt>Robots</dt>
                    <dd className={typeof status.m4.robots === 'string' ? 'bad' : ''}>
                      {typeof status.m4.robots === 'string'
                        ? status.m4.robots
                        : status.m4.robots.map((robot) => `${robot.robotId} = ${robot.m4Name}`).join(' · ')}
                    </dd>
                    <dt>Status poll</dt>
                    <dd className={status.m4.poll.ok === null ? '' : status.m4.poll.ok ? 'good' : 'bad'}>
                      {!status.m4.poll.running
                        ? 'Off'
                        : status.m4.poll.ok === null
                          ? 'Starting…'
                          : status.m4.poll.ok
                            ? `OK every ${(status.m4.poll.intervalMs ?? 0) / 1000} s; online: ${status.m4.poll.robotsOnline.join(', ') || 'none'}`
                            : `${status.m4.poll.error}${status.m4.poll.lastOkAt ? ` (last OK ${ago(status.m4.poll.lastOkAt)})` : ''}`}
                    </dd>
                    <dt>Last call</dt>
                    <dd className={status.traffic.lastM4Call ? (status.traffic.lastM4Call.ok ? 'good' : 'bad') : ''}>
                      {lastCall(status.traffic.lastM4Call)}
                    </dd>
                  </dl>
                  <button type="button" className="dev-action" onClick={() => void runCheck('m4')} disabled={checking !== null}>
                    {checking === 'm4' ? 'Checking…' : 'Test M4 connection (reads only, no robot moves or stops)'}
                  </button>
                  {checkList(checks.m4)}
                </article>
                <article>
                  <h4>Last 5 minutes</h4>
                  <dl>
                    <dt>Requests</dt><dd>{status.traffic.last5Minutes.requests}</dd>
                    <dt>From robots / M4</dt><dd>{status.traffic.last5Minutes.robotRequests}</dd>
                    <dt>Errors (4xx/5xx)</dt><dd className={status.traffic.last5Minutes.errors ? 'warn' : ''}>{status.traffic.last5Minutes.errors}</dd>
                    <dt>MQTT</dt><dd>{status.mqtt.configured ? 'Configured' : 'Not configured'}</dd>
                  </dl>
                </article>
              </>
            )}
          </div>
        )}

        {tab === 'equipment' && (
          <>
            <p className="dev-warning">
              These buttons move the real equipment. Use them only with someone at the equipment and the area clear.
              Accepted (ResultCode 0) means the ASRS took the command, not that the move has finished: watch the status
              below. The HMI → ASRS tab shows exactly what was sent and received.
            </p>
            <p className="dev-muted dev-asrs-line">
              ASRS:{' '}
              {!status ? (
                'Loading…'
              ) : status.asrs.configured ? (
                `${status.asrs.baseUrl} · status reads ${status.asrs.statusMethod} · LiftId ${status.asrs.ids.scissorLift} · ShutterDoorId ${status.asrs.ids.shutterDoor}`
              ) : (
                <span className="bad">not set. Put ASRS_BASE_URL in .env, then run start-hmi.bat again</span>
              )}
            </p>
            <div className="dev-overview">
              <article>
                <h4>Scissor lift</h4>
                {readingList(lift, LIFT_FIELDS)}
                <div className="dev-buttons">
                  {commandButton('lift-up', 'Lift UP')}
                  {commandButton('lift-down', 'Lift DOWN')}
                </div>
              </article>
              <article>
                <h4>Shutter door</h4>
                {readingList(shutter, SHUTTER_FIELDS)}
                <div className="dev-buttons">
                  {commandButton('shutter-open', 'Open door')}
                  {commandButton('shutter-close', 'Close door')}
                </div>
              </article>
              <article>
                <h4>Retrieve pallet: storage cell → station (Pallet)</h4>
                <div className="dev-form">
                  {RETRIEVE_FIELDS.map(([label, key, example]) => (
                    <label key={key}>
                      <span>{label}</span>
                      <input
                        value={retrieveForm[key]}
                        placeholder={example}
                        maxLength={100}
                        onChange={(event) => setRetrieveForm((current) => ({ ...current, [key]: event.target.value }))}
                      />
                    </label>
                  ))}
                </div>
                <div className="dev-buttons">
                  {commandButton('retrieve', 'Send Retrieve', !retrieveReady)}
                  {!retrieveReady && <span className="dev-muted-inline">Fill in {retrieveMissing.join(', ')} first</span>}
                </div>
              </article>
              <article>
                <h4>Store pallet: station → storage level (PalletReturn)</h4>
                <div className="dev-form">
                  {STORE_FIELDS.map(([label, key, example]) => (
                    <label key={key}>
                      <span>{label}</span>
                      <input
                        value={storeForm[key]}
                        placeholder={example}
                        maxLength={100}
                        onChange={(event) => setStoreForm((current) => ({ ...current, [key]: event.target.value }))}
                      />
                    </label>
                  ))}
                </div>
                <div className="dev-buttons">
                  {commandButton('store', 'Send Store', !storeReady)}
                  {!storeReady && <span className="dev-muted-inline">Fill in {storeMissing.join(', ')} first</span>}
                </div>
              </article>
            </div>

            <h4 className="dev-subhead">
              Pallets in the ASRS (ASRSProfile, every 5 s){' '}
              {locations.length > 0 && <span className="dev-muted-inline">{palletCount} pallets · {locations.length - palletCount} free · {locations.length} locations</span>}
            </h4>
            <div className="dev-filter">
              <span className="dev-segment">
                {(['all', 'pallets', 'free'] as const).map((value) => (
                  <button key={value} type="button" className={storageFilter === value ? 'active' : ''} onClick={() => setStorageFilter(value)}>
                    {value === 'all' ? 'All' : value === 'pallets' ? 'Pallets' : 'Free slots'}
                  </button>
                ))}
              </span>
              <span className="dev-muted-inline">
                Retrieve fills PalletCode and BeginCell (LocationId backwards in pairs, 011110 → 10-11-01) and EndStation ST-01. Store here fills EndLevel.
              </span>
            </div>
            {!profile.data ? (
              <p className={profile.state === 'checking' ? 'dev-muted' : 'bad'}>{profile.state === 'checking' ? 'Reading the ASRS profile…' : profile.detail}</p>
            ) : locations.length === 0 ? (
              <p className="dev-muted">The ASRS profile has no StorageLocations.</p>
            ) : (
              <table className="dev-table dev-storage">
                <thead>
                  <tr><th>Location</th><th>Pallet</th><th>Row</th><th>Depth</th><th>Weight</th><th>Status</th><th /></tr>
                </thead>
                <tbody>
                  {[...new Set(shownLocations.map((location) => location.level))].map((level) => {
                    const onLevel = locations.filter((location) => location.level === level)
                    const pallets = onLevel.filter((location) => location.occupied).length
                    return (
                      <Fragment key={level ?? 'none'}>
                        <tr className="dev-level-row">
                          <td colSpan={7}>
                            Level {level ?? '?'} · {onLevel.length} locations · {pallets} pallets · {onLevel.length - pallets} free
                          </td>
                        </tr>
                        {shownLocations
                          .filter((location) => location.level === level)
                          .map((location) => {
                            const picked = location.occupied
                              ? retrieveForm.beginCell === cellFromLocation(location.locationId)
                              : storeForm.endLevel !== '' && storeForm.endLevel === String(location.level)
                            return (
                              <tr key={location.locationId} className={picked ? 'dev-picked' : undefined}>
                                <td>{location.locationId}</td>
                                <td>{location.palletId || '—'}</td>
                                <td>{location.row ?? '—'}</td>
                                <td>{location.depth ?? '—'}</td>
                                <td>{location.weightKg === null ? '—' : `${location.weightKg} kg`}</td>
                                <td className={location.occupied ? '' : 'good'}>{location.occupied ? 'Occupied' : 'Available'}</td>
                                <td>
                                  {location.occupied ? (
                                    <button type="button" className="dev-pick" onClick={() => pickForRetrieve(location)}>Use for Retrieve</button>
                                  ) : (
                                    <button type="button" className="dev-pick" onClick={() => pickForStore(location)}>Store here</button>
                                  )}
                                </td>
                              </tr>
                            )
                          })}
                      </Fragment>
                    )
                  })}
                </tbody>
              </table>
            )}

            <h4 className="dev-subhead">Commands sent from this panel</h4>
            <table className="dev-table">
              <thead>
                <tr><th>Time</th><th>Command</th><th>Result</th><th>HTTP</th><th>InterId</th></tr>
              </thead>
              <tbody>
                {results.map((row) => (
                  <Fragment key={row.id}>
                    <tr className="dev-row" onClick={() => toggle(row.id)}>
                      <td>{time(row.at)}</td>
                      <td>{COMMANDS[row.command].label}</td>
                      <td className={`dev-path ${row.ok ? 'good' : 'bad'}`}>
                        {row.resultCode !== null ? `${row.resultCode} ` : ''}
                        {row.message}
                      </td>
                      <td>{row.httpStatus ?? '—'}</td>
                      <td>{row.interId ?? '—'}</td>
                    </tr>
                    {expanded === row.id && (
                      <tr className="dev-detail">
                        <td colSpan={5}>
                          <p>POST {COMMANDS[row.command].path}</p>
                          <pre>{pretty(row.sent)}</pre>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
            {results.length === 0 && <p className="dev-muted">No commands sent from this panel yet.</p>}
          </>
        )}

        {(tab === 'robot' || tab === 'requests') && (
          <>
            <div className="dev-filter">
              <label>
                <input type="checkbox" checked={errorsOnly} onChange={(event) => setErrorsOnly(event.target.checked)} /> Errors only
              </label>
              {confirmClear ? (
                <span>
                  Clear the request history? <button type="button" onClick={() => void clearJournal()}>Yes, clear</button>
                  <button type="button" onClick={() => setConfirmClear(false)}>Cancel</button>
                </span>
              ) : (
                <button type="button" onClick={() => setConfirmClear(true)}>
                  <Trash2 size={13} /> Clear history
                </button>
              )}
            </div>
            <table className="dev-table">
              <thead>
                <tr><th>Time</th><th>Method</th><th>Path</th><th>Status</th><th>ms</th><th>From</th></tr>
              </thead>
              <tbody>
                {incoming.map((row) => (
                  <Fragment key={row.id}>
                    <tr className="dev-row" onClick={() => toggle(row.id)}>
                      <td>{time(row.at)}</td>
                      <td>{row.method}</td>
                      <td className="dev-path">{row.path}</td>
                      <td className={statusClass(row.status)}>{row.status}</td>
                      <td>{row.durationMs}</td>
                      <td>{row.ip ?? '—'}</td>
                    </tr>
                    {expanded === row.id && (
                      <tr className="dev-detail">
                        <td colSpan={6}>
                          <p>{row.userAgent ?? 'no user agent'} · API key {row.apiKeySent ? 'sent' : 'not sent'}</p>
                          <div className="dev-json">
                            <div><b>Request</b><pre>{pretty(row.requestBody)}</pre></div>
                            <div><b>Response</b><pre>{pretty(row.responseBody)}</pre></div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
            {incoming.length === 0 && (
              <p className="dev-muted">
                {tab === 'robot'
                  ? 'No calls from SEER M4 or robots yet. They arrive on port 8090 at /api/robot/v1.'
                  : 'No requests recorded yet.'}
              </p>
            )}
          </>
        )}

        {(tab === 'asrs' || tab === 'm4') && (
          <>
            <table className="dev-table">
              <thead>
                <tr><th>Time</th><th>Endpoint</th><th>Result</th><th>HTTP</th><th>ms</th><th>By</th></tr>
              </thead>
              <tbody>
                {outgoing.map((row) => {
                  const reply = row.response as { ResultCode?: number; ResultMessage?: string } | null
                  return (
                    <Fragment key={row.id}>
                      <tr className="dev-row" onClick={() => toggle(row.id)}>
                        <td>{time(row.at)}</td>
                        <td>{row.endpoint}</td>
                        <td className={row.ok ? 'good' : 'bad'}>
                          {row.error ?? (row.target === 'asrs' && reply ? `${reply.ResultCode} ${reply.ResultMessage ?? ''}` : 'OK')}
                        </td>
                        <td>{row.httpStatus ?? '—'}</td>
                        <td>{row.durationMs}</td>
                        <td>{row.actor}</td>
                      </tr>
                      {expanded === row.id && (
                        <tr className="dev-detail">
                          <td colSpan={6}>
                            <p>{row.method} {row.url}</p>
                            <div className="dev-json">
                              <div><b>Sent</b><pre>{pretty(row.request)}</pre></div>
                              <div><b>Received</b><pre>{pretty(row.response)}</pre></div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  )
                })}
              </tbody>
            </table>
            {outgoing.length === 0 && (
              <p className="dev-muted">
                {tab === 'asrs'
                  ? 'No calls to the ASRS yet. Use “Test ASRS connection” on the Overview tab.'
                  : 'No calls to M4 yet. Set the M4_* settings, or use “Test M4 connection” on the Overview tab.'}
              </p>
            )}
          </>
        )}

        {tab === 'logs' && (
          <>
            <table className="dev-table">
              <thead>
                <tr><th>Time</th><th>Level</th><th>Source</th><th>Actor</th><th>Message</th></tr>
              </thead>
              <tbody>
                {logs.map((row) => (
                  <Fragment key={row.id}>
                    <tr className="dev-row" onClick={() => toggle(row.id)}>
                      <td>{time(row.timestamp)}</td>
                      <td className={row.level === 'error' ? 'bad' : row.level === 'warn' ? 'warn' : ''}>{row.level}</td>
                      <td>{row.source}</td>
                      <td>{row.actor}</td>
                      <td className="dev-path">{row.message}</td>
                    </tr>
                    {expanded === row.id && (
                      <tr className="dev-detail">
                        <td colSpan={5}><pre>{pretty(row.details)}</pre></td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
            {logs.length === 0 && <p className="dev-muted">The server log is empty.</p>}
          </>
        )}

        {tab === 'events' && (
          <>
            <table className="dev-table">
              <thead>
                <tr><th>Time</th><th>Robot</th><th>Event</th><th>Location</th><th>Pallet</th></tr>
              </thead>
              <tbody>
                {events.map((row) => (
                  <Fragment key={row.id}>
                    <tr className="dev-row" onClick={() => toggle(row.id)}>
                      <td>{typeof row.receivedAt === 'string' ? time(row.receivedAt) : '—'}</td>
                      <td>{String(row.robotId ?? '—')}</td>
                      <td>{String(row.event ?? '—')}</td>
                      <td>{String(row.location ?? '—')}</td>
                      <td>{String(row.palletId ?? '—')}</td>
                    </tr>
                    {expanded === row.id && (
                      <tr className="dev-detail">
                        <td colSpan={5}><pre>{pretty(row)}</pre></td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
            {events.length === 0 && <p className="dev-muted">No robot events received yet.</p>}
          </>
        )}
      </div>
    </section>
  )
}
