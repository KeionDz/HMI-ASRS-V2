import { useState } from 'react'
import { BatteryCharging, Bot, MapPin, Shuffle, Zap } from 'lucide-react'
import TransactionDialog from './TransactionDialog'
import { ASRS_PROFILE, SCISSOR_LIFT, linkClass, useLiveDevice } from '../api/liveDevices'
import { NOT_CONNECTED, SHOW_DEMO_STATUS, unavailable } from '../config/availability'

type Robot = {
  id: string
  name: string
  battery: number
  charging: boolean
  inProgress: boolean
  task: string | null
}

const initialRobots: Robot[] = [
  { id: 'agv-a1', name: 'Robot A', battery: 87, charging: false, inProgress: false, task: null },
  { id: 'agv-a2', name: 'Robot B', battery: 54, charging: true, inProgress: false, task: null },
]

export default function AgvView() {
  const [robots, setRobots] = useState(initialRobots)
  // Release build: the robots are not connected, so no status, battery or task is shown.
  const live = SHOW_DEMO_STATUS
  // ASRS and scissor lift health are live from the ASRS; the robots are not yet.
  const asrsLink = useLiveDevice(ASRS_PROFILE)
  const liftLink = useLiveDevice(SCISSOR_LIFT)
  const [dispatchMode, setDispatchMode] = useState<'auto' | 'specify'>('auto')
  const [selectedBallroom, setSelectedBallroom] = useState<string | null>(null)
  const [selectedRobotId, setSelectedRobotId] = useState<string | null>(null)
  const [dispatchMessage, setDispatchMessage] = useState('')
  const [pendingDispatch, setPendingDispatch] = useState<{ robotId: string; robotName: string; ballroom: string } | null>(null)

  const dispatchRobot = () => {
    const robot = dispatchMode === 'auto'
      ? robots.find((item) => !item.charging && !item.inProgress)
      : robots.find((item) => item.id === selectedRobotId && !item.charging && !item.inProgress)

    if (!robot || !selectedBallroom) return

    setPendingDispatch({ robotId: robot.id, robotName: robot.name, ballroom: selectedBallroom })
  }

  const completeDispatch = () => {
    if (!pendingDispatch) return

    setRobots((current) => current.map((item) => item.id === pendingDispatch.robotId
      ? { ...item, charging: false, inProgress: true, task: `1 pallet to ${pendingDispatch.ballroom}` }
      : item))
    setDispatchMessage(`${pendingDispatch.robotName} assigned · 1 pallet to ${pendingDispatch.ballroom}`)
    setPendingDispatch(null)
  }

  const updateRobotStatus = (robotId: string) => {
    setRobots((current) => current.map((robot) => {
      if (robot.id !== robotId) return robot
      if (robot.inProgress) return { ...robot, inProgress: false, charging: false, task: null }
      return { ...robot, charging: !robot.charging, task: null }
    }))
  }

  return (
    <section className="agv-workspace" aria-label="AGV fleet and dispatch">
      {robots.map((robot, index) => (
        <article className={`robot-panel${selectedRobotId === robot.id && dispatchMode === 'specify' ? ' robot-selected' : ''}`} key={robot.id}>
          <div className="robot-heading">
            <div className="robot-identity">
              <span className={`robot-icon robot-icon-${index}`}><Bot size={25} /></span>
              <span><span className="eyebrow">{robot.id.toUpperCase()} · AUTONOMOUS TRANSPORT</span><strong>{robot.name}</strong><small>{live ? robot.task ?? 'No active task' : 'Status not available'}</small></span>
            </div>
            {live ? (
              <span className={`robot-state ${robot.inProgress ? 'state-progress' : robot.charging ? 'state-charging' : 'state-idle'}`}>
                {robot.inProgress ? 'IN PROGRESS' : robot.charging ? 'CHARGING' : 'IDLE'}
              </span>
            ) : (
              <span className="robot-state state-unknown">{NOT_CONNECTED.toUpperCase()}</span>
            )}
          </div>

          <div className="robot-details">
            <section className="battery-card">
              <div className="battery-heading"><span className="eyebrow">BATTERY</span><strong>{live ? `${robot.battery}%` : '—'}</strong></div>
              <div className="battery-track"><span style={{ width: `${live ? robot.battery : 0}%` }} /></div>
              <div className="battery-scale"><span>0%</span><span>100%</span></div>
            </section>
            <div className="robot-status-grid">
              <div className={`robot-status-card${live && robot.charging ? ' is-charging' : ''}`}><i /><span><small>Charging</small><strong>{!live ? '—' : robot.charging ? 'Yes' : 'No'}</strong></span></div>
              <div className={`robot-status-card${live && robot.inProgress ? ' is-progress' : ''}`}><i /><span><small>In Progress</small><strong>{!live ? '—' : robot.inProgress ? 'Yes' : 'No'}</strong></span></div>
              <div className={`robot-status-card${live && !robot.charging && !robot.inProgress ? ' is-idle' : ''}`}><i /><span><small>Idle</small><strong>{!live ? '—' : !robot.charging && !robot.inProgress ? 'Yes' : 'No'}</strong></span></div>
            </div>
          </div>

          <div className="robot-actions">
            <button className="robot-command" type="button" onClick={() => updateRobotStatus(robot.id)} disabled={robot.inProgress && !robot.task} {...unavailable}>
              {live && robot.inProgress ? 'Complete Pallet Run' : live && robot.charging ? 'Release to Standby' : <><BatteryCharging size={15} /> Send to Charger</>}
            </button>
          </div>
        </article>
      ))}

      <aside className="dispatch-sidebar">
        <section className="dispatch-section">
          <span className="eyebrow">DISPATCH MODE</span>
          <div className="dispatch-modes" role="group" aria-label="Dispatch mode">
            <button className={dispatchMode === 'auto' ? 'mode-active' : ''} type="button" onClick={() => { setDispatchMode('auto'); setSelectedRobotId(null); setDispatchMessage('') }}><Shuffle size={15} /><span>Auto-Dispatch</span></button>
            <button className={dispatchMode === 'specify' ? 'mode-active' : ''} type="button" onClick={() => { setDispatchMode('specify'); setSelectedRobotId(null); setDispatchMessage('') }}><Bot size={15} /><span>Specify Robot</span></button>
          </div>
        </section>

        {dispatchMode === 'specify' && <section className="dispatch-section robot-picker">
          <span className="eyebrow">SELECT ROBOT</span>
          <div className="picker-robots">
            {robots.map((robot) => <button type="button" key={robot.id} className={selectedRobotId === robot.id ? 'picked' : ''} onClick={() => setSelectedRobotId(robot.id)} disabled={live && (robot.charging || robot.inProgress)}><Bot size={14} />{robot.name}<small>{!live ? '—' : robot.charging ? 'Charging' : robot.inProgress ? 'Busy' : 'Idle'}</small></button>)}
          </div>
        </section>}

        <section className="dispatch-section ballroom-picker">
          <span className="eyebrow">SELECT BALLROOM</span>
          {['Ballroom A', 'Ballroom B'].map((ballroom) => <button className={`ballroom-option${selectedBallroom === ballroom ? ' picked' : ''}`} type="button" key={ballroom} onClick={() => { setSelectedBallroom(ballroom); setDispatchMessage('') }}><MapPin size={15} /><span>{ballroom}</span></button>)}
        </section>

        <button className="dispatch-submit" type="button" disabled={!selectedBallroom || (dispatchMode === 'specify' && (!selectedRobotId || !robots.some((robot) => robot.id === selectedRobotId && !robot.charging && !robot.inProgress))) || !robots.some((robot) => !robot.charging && !robot.inProgress)} onClick={dispatchRobot} {...unavailable}><Zap size={16} />Dispatch Robot</button>
        <p className={`dispatch-message${dispatchMessage ? ' visible' : ''}`} aria-live="polite">{dispatchMessage || 'One pallet per run · storage to ballroom and back'}</p>

        <section className="subsystem-health">
          <strong>Subsystem Health</strong>
          {[{ system: 'ASRS', reading: asrsLink }, { system: 'Scissor Lift', reading: liftLink }].map(({ system, reading }) => <div className={`health-row${reading.state === 'online' ? '' : ` ${linkClass(reading, 'unknown')}`}`} key={system} title={reading.detail}><span><i />{system}</span><b>{reading.state === 'online' ? 'OK' : reading.label.toUpperCase()}</b></div>)}
          <div className={`health-row${live ? '' : ' unknown'}`}><span><i />AGV</span><b>{live ? 'OK' : NOT_CONNECTED.toUpperCase()}</b></div>
        </section>
      </aside>

      {pendingDispatch && (
        <TransactionDialog
          title="Dispatch AGV?"
          description={`Send ${pendingDispatch.robotName} to ${pendingDispatch.ballroom} with one pallet? This is a demo dispatch.`}
          confirmLabel="dispatch AGV"
          steps={['Dispatch request accepted', 'AGV is on the way', 'AGV arrived at the venue', 'Pallet run complete']}
          onComplete={completeDispatch}
          onClose={() => setPendingDispatch(null)}
        />
      )}
    </section>
  )
}
