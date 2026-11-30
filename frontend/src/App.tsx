import { useEffect, useRef, useState } from 'react'
import {
  Activity,
  Archive,
  Box,
  Boxes,
  Camera,
  ChevronDown,
  ChevronRight,
  Clock3,
  ArrowUpDown,
  Moon,
  ScrollText,
  Settings,
  Sun,
  Wifi,
  X,
  Zap,
} from 'lucide-react'

import AgvView from './components/AgvView'
import AdminView from './components/AdminView'
import DevPanel from './components/DevPanel'
import AssetsView from './components/AssetsView'
import EventsView from './components/EventsView'
import LogsView from './components/LogsView'
import ScheduleView, {
  type NewScheduleTask,
  type ScheduleTask,
} from './components/ScheduleView'
import ShutterDoorView from './components/ShutterDoorView'
import ScissorLiftView, { type ScissorLiftData } from './components/ScissorLiftView'
import StorageView from './components/StorageView'
import mheLogoDark from './logos/mhe-logo-darkmode.png'
import mheLogoLight from './logos/mhe-logo-lightmode.png'
import ewaLogo from './logos/ewa-no-bg.png'

import './App.css'
import { ACTIONS_AVAILABLE, NO_DATA_YET, NOT_CONNECTED, SHOW_DEMO_DATA, SHOW_DEMO_STATUS, unavailable } from './config/availability'

const events = [
  {
    day: '1',
    month: 'OCT',
    title: 'GE Customer Innovation Days',
    time: '08:00',
    room: 'Ballroom A',
  },
  {
    day: '5',
    month: 'OCT',
    title: 'Northeast AI Conference',
    time: '09:00',
    room: 'Ballroom B',
  },
  {
    day: '3',
    month: 'NOV',
    title: 'Platinum Industries Annual Meeting',
    time: '18:00',
    room: 'Ballroom A',
  },
  {
    day: '10',
    month: 'NOV',
    title: 'Fiat Panda Incentive Group and Awards',
    time: '07:00',
    room: 'Ballroom A',
  },
  {
    day: '10',
    month: 'NOV',
    title: 'Stable Flooring Conference',
    time: '07:00',
    room: 'Ballroom B',
  },
  {
    day: '14',
    month: 'NOV',
    title: 'Regional Logistics Summit',
    time: '10:30',
    room: 'Grand Hall',
  },
  {
    day: '18',
    month: 'NOV',
    title: 'ParkRoyal Partner Showcase',
    time: '13:00',
    room: 'Ballroom C',
  },
]

const navigation = [
  { label: 'Events', icon: Activity },
  { label: 'Storage', icon: Box },
  { label: 'Shutter + Lift', icon: ArrowUpDown },
  { label: 'AGV', icon: Zap },
  { label: 'Assets', icon: Wifi },
  { label: 'Schedule', icon: Clock3 },
]

const sectionCopy: Record<
  string,
  { title: string; description: string }
> = {
  Events: {
    title: 'Select an Event',
    description:
      'Choose an event from the list to review equipment, assign pallets, and arrange delivery.',
  },
  Storage: {
    title: 'Storage Overview',
    description:
      'Live pallet locations and available rack positions will appear here.',
  },
  'Shutter + Lift': {
    title: 'Shutter Door and Scissor Lift',
    description:
      'Operate the shutter door and scissor lift from one equipment workspace.',
  },
  AGV: {
    title: 'AGV Fleet',
    description:
      'Vehicle availability, routes, and task progress will appear here.',
  },
  Assets: {
    title: 'Asset Monitor',
    description:
      'Connected equipment and asset health will appear here.',
  },
  Schedule: {
    title: 'Operations Schedule',
    description:
      'Upcoming warehouse movements and delivery windows will appear here.',
  },
}

const cameraFeeds = [
  'Hallway',
  'Storeroom L1',
  'Storeroom L2',
  'Ballroom',
]

