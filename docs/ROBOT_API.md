# HMI-ASRS V2 Robot API

The API the HMI exposes to the AGV fleet system (SEER M4) at Park Royal.
Version 1, 30 November 2026. Draft for confirmation with SEER.

The robots use it to move the **scissor lift** up and down, open and close the
**shutter door**, read **their statuses**, and report their own status and
mission progress. The HMI sits in the middle: it checks each robot command,
forwards it to the ASRS through the Mao Yuan interface ("Park Royal – Mao Yuan
Interface", §5.1–§5.3 and §5.7–§5.9), and returns the ASRS's answer.

```
SEER M4 ──HTTP──▶ HMI /api/robot/v1 ──HTTP──▶ ASRS /InterfaceLogic/WCSInterface/
                                             LiftUp · LiftDown · LiftStatus
                                             OpenShutterDoor · CloseShutterDoor
                                             ShutterDoorStatus
```

## Conventions

| Item | Value |
|---|---|
| Base URL | `http://<hmi-host>:8090/api/robot/v1` in the release (port `ROBOT_API_PORT`; that port serves only this API and `/health`) |
| Format | JSON, UTF-8, `Content-Type: application/json` |
| Authentication | `X-API-Key: <key>` (or `Authorization: Bearer <key>`), set on the HMI in `ROBOT_API_KEYS`. With no key configured the API answers `503`. |
| Robot IDs | `agv-1`, `agv-2` |
| Timestamps | ISO 8601 with offset, e.g. `2026-11-30T08:00:00+08:00` |

### Response envelope

Every response, success or error:

```json
{ "messageId": "m4-17-lift-up", "resultCode": 0, "resultMessage": "…", "data": { } }
```

`resultCode` is `0` on success; otherwise it equals the HTTP status.

| HTTP | Meaning |
|---|---|
| 200 | Done, or accepted by the ASRS |
| 400 | Invalid body or field |
| 401 | Missing or invalid API key |
| 404 | Unknown robot |
| 409 | **Refused**: by the ASRS (see `data.asrs.ResultCode`), by the HMI because another lift/shutter command is being sent, or `messageId` reused for a different body |
| 502 | ASRS unreachable or gave an invalid reply |
| 503 | Robot API or ASRS connection not configured on the HMI |
| 504 | ASRS did not answer within 8 seconds |

### messageId and retries

Every command carries a `messageId` the robot generates: 1–100 characters,
letters, digits, `.` `_` `:` `-`. One `messageId` = one attempt.

- **Accepted (200) and refused (409) are final.** Resending the same
  `messageId` returns the stored answer (header `Idempotent-Replay: true`) and
  does not send anything to the ASRS again. To try again after a refusal, use a
  **new** `messageId`.
- **502 / 504 are not final.** Nothing is stored; retry with the **same**
  `messageId`. The HMI derives the ASRS `InterId` from the `messageId`, so the
  ASRS receives the same `InterId` and can recognise the repeat.
- Reusing a `messageId` with a different body is refused with `409`.

If the robot gets no answer, it holds in a safe state, retries with the same
`messageId`, and raises an alarm if it still gets none. It never drives onto or
off the lift without a status that says it is safe.

## Scissor lift

### POST /scissor-lift/up · POST /scissor-lift/down

```json
{ "messageId": "m4-17-lift-up", "robotId": "agv-1" }
```

Forwarded as ASRS `LiftUp` / `LiftDown`. **Accepted is not finished** (§2.3):
poll `GET /scissor-lift` until the lift reports the new level and `IDLE`.

Accepted:

```json
{ "messageId": "m4-17-lift-up", "resultCode": 0,
  "resultMessage": "Accepted by the ASRS; poll the status until the move is finished",
  "data": { "asrs": { "InterId": "2f6c…", "ResultCode": 0, "ResultMessage": "OK" } } }
```

Refused by the ASRS (HTTP 409):

```json
{ "messageId": "m4-17-lift-up", "resultCode": 409,
  "resultMessage": "ASRS refused: 2 Lift busy (already moving)",
  "data": { "asrs": { "InterId": "…", "ResultCode": 2, "ResultMessage": "Lift busy (already moving)" } } }
```

ASRS refusal codes (§6): `1` lift not found, `2` busy, `3` offline,
`4` emergency stop active, `5` already at the end position, `6` interlock
blocked, `7` not in automatic mode, `99` internal error.

### GET /scissor-lift

The ASRS `LiftStatus` fields (§5.3) plus `safeToMove`. Optional `?robotId=agv-1`
labels the call in the HMI log.

```json
{ "messageId": null, "resultCode": 0, "resultMessage": "OK",
  "data": { "scissorLift": {
    "LiftId": "LIFT-001", "MovementStatus": "IDLE", "CurrentLevel": "STOREROOM",
    "OperatingMode": "AUTOMATIC", "Online": true, "PlatformStatus": "READY",
    "WeightKg": 0, "Overload": false, "InterlockStatus": "SAFE",
    "EmergencyStopStatus": "RELEASED", "AlarmCode": "", "FaultCode": "",
    "Timestamp": "2026-11-30T17:18:12+08:00", "safeToMove": true } } }
```

`safeToMove` is `true` only when the lift is online, `IDLE`, `AUTOMATIC`, its
emergency stop is `RELEASED`, the interlock is not `BLOCKED` and there is no
overload. It is advisory: the lift's own interlocks have the final say. Poll
about once a second while the lift moves, every few seconds otherwise.

## Shutter door

### POST /shutter-door/open · POST /shutter-door/close

Same body, replies and refusal codes as the lift commands. Forwarded as ASRS
`OpenShutterDoor` / `CloseShutterDoor` (§5.7–§5.8).

### GET /shutter-door

The ASRS `ShutterDoorStatus` fields (§5.9) plus `open`, `closed` and `moving`:

```json
{ "data": { "shutterDoor": {
    "ShutterDoorId": "DOOR-001", "MovementStatus": "OPEN", "OperatingMode": "AUTOMATIC",
    "Online": true, "EmergencyStopStatus": "RELEASED", "AlarmCode": "", "FaultCode": "",
    "Timestamp": "…", "open": true, "closed": false, "moving": false } } }
```

## Robot status and progress (robot → HMI)

### POST /heartbeat

Every 5–10 seconds. The HMI marks a robot offline after 60 seconds without one.
No `messageId` needed.

```json
{ "robotId": "agv-1", "battery": 87, "charging": false, "location": "STANDBY",
  "alarms": [ { "code": "E3001", "message": "Obstacle detected in path", "severity": "warn" } ] }
```

All fields but `robotId` are optional. `alarms` is the robot's **complete**
list of active alarms: send `[]` when none are active; codes no longer listed
are cleared. `charging` switches the robot between idle and charging on the HMI.

### POST /events

```json
{ "messageId": "m4-17-picked", "robotId": "agv-1", "event": "pallet_picked_up",
  "palletId": "L1-R2-S2", "location": "SCISSOR_LIFT", "fleetTaskId": "M4-17", "details": {} }
```

| `event` | Meaning | Also required |
|---|---|---|
| `arrived` | Reached a location | `location` |
| `pallet_picked_up` | Has the pallet | |
| `pallet_on_lift` | Pallet moved back onto the scissor lift (§7.2 step 13) | |
| `pallet_delivered` | Pallet dropped at its destination | `location` |
| `mission_completed` | Finished; the HMI releases the robot's pallet | |
| `mission_failed` | Aborted; the HMI puts the robot in error. Reason in `details.reason` | |

A `palletId` that differs from the HMI's assignment is recorded with a warning.

## Locations

Fleet map point names are not confirmed yet (question B6). Proposed:
`STANDBY`, `CHARGER`, `SCISSOR_LIFT`, `ASRS_TRANSFER`, `BALLROOM_A`, `BALLROOM_B`.

## HMI side (for our team)

| Setting | Purpose |
|---|---|
| `ROBOT_API_KEYS` | Keys SEER uses, comma-separated, 16+ characters each |
| `ASRS_BASE_URL` | Mao Yuan ASRS PC, e.g. `http://192.168.x.x:8080` (A3, not yet given) |
| `ASRS_TIMEOUT_MS` | 8000 (§2.1) |
| `ASRS_SCISSOR_LIFT_ID`, `ASRS_SHUTTER_DOOR_ID`, … | Document examples until Mao Yuan confirms (A19) |

- The operator screen uses the same equipment through `/api/devices`
  (scissor lift, shutter door, main lift, weight, ASRS profile, and
  `POST /api/devices/asrs/clear-error`: ClearError, then ResumeTask only if the
  clear is accepted).
- Only one lift command and one shutter command can be in flight at a time,
  whoever sends it (robot or operator); a second one is refused with `409`.
- Every ASRS command is logged with its full request and reply (source
  `asrs-interface`); refused and failed status reads are logged, successful ones
  are not.
- `npm run mock:asrs` runs a mock of the Mao Yuan interface on port 18080 for
  testing without the site.

The SEER-facing version of this contract, with the trolley-pickup task step by step and the connection test, is `docs/HMI-Robot-API-for-SEER-M4.pdf`.

## Not covered yet

- **HMI → robot** (dispatching a mission to SEER M4): needs SEER's API (B2/B3).
- Confirmation from Mao Yuan that the new lift and shutter endpoints exist and
  match §5 (A15, A16), and the real IDs and lift positions (A18, A19).
