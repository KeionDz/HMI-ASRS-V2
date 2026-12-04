import { Fragment, useEffect, useState } from 'react'
import { Copy, RefreshCw, Trash2, Wrench, X } from 'lucide-react'
import './DevPanel.css'

// Developer panel: the floating DEV button (as in HMI V1 and V3). Shows what
// the HMI server received (operator screen, SEER M4, Postman), what it sent to
// the Mao Yuan ASRS and to SEER M4, its log, and its configuration. Everything comes from
// /api/dev/*, which the backend switches off with DEV_PANEL_ENABLED=false;
// the button is then hidden.

type Tab = 'overview' | 'robot' | 'requests' | 'asrs' | 'm4' | 'logs' | 'events'

const TABS: Array<[Tab, string]> = [
  ['overview', 'Overview'],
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
  asrs: { configured: boolean; baseUrl: string | null; timeoutMs: number; ids: Record<string, string> }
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
  }

  const currentRows = (): unknown => {
    switch (tab) {
      case 'overview':
        return { status, checks }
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
