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

// The ASRS shutter door, live: status from ShutterDoorStatus (§5.9) every
// 2 s while this screen is shown, and OpenShutterDoor / CloseShutterDoor
// (§5.7, §5.8) after a confirmation.
export default function ShutterDoorView({ active }: { active: boolean }) {
  const door = useLiveDevice(SHUTTER_DOOR, active)
  const [confirming, setConfirming] = useState<'open' | 'close' | null>(null)
  const [sending, setSending] = useState(false)
  const [outcome, setOutcome] = useState<CommandOutcome | null>(null)

  const movement = text(door.data?.MovementStatus).toUpperCase()
  const isOpen = movement === 'OPEN'
  const doorId = text(door.data?.ShutterDoorId) || 'DOOR'
  const alarms = [
    text(door.data?.AlarmCode) && `Alarm ${text(door.data?.AlarmCode)}`,
    text(door.data?.FaultCode) && `Fault ${text(door.data?.FaultCode)}`,
  ].filter(Boolean)

  const send = async (action: 'open' | 'close') => {
    setConfirming(null)
    setSending(true)
    setOutcome(null)
    const result = await sendDeviceCommand(`${SHUTTER_DOOR}/${action}`)
    setOutcome(result.ok ? { ok: true, text: `${action === 'open' ? 'Open' : 'Close'} accepted: the door is moving, watch its status` } : result)
    setSending(false)
    refreshDevice(SHUTTER_DOOR)
  }

  return (
    <section className="equipment-door-panel" aria-label="Shutter door controls">
      <header className="equipment-panel-heading">
        <span className="eyebrow">ACCESS CONTROL · {doorId}</span>
        <h2>Shutter Door</h2>
        {door.data ? (
          <span className={`equipment-state${isOpen ? ' open' : ''}`} title={door.detail}>
            {isOpen ? <DoorOpen size={15} /> : <DoorClosed size={15} />}
            <i />{movement || 'UNKNOWN'}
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
          ? `Mode ${text(door.data.OperatingMode) || '—'} · Emergency stop ${text(door.data.EmergencyStopStatus) || '—'}${alarms.length ? ` · ${alarms.join(' · ')}` : ''}. `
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

      {(sending || outcome) && (
        <p className={`equipment-outcome${sending ? '' : outcome?.ok ? ' ok' : ' bad'}`} role="status">
          {sending ? 'Sending to the ASRS…' : outcome?.text}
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