const shiftActivity = [
  {
    time: '10:13:46',
    message: 'Event sync complete. Schedule up to date.',
    failed: false,
  },
  {
    time: '10:13:09',
    message: 'Event sync complete. Schedule up to date.',
    failed: false,
  },
  {
    time: '10:11:32',
    message: 'Event sync FAILED - showing last known schedule.',
    failed: true,
  },
  {
    time: '10:10:46',
    message: 'Event sync complete. Schedule up to date.',
    failed: false,
  },
  {
    time: '10:10:01',
    message: 'Event sync complete. Schedule up to date.',
    failed: false,
  },
  {
    time: '10:09:16',
    message: 'Event sync complete. Schedule up to date.',
    failed: false,
  },
  {
    time: '10:08:31',
    message: 'Event sync FAILED - showing last known schedule.',
    failed: true,
  },
  {
    time: '10:07:46',
    message: 'Event sync complete. Schedule up to date.',
    failed: false,
  },
  {
    time: '10:06:12',
    message: 'Asset gateway connection restored.',
    failed: false,
  },
]

const initialLiftData: ScissorLiftData = {
  unitId: 'UNIT-01',
  mode: 'MANUAL CONTROL',
  online: true,
  maintenanceDue: false,
  emergencyStopped: false,
  currentLevelId: 0,
  positionLabel: 'Home — Transfer Bay',
  capacityKg: 1200,
  heartbeat: '00:00:00',
  levels: [
    { id: 0, name: 'Home — Transfer Bay' },
    { id: 1, name: 'Level 1 — Storeroom' },
  ],
}

const liftTravelDurationMs = 3000

const initialScheduleTasks: ScheduleTask[] = [
  {
    id: 'SCH-001',
    title: 'Nightly AGV Maintenance Run',
    scheduledAt: '2026-07-05T23:00:00+08:00',
    status: 'pending',
  },
  {
    id: 'SCH-002',
    title: 'Return to Home Position',
    scheduledAt: '2026-07-06T02:00:00+08:00',
    status: 'pending',
  },
  {
    id: 'SCH-003',
    title: 'Scissor Lift Calibration',
    scheduledAt: '2026-07-04T05:00:00+08:00',
    status: 'done',
  },
]

const scheduleRoutineTitles: Record<NewScheduleTask['routine'], string> = {
  maintenance: 'Nightly AGV Maintenance Run',
  home: 'Return to Home Position',
  calibration: 'Scissor Lift Calibration',
}

