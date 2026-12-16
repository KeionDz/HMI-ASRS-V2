import { useState } from 'react'
import { ArrowDownToLine, ArrowUpFromLine, Package, X } from 'lucide-react'
import './StorageView.css'
import {
  ASRS_PROFILE,
  ASRS_RETRIEVE,
  ASRS_STATION,
  ASRS_STORE,
  cellFromLocation,
  newTaskId,
  refreshDevice,
  sendDeviceCommand,
  storageLocations,
  useLiveDevice,
  type CommandOutcome,
  type StorageLocation,
} from '../api/liveDevices'

// The ASRS storage, live: every location and pallet from ASRSProfile (§5.11),
// read every 5 s, and the two pallet commands, each after a confirmation:
// retrieve (Pallet, §3.1) from an occupied cell to the station, and store
// (PalletReturn, §3.2) from the station into a level, where the ASRS picks
// the cell. The ASRS answers as soon as it takes a task, and may only have
// queued it (10 Dec 2026), so a task shows as done only once the profile
// shows the pallet moved.

type Kind = 'retrieve' | 'store'

// A command waiting for the operator's confirmation.
type Draft = {
  kind: Kind
  palletId: string
  locationId: string
  level: number
  fields: Record<string, string>
}

// A command the ASRS accepted from this screen. `done` stays true once a
// profile has shown it done, so storing the pallet back into the same cell
// does not reopen its retrieve.
type Task = Draft & { taskId: string; at: number; done: boolean }

const clock = (ms: number) => new Date(ms).toLocaleTimeString('en-GB', { hour12: false })

// Done once the profile shows it: the pallet has left its cell (retrieve) or
// is stored somewhere (store). An empty list (profile not read) shows nothing.
function taskDone(task: Task, locations: StorageLocation[]): boolean {
  if (task.done) return true
  if (locations.length === 0) return false
  if (task.kind === 'retrieve') {
    const cell = locations.find((location) => location.locationId === task.locationId)
    return !cell || cell.palletId !== task.palletId
  }
  return locations.some((location) => location.palletId === task.palletId)
}

