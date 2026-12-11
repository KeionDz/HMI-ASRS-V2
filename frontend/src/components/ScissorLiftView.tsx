import { useState } from 'react'
import { ChevronDown, ChevronUp, Layers3, OctagonAlert, Play, X } from 'lucide-react'
import {
  ASRS_PROFILE,
  SCISSOR_LIFT,
  linkClass,
  refreshDevice,
  sendDeviceCommand,
  text,
  useLiveDevice,
  type CommandOutcome,
} from '../api/liveDevices'
import { NOT_CONNECTED } from '../config/availability'

// The scissor lift, live through the ASRS: LiftStatus (§5.3) every 2 s and
// LiftUp / LiftDown (§5.1, §5.2), which move the lift to its next defined
// position. The interface has no stop, resume or calibration command, so
// those buttons explain what to do instead of pretending.

type LiftFault = {
  code: -1 | -2
  title: string
  message: string
}

type Notice = 'stop' | 'resume' | null

// The two positions drawn on screen. Which CurrentLevel names Mao Yuan uses is
// not confirmed yet (A18); names that match neither are shown as text only.
const POSITIONS = [
  { direction: 'down' as const, name: 'Home — Transfer Bay', matches: /home|bottom|ground|transfer/i },
  { direction: 'up' as const, name: 'Storeroom', matches: /store|top|upper/i },
]

function liftFault(data: Record<string, unknown> | null): LiftFault | null {
  if (!data) return null
  const estop = text(data.EmergencyStopStatus).toUpperCase()
  if (data.Online === false) {
    return { code: -2, title: 'Critical system error', message: 'The ASRS reports the scissor lift controller offline. Operation is blocked; contact service before using the lift.' }
  }
  if (text(data.FaultCode) || text(data.MovementStatus).toUpperCase() === 'FAULT') {
    return { code: -2, title: 'Scissor lift fault', message: `The ASRS reports a lift fault${text(data.FaultCode) ? ` (fault code ${text(data.FaultCode)})` : ''}. Movement is blocked until the fault is cleared.` }
  }
  if (estop === 'ACTIVE' || estop === 'RESET_REQUIRED') {
    return { code: -1, title: 'Safety warning', message: estop === 'ACTIVE' ? 'Emergency stop is active. Lift movement is blocked until the area is checked and the stop is released at the lift.' : 'The emergency stop must be reset at the lift before it moves again.' }
  }
  if (text(data.AlarmCode)) {
    return { code: -1, title: 'Scissor lift alarm', message: `The ASRS reports alarm ${text(data.AlarmCode)}.` }
  }
  return null
}