function App() {
  const [clockTime, setClockTime] = useState(() => new Date())
  const [activeSection, setActiveSection] = useState('Events')
  const [systemScreen, setSystemScreen] = useState<'dashboard' | 'admin' | 'logs'>('dashboard')
  const [selectedEvent, setSelectedEvent] = useState<
    (typeof events)[number] | null
  >(null)
  const [dialog, setDialog] = useState('')
  const [isDayMode, setIsDayMode] = useState(false)
  const [liftLevel, setLiftLevel] = useState(initialLiftData.currentLevelId)
  const [liftTargetLevel, setLiftTargetLevel] = useState<number | null>(null)
  const [liftEmergencyStopped, setLiftEmergencyStopped] = useState(false)
  const [scheduleTasks, setScheduleTasks] = useState<ScheduleTask[]>(SHOW_DEMO_DATA ? initialScheduleTasks : [])
  const liftMoveTimer = useRef<number | null>(null)
  const currentContent = sectionCopy[activeSection]

  useEffect(() => {
    const timer = window.setInterval(() => setClockTime(new Date()), 1000)
    return () => {
      window.clearInterval(timer)
      if (liftMoveTimer.current !== null) window.clearTimeout(liftMoveTimer.current)
    }
  }, [])

  const clockFormatter = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Manila',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })

  const dateFormatter = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Manila',
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  })
  const heartbeatFormatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Manila',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  })
  const liftData: ScissorLiftData = {
    ...initialLiftData,
    emergencyStopped: liftEmergencyStopped,
    currentLevelId: liftLevel,
    positionLabel: initialLiftData.levels.find((level) => level.id === liftLevel)?.name ?? 'Unknown',
    heartbeat: heartbeatFormatter.format(clockTime),
  }

  const moveLiftToLevel = (levelId: number) => {
    if (liftTargetLevel !== null || levelId === liftLevel) return
    setLiftTargetLevel(levelId)
    liftMoveTimer.current = window.setTimeout(() => {
      setLiftLevel(levelId)
      setLiftTargetLevel(null)
      liftMoveTimer.current = null
    }, liftTravelDurationMs)
  }

  const emergencyStopLift = () => {
    if (liftMoveTimer.current !== null) window.clearTimeout(liftMoveTimer.current)
    liftMoveTimer.current = null
    setLiftTargetLevel(null)
    setLiftEmergencyStopped(true)
  }

  const executeScheduleTask = (taskId: string) => {
    setScheduleTasks((tasks) =>
      tasks.map((task) =>
        task.id === taskId ? { ...task, status: 'done' } : task,
      ),
    )
  }

  const addScheduleTask = ({ routine, scheduledAt }: NewScheduleTask) => {
    setScheduleTasks((tasks) => [
      ...tasks,
      {
        id: `SCH-${String(tasks.length + 1).padStart(3, '0')}`,
        title: scheduleRoutineTitles[routine],
        scheduledAt,
        status: 'pending',
      },
    ])
  }

  return (
    <main className={`dashboard${isDayMode ? ' day-mode' : ''}`}>
      {/* HEADER */}
      <header className="topbar">
        <div className="brand">
          <img
            className="brand-mark"
            src={isDayMode ? mheLogoLight : mheLogoDark}
            alt="MHE, a Jebsen & Jessen brand"
          />

          <span className="brand-copy">
            <strong>Hotel ASRS HMI</strong>
            <small>ParkRoyal Collection · Logistics Control</small>
          </span>
        </div>

        <div
          className="system-links"
          aria-label="System connectivity"
        >
          {['ASRS', 'Scissor Lift', 'AGV'].map((system) => (
            <span key={system} className={SHOW_DEMO_STATUS ? undefined : 'not-connected'}>
              <i /> {system} <b>{SHOW_DEMO_STATUS ? 'Online' : NOT_CONNECTED}</b>
            </span>
          ))}
        </div>

        <div className="top-actions">
          <div className="clock">
            <strong>{clockFormatter.format(clockTime)}</strong>
            <small>
              {dateFormatter.format(clockTime)} · UTC+8
            </small>
          </div>

          <button
            className="icon-button"
            type="button"
            onClick={() => setIsDayMode((mode) => !mode)}
            aria-label="Toggle display theme"
            title="Toggle display theme"
          >
            {isDayMode ? <Moon size={16} /> : <Sun size={16} />}
          </button>

          <button
            className="icon-button"
            type="button"
            onClick={() => {
              setDialog('')
              setSystemScreen((screen) => screen === 'admin' ? 'dashboard' : 'admin')
            }}
            aria-label="Admin settings"
            title="Admin settings"
            aria-pressed={systemScreen === 'admin'}
          >
            <Settings size={16} />
          </button>

          <button
            className="icon-button"
            type="button"
            onClick={() => {
              setDialog('')
              setSystemScreen((screen) => screen === 'logs' ? 'dashboard' : 'logs')
            }}
            aria-label="Open logs and debug"
            title="Logs and debug"
            aria-pressed={systemScreen === 'logs'}
          >
            <ScrollText size={16} />
          </button>

          <button
            className="icon-button"
            type="button"
            onClick={() => setDialog('User Menu')}
            aria-label="Open user menu"
            title="User menu"
           {...unavailable}>
            <ChevronDown size={16} />
          </button>
        </div>
      </header>

      {!ACTIONS_AVAILABLE && (
        <div className="preview-notice" role="status">
          Preview · Controls are turned off until the HMI is connected to the equipment
        </div>
      )}

      <div className="system-screen-host" hidden={systemScreen !== 'admin'}>
        <AdminView onClose={() => setSystemScreen('dashboard')} />
      </div>
      <div className="system-screen-host" hidden={systemScreen !== 'logs'}>
        <LogsView
          isActive={systemScreen === 'logs'}
          onClose={() => setSystemScreen('dashboard')}
        />
      </div>
      <div className={`dashboard-body${activeSection === 'Shutter + Lift' ? ' equipment-dashboard-body' : ''}`} hidden={systemScreen !== 'dashboard'}>
      {/* MAIN NAVIGATION */}
      <nav
        className="main-nav"
        aria-label="Main navigation"
      >
        {navigation.map(({ label, icon: Icon }) => (
          <button
            className={`nav-button${
              activeSection === label ? ' active' : ''
            }`}
            type="button"
            key={label}
            onClick={() => {
              setActiveSection(label)
              setSelectedEvent(null)
            }}
          >
            <Icon size={16} strokeWidth={2.2} />
            <span>{label}</span>
          </button>
        ))}
      </nav>

      {/* ASSETS VIEW */}
      <div
        className="screen-host"
        hidden={activeSection !== 'Assets'}
      >
        <AssetsView />
      </div>

      {/* AGV VIEW */}
      <div
        className="screen-host"
        hidden={activeSection !== 'AGV'}
      >
        <AgvView />
      </div>
      <div className="screen-host equipment-screen" hidden={activeSection !== 'Shutter + Lift'}>
        <div className="equipment-workspace">
          <ShutterDoorView />
          <ScissorLiftView
            data={liftData}
            commandPending={liftTargetLevel !== null}
            movingToLevelId={liftTargetLevel}
            onMoveToLevel={moveLiftToLevel}
            onRunCalibration={() => setDialog('Scissor Lift Calibration')}
            onEmergencyStop={emergencyStopLift}
            onResume={() => setLiftEmergencyStopped(false)}
          />
        </div>
      </div>

      {/* EVENTS VIEW - NEW */}
      <div
        className="screen-host"
        hidden={activeSection !== 'Events'}
      >
        <EventsView />
      </div>

      <div className="screen-host" hidden={activeSection !== 'Storage'}>
        <StorageView />
      </div>

      <div className="screen-host" hidden={activeSection !== 'Schedule'}>
        <ScheduleView
          tasks={scheduleTasks}
          onExecuteTask={executeScheduleTask}
          onAddTask={addScheduleTask}
        />
      </div>

      {/* EXISTING WORKSPACE FOR OTHER SECTIONS */}
      {activeSection !== 'Assets' &&
        activeSection !== 'AGV' &&
        activeSection !== 'Events' &&
        activeSection !== 'Storage' &&
        activeSection !== 'Schedule' &&
        activeSection !== 'Shutter + Lift' && (
          <section className="workspace">
            {/* EVENT SIDEBAR */}
            <aside className="event-rail">
              <div className="panel-heading">
                <span className="eyebrow">NEXT 14 DAYS</span>
                <h1>Upcoming Events</h1>
              </div>

              <div className="event-list">
                {events.map((event) => (
                  <button
                    className={`event-item${
                      selectedEvent?.title === event.title
                        ? ' selected'
                        : ''
                    }`}
                    type="button"
                    key={event.title}
                    onClick={() => {
                      setActiveSection('Events')
                      setSelectedEvent(event)
                    }}
                  >
                    <span className="date-tile">
                      <strong>{event.day}</strong>
                      <small>{event.month}</small>
                    </span>

                    <span className="event-details">
                      <strong className="event-name">
                        {event.title}
                      </strong>

                      <span>
                        {event.time} · {event.room}
                      </span>

                      <span className="event-meta">
                        <b>SCHEDULED</b>
                        <small>0p</small>
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            </aside>

            {/* MAIN STAGE */}
            <section
              className="main-stage"
              aria-live="polite"
            >
              {selectedEvent && activeSection === 'Events' ? (
                <div className="event-focus">
                  <div className="stage-icon">
                    <Archive size={31} />
                  </div>

                  <span className="eyebrow">
                    EVENT WORKSPACE · {selectedEvent.day}{' '}
                    {selectedEvent.month}
                  </span>

                  <h2>{selectedEvent.title}</h2>

                  <p>
                    {selectedEvent.time} · {selectedEvent.room}
                  </p>

                  <div className="event-workflow">
                    <button
                      type="button"
                      onClick={() => setDialog('Pallet Review')}
                     {...unavailable}>
                      <span>01</span>
                      Review pallets
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setDialog('Equipment Assignment')
                      }
                     {...unavailable}>
                      <span>02</span>
                      Assign equipment
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setDialog('Delivery Arrangement')
                      }
                     {...unavailable}>
                      <span>03</span>
                      Arrange delivery
                    </button>
                  </div>
                </div>
              ) : (
                <div className="empty-state">
                  <div className="stage-icon">
                    <Boxes size={31} />
                  </div>

                  <h2>{currentContent.title}</h2>
                  <p>{currentContent.description}</p>

                  {activeSection === 'Events' && (
                    <div className="workflow-hints">
                      <span>1 Select event</span>
                      <span>2 Review pallets</span>
                      <span>3 Retrieve to venue</span>
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* STORAGE SUMMARY */}
            <aside className="summary-rail">
              <div className="panel-heading">
                <span className="eyebrow">
                  STORAGE SUMMARY
                </span>
                <h2>Shift Overview</h2>
              </div>

              <div className="summary-content">
                <div className="metric-card available">
                  <div>
                    <span>Available</span>
                    <strong>96</strong>
                  </div>
                  <i>
                    <b />
                  </i>
                </div>

                <div className="metric-card occupied">
                  <div>
                    <span>Occupied</span>
                    <strong>0</strong>
                  </div>
                  <i>
                    <b />
                  </i>
                </div>

                <div className="metric-card reserved">
                  <div>
                    <span>Reserved</span>
                    <strong>0</strong>
                  </div>
                  <i>
                    <b />
                  </i>
                </div>

                <div className="metric-card post-event">
                  <div>
                    <span>Post-event</span>
                    <strong>0</strong>
                  </div>
                  <i>
                    <b />
                  </i>
                </div>

                <section className="recent-log">
                  <div className="recent-heading">
                    <strong>RECENT LOG</strong>
                    <button
                      type="button"
                      onClick={() => setDialog('Shift Log')}
                     {...unavailable}>
                      View all (6)
                    </button>
                  </div>

                  <div className="log-entry">
                    <small>08:59:38</small>
                    <span>
                      Event sync complete. Schedule up to date.
                    </span>
                  </div>
                </section>
              </div>
            </aside>
          </section>
        )}

      {/* FOOTER */}
      <footer className="status-footer">
        <div className="status-main">
          <div className={`facility-status${SHOW_DEMO_STATUS ? '' : ' not-connected'}`}>
            <i />
            <span>
              <small>SYSTEM STATUS</small>
              <strong>{SHOW_DEMO_STATUS ? 'Facility Operational' : NOT_CONNECTED}</strong>
            </span>
          </div>

          <div className="footer-metric available">
            <strong>{SHOW_DEMO_STATUS ? 96 : '—'}</strong>
            <span>Available</span>
          </div>

          <div className="footer-metric">
            <strong>{SHOW_DEMO_STATUS ? 0 : '—'}</strong>
            <span>Occupied</span>
          </div>

          <div className="footer-metric">
            <strong>{SHOW_DEMO_STATUS ? 0 : '—'}</strong>
            <span>Reserved</span>
          </div>

          <div className="footer-metric">
            <strong>{SHOW_DEMO_STATUS ? 0 : '—'}</strong>
            <span>Alerts</span>
          </div>

          <button
            className={`footer-action${
              dialog === 'Cameras' ? ' selected' : ''
            }`}
            type="button"
            onClick={() => setDialog('Cameras')}
           {...unavailable}>
            <Camera size={15} />
            <span>Cameras</span>
            {SHOW_DEMO_STATUS && <small>4</small>}
          </button>

          <button
            className={`footer-action${
              dialog === 'Shift Log' ? ' selected' : ''
            }`}
            type="button"
            onClick={() => setDialog('Shift Log')}
           {...unavailable}>
            <Activity size={15} />
            <span>Shift Log</span>
            {SHOW_DEMO_STATUS && <small>31</small>}
          </button>
        </div>

        <div className="footer-brand">
          <img
            className="footer-brand-logo"
            src={ewaLogo}
            alt="Eastwerks Automation logo"
          />
        </div>
      </footer>

      {/* DIALOGS */}
      {dialog && (
        <div
          className={`dialog-backdrop${
            dialog === 'Cameras' ? ' camera-backdrop' : ''
          }${
            dialog === 'Shift Log' ? ' activity-backdrop' : ''
          }`}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setDialog('')
            }
          }}
        >
          {dialog === 'Shift Log' ? (
            <section
              className="activity-panel"
              role="dialog"
              aria-modal="true"
              aria-labelledby="activity-title"
            >
              <header className="activity-heading">
                <h2 id="activity-title">Shift Activity</h2>

                <button
                  className="activity-close"
                  type="button"
                  onClick={() => setDialog('')}
                  aria-label="Close shift activity"
                >
                  <X size={20} />
                </button>
              </header>

              <div className="activity-list">
                {!SHOW_DEMO_DATA && <p className="no-data-yet">{NO_DATA_YET}</p>}
                {(SHOW_DEMO_DATA ? shiftActivity : []).map((entry) => (
                  <article
                    className={`activity-entry${
                      entry.failed ? ' failed' : ''
                    }`}
                    key={`${entry.time}-${entry.message}`}
                  >
                    <time>{entry.time}</time>
                    <p>{entry.message}</p>
                  </article>
                ))}
              </div>
            </section>
          ) : dialog === 'Cameras' ? (
            <section
              className="cctv-panel"
              role="dialog"
              aria-modal="true"
              aria-labelledby="cctv-title"
            >
              <header className="cctv-heading">
                <div className="cctv-title">
                  <Camera size={18} />
                  <h2 id="cctv-title">CCTV Feeds</h2>
                  <span>SIMULATED</span>
                </div>

                <button
                  className="cctv-close"
                  type="button"
                  onClick={() => setDialog('')}
                  aria-label="Close CCTV feeds"
                >
                  <X size={20} />
                </button>
              </header>

              {!SHOW_DEMO_DATA && <p className="no-data-yet">No cameras are connected yet.</p>}
              <div className="cctv-grid">
                {(SHOW_DEMO_DATA ? cameraFeeds : []).map((feed) => (
                  <article
                    className="cctv-feed"
                    key={feed}
                    aria-label={`${feed} camera feed, no signal`}
                  >
                    <div className="feed-topline">
                      <span>
                        <i /> REC
                      </span>
                      <time>18:18:53</time>
                    </div>

                    <div className="feed-no-signal">
                      <Camera size={26} />
                      <span>NO SIGNAL</span>
                    </div>

                    <div className="feed-bottomline">
                      <span>{feed}</span>
                      <small>SIMULATED</small>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          ) : (
            <section
              className="dialog-panel"
              role="dialog"
              aria-modal="true"
              aria-labelledby="dialog-title"
            >
              <div className="dialog-heading">
                <div>
                  <span className="eyebrow">
                    HOTEL ASRS HMI
                  </span>
                  <h2 id="dialog-title">{dialog}</h2>
                </div>

                <button
                  className="icon-button"
                  type="button"
                  onClick={() => setDialog('')}
                  aria-label="Close"
                >
                  <X size={16} />
                </button>
              </div>

              <p className="dialog-placeholder">
                Placeholder panel · Live{' '}
                {dialog.toLowerCase()} data and controls
                will be connected here.
              </p>

              <button
                className="dialog-close"
                type="button"
                onClick={() => setDialog('')}
              >
                Close panel
                <ChevronRight size={14} />
              </button>
            </section>
          )}
        </div>
      )}
      </div>
      <DevPanel />
    </main>
  )
}

export default App