export default function StorageView({ active }: { active: boolean }) {
  const profile = useLiveDevice(ASRS_PROFILE, active)
  const [chosenLevel, setChosenLevel] = useState<number | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  // null until the operator types one: the store form then offers outPallet.
  const [storePallet, setStorePallet] = useState<string | null>(null)
  const [storeStation, setStoreStation] = useState(ASRS_STATION)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [sending, setSending] = useState(false)
  const [outcome, setOutcome] = useState<CommandOutcome | null>(null)
  const [tasks, setTasks] = useState<Task[]>([])
  const [checkedAt, setCheckedAt] = useState(profile.updatedAt)

  const locations = storageLocations(profile.data)
  // Each new profile read marks the tasks it shows done.
  if (profile.updatedAt !== checkedAt) {
    setCheckedAt(profile.updatedAt)
    if (tasks.some((task) => !task.done && taskDone(task, locations))) {
      setTasks(tasks.map((task) => (taskDone(task, locations) ? { ...task, done: true } : task)))
    }
  }
  const levels = [...new Set(locations.map((location) => location.level).filter((value): value is number => value !== null))].sort((a, b) => a - b)
  const level = chosenLevel !== null && levels.includes(chosenLevel) ? chosenLevel : (levels[0] ?? null)
  const onLevel = locations.filter((location) => location.level === level)
  const rows = [...new Set(onLevel.map((location) => location.row))].sort((a, b) => (a ?? 0) - (b ?? 0))
  const pallets = onLevel.filter((location) => location.occupied).length
  const selected = locations.find((location) => location.locationId === selectedId) ?? null

  const openTasks = tasks.filter((task) => !taskDone(task, locations))
  const retrieving = (location: StorageLocation) =>
    openTasks.some((task) => task.kind === 'retrieve' && task.locationId === location.locationId)
  // The pallet to store back: the latest one retrieved from this screen that
  // is not in storage now.
  const outPallet =
    tasks.find((task) => task.kind === 'retrieve' && !locations.some((location) => location.palletId === task.palletId))?.palletId ?? ''
  const storeValue = storePallet ?? outPallet
  const storeCode = storeValue.trim()
  const alreadyStored = storeCode === '' ? undefined : locations.find((location) => location.palletId === storeCode)

  function changeLevel(next: number) {
    setChosenLevel(next)
    setSelectedId(null)
    setOutcome(null)
  }

  function selectSlot(location: StorageLocation) {
    setSelectedId(location.locationId)
    setOutcome(null)
  }

  function prepareRetrieve(location: StorageLocation) {
    setOutcome(null)
    setDraft({
      kind: 'retrieve',
      palletId: location.palletId,
      locationId: location.locationId,
      level: location.level ?? 0,
      fields: {
        taskId: newTaskId(),
        palletCode: location.palletId,
        beginCell: cellFromLocation(location.locationId),
        endStation: ASRS_STATION,
      },
    })
  }

  function prepareStore(location: StorageLocation) {
    setOutcome(null)
    if (!storeCode || !storeStation.trim() || location.level === null) {
      setOutcome({ ok: false, text: 'Enter the pallet code and the station it is picked up from.' })
      return
    }
    if (alreadyStored) {
      setOutcome({ ok: false, text: `${storeCode} is already stored in ${alreadyStored.locationId}.` })
      return
    }
    setDraft({
      kind: 'store',
      palletId: storeCode,
      locationId: '',
      level: location.level,
      fields: {
        taskId: newTaskId(),
        palletCode: storeCode,
        beginStation: storeStation.trim(),
        endLevel: String(location.level),
      },
    })
  }

  async function send(command: Draft) {
    setDraft(null)
    setSending(true)
    setOutcome(null)
    const result = await sendDeviceCommand(command.kind === 'retrieve' ? ASRS_RETRIEVE : ASRS_STORE, command.fields)
    if (result.ok) {
      setTasks((current) => [{ ...command, taskId: command.fields.taskId, at: Date.now(), done: false }, ...current].slice(0, 10))
      setOutcome({ ok: true, text: `${command.kind === 'retrieve' ? 'Retrieve' : 'Store'} of ${command.palletId} accepted by the ASRS. The grid updates when the ASRS reports the pallet moved.` })
      if (command.kind === 'store') setStorePallet(null)
    } else {
      setOutcome(result)
    }
    setSending(false)
    refreshDevice(ASRS_PROFILE)
  }

  const slotStatus = (location: StorageLocation) =>
    retrieving(location) ? 'pending' : location.occupied ? 'occupied' : 'available'

  return (
    <div className="st-layout">
      <main className="st-main">
        <header className="st-heading">
          <div>
            <small>STORAGE LOCATIONS · LIVE FROM THE ASRS</small>
            <h2>
              {level === null ? 'Pallet Grid' : `Pallet Grid — Level ${level}`}
              {level !== null && <span className="st-heading-count"> · {pallets} pallets · {onLevel.length - pallets} free</span>}
            </h2>
          </div>

          <div className="st-levels">
            {levels.map((item) => (
              <button key={item} type="button" className={level === item ? 'active' : ''} onClick={() => changeLevel(item)}>
                L{item}
              </button>
            ))}
          </div>
        </header>

        <div className="st-legend">
          <span><i className="available" /> Available</span>
          <span><i className="occupied" /> Occupied</span>
          <span><i className="pending" /> Retrieve in progress</span>
        </div>

        {!profile.data ? (
          <p className="no-data-yet" title={profile.detail}>
            {profile.state === 'checking' ? 'Reading the storage from the ASRS…' : `ASRS storage not available (${profile.label}): ${profile.detail}`}
          </p>
        ) : locations.length === 0 ? (
          <p className="no-data-yet">The ASRS profile lists no storage locations.</p>
        ) : (
          <div className="st-grid-area">
            {rows.map((row) => (
              <section className="st-row" key={row ?? 'none'}>
                <small>ROW {row ?? '?'}</small>
                <div className="st-slot-row">
                  {onLevel
                    .filter((location) => location.row === row)
                    .sort((a, b) => (a.depth ?? 0) - (b.depth ?? 0))
                    .map((location) => {
                      const isSelected = selectedId === location.locationId
                      return (
                        <button
                          key={location.locationId}
                          type="button"
                          title={`${location.locationId}${location.palletId ? ` · ${location.palletId}` : ' · free'}`}
                          className={['st-slot', slotStatus(location), isSelected ? 'selected' : ''].join(' ')}
                          onClick={() => selectSlot(location)}
                          aria-pressed={isSelected}
                        >
                          <i className="st-dot" />
                          <span>D{location.depth ?? '?'}</span>
                          <strong>{location.palletId || 'FREE'}</strong>
                        </button>
                      )
                    })}
                </div>
              </section>
            ))}
          </div>
        )}
      </main>

      <aside className="st-side">
        {!selected ? (
          <div className="st-empty-panel">
            <Package size={28} />
            <strong>Select a Cell</strong>
            <p>
              {profile.data
                ? 'Tap a pallet to retrieve it to the station, or a free cell to store a pallet on that level.'
                : 'The grid appears once the ASRS profile can be read.'}
            </p>
          </div>
        ) : (
          <div className="st-control">
            <small className="st-eyebrow">STORAGE CELL · {selected.locationId} · {cellFromLocation(selected.locationId)}</small>
            <h2>{selected.palletId || 'Free cell'}</h2>

            <span className={`st-status ${slotStatus(selected)}`}>
              {retrieving(selected) ? 'RETRIEVE IN PROGRESS' : selected.occupied ? 'OCCUPIED' : 'AVAILABLE'}
            </span>

            <div className="st-stats">
              <div><small>Level</small><strong>{selected.level ?? '—'}</strong></div>
              <div><small>Row</small><strong>{selected.row ?? '—'}</strong></div>
              <div><small>Depth</small><strong>{selected.depth ?? '—'}</strong></div>
              <div><small>Weight</small><strong>{selected.weightKg === null ? '—' : `${selected.weightKg} kg`}</strong></div>
            </div>

            {selected.occupied ? (
              <button
                type="button"
                className="st-manage-btn st-command-btn"
                disabled={sending || retrieving(selected)}
                onClick={() => prepareRetrieve(selected)}
              >
                <ArrowDownToLine size={15} />
                Retrieve to {ASRS_STATION}
              </button>
            ) : (
              <div className="st-manage-panel">
                <h3>STORE A PALLET ON LEVEL {selected.level ?? '?'}</h3>
                <label>
                  Pallet code
                  <input
                    value={storeValue}
                    placeholder="e.g. PALLET-027"
                    maxLength={100}
                    onChange={(event) => setStorePallet(event.target.value)}
                  />
                </label>
                <label>
                  From station
                  <input value={storeStation} maxLength={100} onChange={(event) => setStoreStation(event.target.value)} />
                </label>
                <p>The ASRS chooses the free cell on this level.</p>
                <button
                  type="button"
                  className="st-load-btn st-command-btn"
                  disabled={sending || !storeCode || !storeStation.trim()}
                  onClick={() => prepareStore(selected)}
                >
                  <ArrowUpFromLine size={15} />
                  Store on Level {selected.level ?? '?'}
                </button>
              </div>
            )}

            {(sending || outcome) && (
              <p className={`equipment-outcome${sending ? '' : outcome?.ok ? ' ok' : ' bad'}`} role="status">
                {sending ? 'Sending to the ASRS…' : outcome?.text}
              </p>
            )}
          </div>
        )}

        {tasks.length > 0 && (
          <div className="st-tasks">
            <small className="st-eyebrow">PALLET TASKS FROM THIS SCREEN</small>
            <ul>
              {tasks.map((task) => {
                const done = taskDone(task, locations)
                return (
                  <li key={`${task.taskId}-${task.at}`} className={done ? 'done' : ''}>
                    <strong>
                      {task.kind === 'retrieve' ? 'Retrieve' : 'Store'} {task.palletId}
                    </strong>
                    <span>
                      {task.kind === 'retrieve'
                        ? `${task.fields.beginCell} → ${task.fields.endStation}`
                        : `${task.fields.beginStation} → level ${task.level}`}
                      {' · '}accepted {clock(task.at)}
                    </span>
                    <em>{done ? 'Done: the ASRS profile shows the pallet moved' : 'Waiting for the ASRS…'}</em>
                  </li>
                )
              })}
            </ul>
          </div>
        )}
      </aside>

      {draft && (
        <div className="st-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setDraft(null) }}>
          <section className="st-modal" role="alertdialog" aria-modal="true" aria-labelledby="st-confirm-title">
            <div className="st-modal-header">
              <h3 id="st-confirm-title">
                {draft.kind === 'retrieve' ? `Retrieve ${draft.palletId}?` : `Store ${draft.palletId} on level ${draft.level}?`}
              </h3>
              <button type="button" aria-label="Close" onClick={() => setDraft(null)}>
                <X size={18} />
              </button>
            </div>

            <p>
              {draft.kind === 'retrieve'
                ? <>From cell <strong>{draft.fields.beginCell}</strong> (location {draft.locationId}) to station <strong>{draft.fields.endStation}</strong>.</>
                : <>From station <strong>{draft.fields.beginStation}</strong> into level <strong>{draft.fields.endLevel}</strong>; the ASRS picks the cell.</>}
            </p>
            <p>
              This moves the real equipment. Confirm the station is clear. The HMI sends{' '}
              {draft.kind === 'retrieve' ? 'Pallet' : 'PalletReturn'} to the ASRS with TaskID {draft.fields.taskId}.
            </p>

            <div className="st-modal-actions">
              <button type="button" onClick={() => setDraft(null)}>Cancel</button>
              <button type="button" onClick={() => void send(draft)}>
                Yes, {draft.kind === 'retrieve' ? 'retrieve' : 'store'}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  )
}
