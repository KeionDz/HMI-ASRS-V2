import { useState } from 'react'
import { ArrowDown, ArrowUp, DoorClosed, DoorOpen, X } from 'lucide-react'
import {
  SHUTTER_DOOR,
  refreshDevice,
  sendDeviceCommand,
  text,
  useLiveDevice,
  type CommandOutcome,
} from '../api/liveDevices'

type Action = 'open' | 'close'

// An accepted command that the door has not confirmed after this long is
// flagged: the site ASRS has accepted a command only to queue it (10 Dec 2026).
const CONFIRM_MS = 60_000

const clock = (ms: number) => new Date(ms).toLocaleTimeString('en-GB', { hour12: false })

// The ASRS shutter door, live: status from ShutterDoorStatus (§5.9) every
// 2 s while this screen is shown, and OpenShutterDoor / CloseShutterDoor
// (§5.7, §5.8) after a confirmation. Open, closed and moving come from the
// HMI server, which reads MovementStatus and, because the site ASRS leaves
// that at IDLE, the position field (CurrentLevel) too.
export default function ShutterDoorView({ active }: { active: boolean }) {
  const door = useLiveDevice(SHUTTER_DOOR, active)
  const [confirming, setConfirming] = useState<Action | null>(null)
  const [sending, setSending] = useState(false)
  const [outcome, setOutcome] = useState<CommandOutcome | null>(null)
  // The last accepted command, until the door reports the position it asked for.
  const [pending, setPending] = useState<{ action: Action; at: number } | null>(null)

  const movement = text(door.data?.MovementStatus).toUpperCase()
  const position = text(door.data?.position)
  const positionField = text(door.data?.positionField) || 'Position'
  const isOpen = door.data?.open === true
  const isClosed = door.data?.closed === true
  const isMoving = door.data?.moving === true
  const shownState = isMoving ? 'MOVING' : isOpen ? 'OPEN' : isClosed ? 'CLOSED' : position.toUpperCase() || movement || 'UNKNOWN'
  const doorId = text(door.data?.ShutterDoorId) || 'DOOR'
  const reached = pending !== null && (pending.action === 'open' ? isOpen : isClosed)
  const overdue = pending !== null && !reached && door.updatedAt !== null && door.updatedAt - pending.at > CONFIRM_MS
  const target = pending?.action === 'open' ? 'OPEN' : 'CLOSED'
  const alarms = [
    text(door.data?.AlarmCode) && `Alarm ${text(door.data?.AlarmCode)}`,
    text(door.data?.FaultCode) && `Fault ${text(door.data?.FaultCode)}`,
  ].filter(Boolean)

  const send = async (action: Action) => {
    setConfirming(null)
    setSending(true)
    setOutcome(null)
    setPending(null)
    const result = await sendDeviceCommand(`${SHUTTER_DOOR}/${action}`)
    setOutcome(result)
    if (result.ok) setPending({ action, at: Date.now() })
    setSending(false)
    refreshDevice(SHUTTER_DOOR)
  }

  // What happened to the last command: refused, waiting for the door, done,
  // or accepted but not confirmed in time.
  const progress: CommandOutcome | null = sending
    ? null
    : !pending
      ? outcome
      : reached
        ? { ok: true, text: `The door reports ${target}.` }
        : overdue
          ? { ok: false, text: `${pending.action === 'open' ? 'Open' : 'Close'} was accepted at ${clock(pending.at)}, but the door still reports ${shownState}. The ASRS may have queued it: check the door before sending again.` }
          : { ok: true, text: `${pending.action === 'open' ? 'Open' : 'Close'} accepted by the ASRS at ${clock(pending.at)}. Waiting for the door to report ${target}…` }

  return (
    <section className="equipment-door-panel" aria-label="Shutter door controls">
      <header className="equipment-panel-heading">
        <span className="eyebrow">ACCESS CONTROL · {doorId}</span>
        <h2>Shutter Door</h2>
        {door.data ? (
          <span className={`equipment-state${isOpen ? ' open' : ''}`} title={`MovementStatus ${movement || '—'} · ${positionField} ${position || '—'}`}>
            {isOpen ? <DoorOpen size={15} /> : <DoorClosed size={15} />}
            <i />{shownState}
          </span>
        ) : (
          <span className={`equipment-state unknown${door.state === 'offline' ? ' offline' : ''}`} title={door.detail}>
            <i />{door.label.toUpperCase()}
          </span>
        )}
      </header>

      <div className={`shutter-illustration${!door.data ? ' unknown' : isOpen ? ' open' : ''}`} aria-hidden="true">
        <div className="shutter-frame">
          <div className="shutter-curtain">
            {Array.from({ length: 8 }, (_, index) => (
              <span key={index} />
            ))}
          </div>
          <div className="shutter-opening" />
        </div>
        <div className="shutter-floor" />
      </div>

      <p className="equipment-description">
        {door.data
          ? `Movement ${movement || '—'} · ${positionField} ${position || '—'} · Mode ${text(door.data.OperatingMode) || '—'} · Emergency stop ${text(door.data.EmergencyStopStatus) || '—'}${alarms.length ? ` · ${alarms.join(' · ')}` : ''}${door.updatedAt === null ? '' : ` · Updated ${clock(door.updatedAt)}`}. `
          : `${door.detail}. `}
        Verify the area is clear before moving the shutter door.
      </p>

      <div className="shutter-controls">
        <button type="button" disabled={sending} onClick={() => setConfirming('open')}>
          <ArrowUp size={18} />
          Raise Door
        </button>
        <button type="button" disabled={sending} onClick={() => setConfirming('close')}>
          <ArrowDown size={18} />
          Lower Door
        </button>
      </div>

      {(sending || progress) && (
        <p className={`equipment-outcome${sending ? '' : progress?.ok ? ' ok' : ' bad'}`} role="status">
          {sending ? 'Sending to the ASRS…' : progress?.text}
        </p>
      )}

      <p className="equipment-demo-note">LIVE · OPENSHUTTERDOOR / CLOSESHUTTERDOOR THROUGH THE ASRS</p>

      {confirming && (
        <div className="lift-confirm-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setConfirming(null) }}>
          <section className="lift-confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby="door-confirm-title" aria-describedby="door-confirm-message">
            <header>
              <span className="lift-confirm-icon resume">{confirming === 'open' ? <DoorOpen size={27} /> : <DoorClosed size={27} />}</span>
              <button type="button" onClick={() => setConfirming(null)} aria-label="Close confirmation"><X size={22} /></button>
            </header>
            <h2 id="door-confirm-title">{confirming === 'open' ? 'Raise' : 'Lower'} the shutter door?</h2>
            <p id="door-confirm-message">
              Confirm the doorway is clear. The HMI sends {confirming === 'open' ? 'OpenShutterDoor' : 'CloseShutterDoor'} to the ASRS.
            </p>
            <div className="lift-confirm-actions">
              <button type="button" className="lift-confirm-cancel" onClick={() => setConfirming(null)}>Cancel</button>
              <button type="button" className="lift-confirm-submit resume" onClick={() => void send(confirming)}>
                Yes, {confirming === 'open' ? 'raise' : 'lower'} door
              </button>
            </div>
          </section>
        </div>
      )}
    </section>
  )
}
