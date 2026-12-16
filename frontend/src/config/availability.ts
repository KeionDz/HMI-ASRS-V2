// Which operator functions can be used.
//
// Every button is enabled, in `npm run dev` and in a release build alike
// (10 Dec 2026). Most screens are not yet connected to the HMI backend or the
// equipment, so their buttons run the screen's own demo behaviour. Storage
// (retrieve, store) and Shutter + Lift move the real equipment through the
// ASRS, as does the DEV panel's ASRS test tab.
export const ACTIONS_AVAILABLE = true

// Demo statuses and sample data stay off in a release build. They follow
// `npm run dev`, or VITE_ACTIONS_AVAILABLE=true in a build.
const SHOW_DEMO = import.meta.env.DEV || import.meta.env.VITE_ACTIONS_AVAILABLE === 'true'

// Device statuses on the screens (ASRS, scissor lift, shutter door, AGVs, BLE
// gateways and tags) are demo values. A release build shows "Not connected"
// instead, so nothing on screen claims a state the equipment is not reporting.
export const SHOW_DEMO_STATUS = SHOW_DEMO
export const NOT_CONNECTED = 'Not connected'

// The built-in sample records (events, pallets, schedules, settings lists,
// logs, shift activity, camera tiles). A release build starts empty and shows
// what is missing instead of made-up data.
export const SHOW_DEMO_DATA = SHOW_DEMO
export const NO_DATA_YET = 'No data yet: the screen is not connected to the system'

export const NOT_AVAILABLE_TEXT =
  'Not available yet: this function is not connected to the system'

// Spread onto a button AFTER its own `disabled` prop so it takes precedence:
//   <button disabled={!canMoveUp} {...unavailable}>
export const unavailable: {
  disabled?: boolean
  title?: string
  'aria-disabled'?: boolean
  'data-unavailable'?: string
} = ACTIONS_AVAILABLE
  ? {}
  : {
      disabled: true,
      title: NOT_AVAILABLE_TEXT,
      'aria-disabled': true,
      'data-unavailable': '',
    }
