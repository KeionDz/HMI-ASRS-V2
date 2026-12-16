import { useSyncExternalStore } from 'react'

// Live equipment status for the operator screens, read through the HMI
// server's /api/devices routes, which call the Mao Yuan ASRS. Each device has
// one poller, shared by every component that shows it (top bar, health
// lists, the Shutter + Lift screen), and it runs only while at least one of
// them is on screen.

export const ASRS_PROFILE = '/api/devices/asrs-profile'
export const SCISSOR_LIFT = '/api/devices/scissor-lift'
export const SHUTTER_DOOR = '/api/devices/shutter-door'
// Pallet commands: Pallet (§3.1) and PalletReturn (§3.2).
export const ASRS_RETRIEVE = '/api/devices/asrs/retrieve'
export const ASRS_STORE = '/api/devices/asrs/store'

// The interface document polls the ASRS profile every 5 s (§7.1) and the lift
// and door "every few seconds" when nothing is moving.
const INTERVAL_MS: Record<string, number> = {
  [ASRS_PROFILE]: 5_000,
  [SCISSOR_LIFT]: 2_000,
  [SHUTTER_DOOR]: 2_000,
}

export type LinkState = 'checking' | 'online' | 'offline' | 'not-configured' | 'no-status'

export type LiveReading = {
  state: LinkState
  // Short text for a status chip, e.g. "Online".
  label: string
  // Why, for a tooltip or a line under the status.
  detail: string
  // The ASRS status fields from the last read, or null when it failed.
  data: Record<string, unknown> | null
  // Time of the last successful read (ms), kept across failures.
  updatedAt: number | null
}

const CHECKING: LiveReading = {
  state: 'checking',
  label: 'Checking…',
  detail: 'Reading the status from the ASRS',
  data: null,
  updatedAt: null,
}

type ErrorBody = { error?: { message?: string } } | null

// HTTP answer of /api/devices/* → reading. 503 = ASRS_BASE_URL not set,
// 502/504 = ASRS unreachable or no answer, 502 "refused"/"invalid reply" =
// the ASRS answered but gave no usable status (e.g. the endpoint does not
// exist on its side yet).
function interpret(status: number, body: unknown, previous: LiveReading): LiveReading {
  if (status >= 200 && status < 300) {
    const data = ((body as { data?: unknown } | null)?.data ?? {}) as Record<string, unknown>
    if (data.Online === false) {
      return { state: 'offline', label: 'Offline', detail: 'The ASRS reports this controller offline', data, updatedAt: Date.now() }
    }
    return { state: 'online', label: 'Online', detail: 'Status read from the ASRS', data, updatedAt: Date.now() }
  }
  const message = (body as ErrorBody)?.error?.message ?? `HMI server answered ${status}`
  const failed = { data: null, detail: message, updatedAt: previous.updatedAt }
  if (status === 503) return { ...failed, state: 'not-configured', label: 'Not configured' }
  if ((status === 502 || status === 504) && !/refused|invalid reply/i.test(message)) {
    return { ...failed, state: 'offline', label: 'Offline' }
  }
  return { ...failed, state: 'no-status', label: 'No status' }
}

type Poller = {
  reading: LiveReading
  listeners: Set<() => void>
  timer: number | null
  busy: boolean
  subscribe: (listener: () => void) => () => void
}

const pollers = new Map<string, Poller>()

async function poll(path: string, poller: Poller) {
  // An ASRS that does not answer takes up to 8 s; never stack reads.
  if (poller.busy) return
  poller.busy = true
  let next: LiveReading
  try {
    const response = await fetch(path, { cache: 'no-store' })
    const body: unknown = await response.json().catch(() => null)
    next = interpret(response.status, body, poller.reading)
  } catch {
    next = {
      state: 'offline',
      label: 'No HMI server',
      detail: 'The HMI server cannot be reached',
      data: null,
      updatedAt: poller.reading.updatedAt,
    }
  }
  poller.busy = false
  poller.reading = next
  poller.listeners.forEach((listener) => listener())
}

function pollerFor(path: string): Poller {
  const existing = pollers.get(path)
  if (existing) return existing
  const poller: Poller = {
    reading: CHECKING,
    listeners: new Set(),
    timer: null,
    busy: false,
    subscribe: (listener) => {
      poller.listeners.add(listener)
      if (poller.timer === null) {
        const interval = INTERVAL_MS[path] ?? 5_000
        const stale = poller.reading.updatedAt === null || Date.now() - poller.reading.updatedAt >= interval
        if (stale) void poll(path, poller)
        poller.timer = window.setInterval(() => void poll(path, poller), interval)
      }
      return () => {
        poller.listeners.delete(listener)
        if (poller.listeners.size === 0 && poller.timer !== null) {
          window.clearInterval(poller.timer)
          poller.timer = null
        }
      }
    },
  }
  pollers.set(path, poller)
  return poller
}

