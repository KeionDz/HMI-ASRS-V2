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

HMI ──HTTP──▶ SEER M4 (robot status every 2 s, clear alarm, soft emergency
              stop, Falcon tasks; see "HMI → SEER M4" below)
```

Robot **status** goes the other way: SEER decided (3 December) that the HMI
reads it from M4's own API instead of the robots pushing it. The M4 task script
still calls this API for the lift and the shutter.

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

The ASRS `ShutterDoorStatus` fields (§5.9) plus `open`, `closed`, `moving`,
`position` and `positionField`:

```json
{ "data": { "shutterDoor": {
    "ShutterDoorId": "DOOR-001", "MovementStatus": "OPEN", "OperatingMode": "AUTOMATIC",
    "Online": true, "EmergencyStopStatus": "RELEASED", "AlarmCode": "", "FaultCode": "",
    "Timestamp": "…", "open": true, "closed": false, "moving": false,
    "position": "", "positionField": null } } }
```

Use `open` / `closed` rather than `MovementStatus`. The site ASRS keeps
`MovementStatus` at `IDLE` through a whole open or close and reports the change
in `CurrentLevel` (site test, 16 Dec 2026). When `MovementStatus` is not `OPEN`,
`CLOSED` or `MOVING`, the HMI reads `open` / `closed` / `moving` from that field
(`positionField`, value in `position`). A value that names no position, such as
`LEVEL-02`, leaves all three `false`.

## Robot status and progress (robot → HMI)

> SEER will not call these two: the HMI polls M4 for status instead (see
> "HMI → SEER M4"). They stay for testing and as a fallback.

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
| `ASRS_BASE_URL` | Mao Yuan ASRS at Park Royal: `http://192.168.100.130:8090` |
| `ASRS_TIMEOUT_MS` | 8000 (§2.1) |
| `ASRS_STATUS_METHOD` | `POST` (JSON body, default) or `GET` (fields in the query string) for the status reads (A16) |
| `ASRS_SCISSOR_LIFT_ID`, `ASRS_SHUTTER_DOOR_ID`, … | Document examples until Mao Yuan confirms (A19) |

- The operator screen uses the same equipment through `/api/devices`
  (scissor lift, shutter door, main lift, weight, ASRS profile,
  `POST /api/devices/asrs/retrieve` (Pallet) and `POST /api/devices/asrs/store`
  (PalletReturn), and `POST /api/devices/asrs/clear-error`: ClearError, then
  ResumeTask only if the clear is accepted).
- Only one lift command, one shutter command and one pallet command can be in
  flight at a time, whoever sends it (robot or operator); a second one is
  refused with `409`.
- Every ASRS command is logged with its full request and reply (source
  `asrs-interface`); refused and failed status reads are logged, successful ones
  are not.
- `npm run mock:asrs` runs a mock of the Mao Yuan interface on port 18080 for
  testing without the site.

The SEER-facing version of this contract, with the trolley-pickup task step by step and the connection test, is `docs/HMI-Robot-API-for-SEER-M4.pdf`.

## HMI → SEER M4

Module `backend/src/modules/m4`. Sources: SEER's "M4 API - Park Royal.pdf" and
the Feishu "M4 Fleet API" page (text copy in `docs/seer-m4/`).

| What | M4 call |
|---|---|
| Robot status and alarms | `GET /api/fleet/robots/all-all?sceneId=…` or `?sceneName=…` |
| Clear the robot's alarms | `POST /api/fleet/robots/{sceneId}/clear-alarm` `{ robotNames }` |
| Soft emergency stop on/off | `POST /api/fleet/robots/{sceneId}/set-soft-emc` `{ robotNames, enable }` |
| Start a Falcon task (custom) | `POST /api/execute` `{ task_label, destination }` → `{ code, msg, taskId }` |
| Task status (custom) | `POST /api/falcon-orders` `{ id }` → `data[].status`: 100 Created, 120 Running, 140 Error, 160 Finished, 180 Cancelled, 200 Failed |

- Every call sends `xyy-app-id` / `xyy-app-key` (`M4_APP_ID`, `M4_APP_KEY`).
  M4 answers `400 { code, message }` when it refuses (the HMI returns `409`
  with that text) and `401` for a wrong app id or key (the HMI returns `502`).
- **Status poller** (`m4.monitor.ts`, every `M4_POLL_MS`, default 2 s): each
  robot that M4 reports online counts as that AGV's heartbeat, with battery
  (0–1 → %), charging, point and alarms (Info alarms are skipped; Warning →
  `warn`; Error and Fatal → `error`). An offline or missing robot gets no
  heartbeat, so the AGV monitor raises its alert after 60 s. A lost M4
  connection is logged once (source `m4-interface`), not on every poll.
- **Robot names**: `M4_ROBOTS=agv-1=<M4 name>,agv-2=<M4 name>`. Unset, the M4
  robots are expected to be named `agv-1` and `agv-2`.
- **Scene**: `M4_SCENE_ID`, or `M4_SCENE_NAME` (the id that clear-alarm and
  set-soft-emc need is then looked up through `GET /api/fleet/scenes/list`).
- **Address**: M4 runs on the HMI PC. `http://127.0.0.1:5800` works for
  `npm run dev`; the release backend runs in Docker and needs
  `http://host.docker.internal:5800` (the release `.env.example` default).
- **Operator routes** (`/api/m4`): `GET /robots` (live status of both robots),
  `POST /robots/:robotId/clear-alarm`, `POST /robots/:robotId/soft-emc`
  `{ "enable": true|false }`, `POST /tasks` `{ "destination", "taskLabel"? }`
  (default label `M4_DROP_OFF_TASK_LABEL`; 200 with `taskId`, 409 if M4
  refuses), `GET /tasks/:taskId`.
- Clear-alarm, soft-emc and execute are logged with request and reply. Every
  call appears in the developer panel's "HMI → M4" tab; the Overview tab has a
  read-only "Test M4 connection" (ping and robot status).
- `npm run mock:m4` serves all of the above on port 18090 (settings in the
  header of `scripts/mock-m4.ts`).

## Not covered yet

- **M4 details SEER has not decided yet**: the method of `/api/execute` and
  `/api/falcon-orders` (POST assumed), the `destination` values, the other
  task labels (store back, retrieve with robot), whether a task can be
  cancelled, and the Park Royal scene and robot names.
- The process workflow (`modules/process`) does not start or follow M4 tasks
  yet, and the AGV screen does not show the live M4 status yet.
- Confirmation from Mao Yuan that the new lift and shutter endpoints exist and
  match §5 (A15, A16), and the real IDs and lift positions (A18, A19).