export default function ScissorLiftView({ active, onRunCalibration }: { active: boolean; onRunCalibration: () => void }) {
  const lift = useLiveDevice(SCISSOR_LIFT, active)
  const asrs = useLiveDevice(ASRS_PROFILE, active)
  const [notice, setNotice] = useState<Notice>(null)
  const [confirming, setConfirming] = useState<'up' | 'down' | null>(null)
  const [sending, setSending] = useState<'up' | 'down' | null>(null)
  const [outcome, setOutcome] = useState<CommandOutcome | null>(null)
  const [acknowledgedFault, setAcknowledgedFault] = useState<string | null>(null)

  const data = lift.data
  const live = data !== null
  const level = text(data?.CurrentLevel)
  const moving = text(data?.MovementStatus).toUpperCase() === 'MOVING'
  const estop = text(data?.EmergencyStopStatus).toUpperCase()
  const stopped = estop === 'ACTIVE' || estop === 'RESET_REQUIRED'
  const currentIndex = POSITIONS.findIndex((position) => position.matches.test(level))
  const platformPosition = currentIndex < 0 ? null : currentIndex * 100
  const weight = typeof data?.WeightKg === 'number' ? `${data.WeightKg.toLocaleString()} kg${data.Overload === true ? ' · OVERLOAD' : ''}` : '—'
  const updated = lift.updatedAt === null ? '—' : new Date(lift.updatedAt).toLocaleTimeString('en-GB', { hour12: false })

  const activeFault = liftFault(data)
  const faultKey = activeFault ? `${activeFault.code}:${activeFault.message}` : null
  const isFaultDialogOpen = activeFault !== null && acknowledgedFault !== faultKey

  const send = async (direction: 'up' | 'down') => {
    setConfirming(null)
    setSending(direction)
    setOutcome(null)
    const result = await sendDeviceCommand(`${SCISSOR_LIFT}/${direction}`)
    setOutcome(result.ok ? { ok: true, text: `Lift ${direction.toUpperCase()} accepted: the lift is moving, watch its position` } : result)
    setSending(null)
    refreshDevice(SCISSOR_LIFT)
  }

  const healthRows = [
    { system: 'ASRS', reading: asrs.label.toUpperCase(), className: linkClass(asrs, 'unknown') },
    {
      system: 'Scissor Lift',
      reading: stopped ? 'STOPPED' : lift.label.toUpperCase(),
      className: stopped ? 'stopped' : linkClass(lift, 'unknown'),
    },
    { system: 'AGV', reading: NOT_CONNECTED.toUpperCase(), className: 'unknown' },
  ]

  return (
    <section className="lift-workspace" aria-label="Scissor lift controls">
      <section className="lift-stage" aria-live="polite">
        <header className="lift-stage-heading">
          <span className="eyebrow">SCISSOR LIFT · {text(data?.LiftId) || 'LIFT'} · {live ? text(data?.OperatingMode) || '—' : lift.label.toUpperCase()}</span>
          <h1 className={moving || sending ? 'lift-moving-status' : ''}>
            {!live ? 'Status not available' : moving ? 'Moving…' : `At ${level || 'unknown position'}`}
          </h1>
          {!live ? <strong title={lift.detail}>{lift.detail}</strong> : stopped && <strong className="lift-emergency-status">Emergency stop {estop === 'ACTIVE' ? 'active' : 'reset required'}</strong>}
        </header>

        <div className="lift-visual">
          <button
            className="lift-direction lift-up"
            type="button"
            disabled={sending !== null}
            onClick={() => setConfirming('up')}
            aria-label="Move scissor lift up (LiftUp)"
          >
            <ChevronUp size={30} strokeWidth={2.2} />
            <span>UP</span>
          </button>

          <div className="lift-shaft" aria-hidden="true">
            <span className={`lift-level-label lift-level-top${currentIndex === 1 ? ' current' : ''}`}>STOREROOM <i /></span>
            <div className="shaft-track">
              <span className="shaft-line" />
              {live && platformPosition !== null && <span className={`lift-platform${moving ? ' moving' : ''}`} style={{ bottom: `calc(${platformPosition}% - ${platformPosition * 0.54}px)` }}>
                <svg width="25" height="32" viewBox="0 0 24 32" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3.5" y="1.5" width="17" height="29" rx="2.5" />
                  <path d="M12 2v29M8 8l2-2 2 2m4 8-2 2-2-2" />
                </svg>
              </span>}
            </div>
            <span className={`lift-level-label lift-level-home${currentIndex === 0 ? ' current' : ''}`}>HOME <i /></span>
          </div>

          <button
            className="lift-direction lift-down"
            type="button"
            disabled={sending !== null}
            onClick={() => setConfirming('down')}
            aria-label="Move scissor lift down (LiftDown)"
          >
            <ChevronDown size={30} strokeWidth={2.2} />
            <span>DOWN</span>
          </button>
        </div>

        {(sending || outcome) && (
          <p className={`equipment-outcome${sending ? '' : outcome?.ok ? ' ok' : ' bad'}`} role="status">
            {sending ? `Sending lift ${sending.toUpperCase()} to the ASRS…` : outcome?.text}
          </p>
        )}

        <div className="lift-safety-controls" aria-label="Lift safety controls">
          <button className="lift-emergency-button" type="button" onClick={() => setNotice('stop')}>
            <OctagonAlert size={22} />
            {stopped ? 'STOP ACTIVE' : 'EMERGENCY STOP'}
          </button>
          <button className="lift-resume-button" type="button" onClick={() => setNotice('resume')}>
            <Play size={21} />
            RESUME
          </button>
        </div>

        <dl className="lift-readings">
          <div><dt>Status</dt><dd className={!live ? 'reading-unknown' : lift.state === 'online' ? 'reading-online' : 'reading-offline'} title={lift.detail}>{lift.label}</dd></div>
          <div><dt>Position</dt><dd className={moving ? 'reading-moving' : ''}>{!live ? '—' : moving ? 'Moving' : level || '—'}</dd></div>
          <div><dt>Weight</dt><dd>{live ? weight : '—'}</dd></div>
          <div><dt>Updated</dt><dd>{updated}</dd></div>
        </dl>
      </section>

      <aside className="lift-control-panel">
        <header className="lift-control-heading">
          <span className="eyebrow">LIFT CONTROL</span>
          <h2>Actions</h2>
        </header>

        <div className="lift-control-content">
          <section className="lift-card">
            <h3>Go to Level</h3>
            <p>LiftUp / LiftDown move the platform to its next position.</p>
            <div className="lift-level-options">
              {POSITIONS.map((position, index) => {
                const isCurrent = index === currentIndex
                return (
                  <button
                    className={isCurrent ? 'current' : ''}
                    type="button"
                    key={position.name}
                    disabled={sending !== null}
                    onClick={() => setConfirming(position.direction)}
                  >
                    <span>{index}</span>
                    <strong>{position.name}</strong>
                    {isCurrent && <small>HERE</small>}
                  </button>
                )
              })}
            </div>
          </section>

          <section className="lift-card calibration-card">
            <h3>Calibration Cycle</h3>
            <p>Full travel calibration — descends to Home then ascends to the highest configured level.</p>
            <button className="calibration-button" type="button" onClick={onRunCalibration}>
              <Layers3 size={20} />
              Run Calibration
            </button>
          </section>

          <section className="lift-health-card">
            <h3>Subsystem Health</h3>
            {healthRows.map((row) => (
              <div className={`lift-health-row${row.className ? ` ${row.className}` : ''}`} key={row.system}>
                <span><i />{row.system}</span>
                <b>{row.reading}</b>
              </div>
            ))}
          </section>
        </div>
      </aside>

      {confirming && (
        <div className="lift-confirm-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setConfirming(null) }}>
          <section className="lift-confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby="lift-move-title" aria-describedby="lift-move-message">
            <header>
              <span className="lift-confirm-icon resume">{confirming === 'up' ? <ChevronUp size={28} /> : <ChevronDown size={28} />}</span>
              <button type="button" onClick={() => setConfirming(null)} aria-label="Close confirmation"><X size={22} /></button>
            </header>
            <h2 id="lift-move-title">Move the scissor lift {confirming}?</h2>
            <p id="lift-move-message">
              Confirm the lift area is clear. The HMI sends {confirming === 'up' ? 'LiftUp' : 'LiftDown'} to the ASRS; the lift moves to its next position.
            </p>
            <div className="lift-confirm-actions">
              <button type="button" className="lift-confirm-cancel" onClick={() => setConfirming(null)}>Cancel</button>
              <button type="button" className="lift-confirm-submit resume" onClick={() => void send(confirming)}>
                Yes, move {confirming}
              </button>
            </div>
          </section>
        </div>
      )}

      {notice && (
        <div className="lift-confirm-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setNotice(null) }}>
          <section className="lift-confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby="lift-notice-title" aria-describedby="lift-notice-message">
            <header>
              <span className={`lift-confirm-icon ${notice}`}>
                {notice === 'stop' ? <OctagonAlert size={28} /> : <Play size={27} />}
              </span>
              <button type="button" onClick={() => setNotice(null)} aria-label="Close"><X size={22} /></button>
            </header>
            <h2 id="lift-notice-title">{notice === 'stop' ? 'Use the emergency stop at the lift' : 'Release the stop at the lift'}</h2>
            <p id="lift-notice-message">
              {notice === 'stop'
                ? 'The ASRS interface has no stop command yet, so this screen cannot stop the lift. Press the physical emergency stop button at the lift.'
                : 'Release or reset the emergency stop at the lift once the area is clear. The lift accepts commands again when the ASRS reports the stop as RELEASED.'}
            </p>
            <div className="lift-confirm-actions">
              <span />
              <button type="button" className={`lift-confirm-submit ${notice}`} onClick={() => setNotice(null)}>Understood</button>
            </div>
          </section>
        </div>
      )}

      {isFaultDialogOpen && activeFault && (
        <div className="lift-confirm-backdrop lift-error-backdrop">
          <section className="lift-confirm-dialog lift-error-dialog" role="alertdialog" aria-modal="true" aria-labelledby="lift-error-title" aria-describedby="lift-error-message">
            <header>
              <span className="lift-confirm-icon stop"><OctagonAlert size={28} /></span>
              <button type="button" onClick={() => setAcknowledgedFault(faultKey)} aria-label="Acknowledge and close error"><X size={22} /></button>
            </header>
            <span className="eyebrow">SCISSOR LIFT STATUS · ERROR</span>
            <h2 id="lift-error-title">{activeFault.title}</h2>
            <div className="lift-error-code">
              <span>Status Code</span>
              <strong>{activeFault.code}</strong>
            </div>
            <p id="lift-error-message">{activeFault.message}</p>
            <p className="lift-error-note">Acknowledging closes this message only. The lift remains interlocked until the condition is resolved.</p>
            <div className="lift-confirm-actions">
              <button type="button" className="lift-confirm-submit stop" onClick={() => setAcknowledgedFault(faultKey)}>Acknowledge &amp; Close</button>
            </div>
          </section>
        </div>
      )}
    </section>
  )
}