const IDLE: LiveReading = { ...CHECKING }
const noSubscribe = () => () => {}

// The live status of one device. `enabled = false` (e.g. a screen that is not
// shown) reads nothing and returns a "Checking…" reading.
export function useLiveDevice(path: string, enabled = true): LiveReading {
  const poller = pollerFor(path)
  return useSyncExternalStore(enabled ? poller.subscribe : noSubscribe, () => (enabled ? poller.reading : IDLE))
}

// Reads a device again now, e.g. right after a command.
export function refreshDevice(path: string): void {
  void poll(path, pollerFor(path))
}

export type CommandOutcome = { ok: boolean; text: string }

// Sends one equipment command. 200 = accepted by the ASRS (the move has
// started, not finished), 409 = refused by the ASRS or another command is
// still being sent; either way the ASRS's code and message are returned.
// `fields` is the request body of a pallet command (asrs/retrieve, asrs/store).
export async function sendDeviceCommand(path: string, fields: Record<string, string> = {}): Promise<CommandOutcome> {
  try {
    const response = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...fields, actor: 'operator' }),
      cache: 'no-store',
    })
    const body = (await response.json().catch(() => null)) as
      | { data?: { accepted: boolean; resultCode: number; resultMessage: string }; error?: { message?: string } }
      | null
    const data = body?.data
    if (data) {
      return data.accepted
        ? { ok: true, text: 'Accepted by the ASRS' }
        : { ok: false, text: `Refused by the ASRS (${data.resultCode}): ${data.resultMessage || 'no reason given'}` }
    }
    return { ok: false, text: body?.error?.message ?? `HMI server answered ${response.status}` }
  } catch {
    return { ok: false, text: 'The HMI server cannot be reached' }
  }
}

// CSS class for a chip or health row: green when online, red when offline,
// grey otherwise (checking, not configured, no status).
export function linkClass(reading: LiveReading, greyClass: string): string | undefined {
  if (reading.state === 'online') return undefined
  return reading.state === 'offline' ? `${greyClass} offline` : greyClass
}

export const text = (value: unknown): string =>
  typeof value === 'string' ? value.trim() : typeof value === 'number' ? String(value) : ''

// One storage location from ASRSProfile (§5.11), e.g. LocationId 031110 =
// level 03, row 11, depth 10.
export type StorageLocation = {
  locationId: string
  palletId: string
  occupied: boolean
  level: number | null
  row: number | null
  depth: number | null
  weightKg: number | null
}

export function storageLocations(profile: Record<string, unknown> | null): StorageLocation[] {
  const list = profile?.StorageLocations
  if (!Array.isArray(list)) return []
  const number = (value: unknown) => (typeof value === 'number' ? value : typeof value === 'string' && value.trim() && !Number.isNaN(Number(value)) ? Number(value) : null)
  return list
    .filter((item): item is Record<string, unknown> => item !== null && typeof item === 'object')
    .map((item) => {
      const palletId = typeof item.PalletId === 'string' ? item.PalletId.trim() : ''
      return {
        locationId: String(item.LocationId ?? ''),
        palletId,
        occupied: String(item.Status ?? '').toLowerCase() === 'occupied' || palletId !== '',
        level: number(item.Level),
        row: number(item.Row),
        depth: number(item.Depth),
        weightKg: number(item.WeightKg),
      }
    })
}

// The Pallet command wants BeginCell as depth-row-level, the profile's
// LocationId (level, row, depth) read backwards in pairs: 011110 → 10-11-01.
// Confirmed on site 10 Dec 2026 (PALLET-027 retrieved from 10-11-01; 011115
// and 01-11-15 were refused).
export const cellFromLocation = (locationId: string) =>
  /^\d{6}$/.test(locationId) ? `${locationId.slice(4)}-${locationId.slice(2, 4)}-${locationId.slice(0, 2)}` : locationId

// The station at Park Royal: EndStation of a retrieve, confirmed on site
// 10 Dec 2026. Also the starting BeginStation of a store, which the operator
// can change (not confirmed for PalletReturn yet).
export const ASRS_STATION = 'ST-01'

// A TaskID for a pallet command, e.g. HMI-20261210-104512 (§3.3 leaves the
// value to the HMI).
export const newTaskId = () => {
  const now = new Date()
  const pad = (value: number) => String(value).padStart(2, '0')
  return `HMI-${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`
}
