// Which operator functions can be used.
//
// The screens are not yet connected to the HMI backend or the equipment, so in
// a release build every button that would move equipment, change data, or
// open a placeholder panel is shown but disabled. `npm run dev` keeps them
// working on the built-in demo data. To enable them in a build, set
// VITE_ACTIONS_AVAILABLE=true.
export const ACTIONS_AVAILABLE =
  import.meta.env.DEV || import.meta.env.VITE_ACTIONS_AVAILABLE === 'true'

// Device statuses on the screens (ASRS, scissor lift, shutter door, AGVs, BLE
// gateways and tags) are demo values. A release build shows "Not connected"
// instead, so nothing on screen claims a state the equipment is not reporting.
export const SHOW_DEMO_STATUS = ACTIONS_AVAILABLE
export const NOT_CONNECTED = 'Not connected'

// The built-in sample records (events, pallets, schedules, settings lists,
// logs, shift activity, camera tiles). A release build starts empty and shows
// what is missing instead of made-up data.
export const SHOW_DEMO_DATA = ACTIONS_AVAILABLE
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
