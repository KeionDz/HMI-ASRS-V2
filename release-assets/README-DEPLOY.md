# HMI-ASRS V2: client PC deployment

This folder runs the Park Royal ASRS operator HMI on one Windows PC, using Docker.
It contains no source code.

## What this release includes

| Part | Container | Address |
|---|---|---|
| Operator screen | `hmi-v2-frontend` | http://localhost:8080 (this PC only) |
| HMI server (backend) | `hmi-v2-backend` | reached through the two addresses in this table |
| Robot API for SEER M4 | `hmi-v2-frontend` → backend | http://THIS-PC-IP:8090/api/robot/v1 (network, API key) |
| Database (PostgreSQL 16) | `hmi-v2-postgres` | localhost:5432 (this PC only) |

What works:

- **Robot API for SEER M4**: scissor lift up/down, shutter door open/close, their statuses, heartbeat and events. The document `docs\HMI-Robot-API-for-SEER-M4.pdf` describes it.
- **HMI → Mao Yuan ASRS**: once `ASRS_BASE_URL` is set, the HMI sends the lift, shutter and store/retrieve pallet commands and reads statuses.
- **Live ASRS status on the screen**: the ASRS and Scissor Lift chips in the top bar, the system status and the Available / Occupied counts in the footer (from the ASRS storage profile), and the subsystem health lists. Green = online, red = the ASRS cannot be reached (hover for the reason).
- **Shutter + Lift screen**: live door and lift status, and Raise / Lower Door and lift UP / DOWN send the real commands to the ASRS after a confirmation. Emergency Stop and Resume cannot act through the ASRS (it has no stop command yet): they tell the operator to use the stop at the lift.
- **Developer panel**: the **DEV** button on the screen shows every request received and sent, the server log and a connection test. Its **ASRS test** tab lists every pallet in the ASRS and sends store/retrieve for commissioning (see *Testing the equipment* below).

What is not connected yet:

- **The other operator screens** (Events, Storage, AGV, Assets, Schedule). All their buttons can be pressed, but they run the screen's own demo behaviour and **do not move anything**; their lists are empty ("No data yet").
- **HMI → SEER M4 dispatch** (sending missions to the robots).

## Documents in this folder

| File | For |
|---|---|
| `docs\HMI-ASRS-V2-Release-Notes-2026.11.30c.pdf` | What this version contains, in short |
| `docs\HMI-Robot-API-for-SEER-M4.pdf` | **For SEER**: the endpoints, the trolley-pickup task step by step, the connection test |
| `docs\HMI-ASRS-V2-Site-Test-Plan-2026-12-01.pdf` | Our team: what to test on the deployment PC, in order (internal) |
| `docs\HMI-ASRS-V2-Postman-Guide.pdf` | Checking every connection with Postman |
| `docs\Park Royal - ASRS Integration API Reference.pdf` | The Mao Yuan ASRS interface (Eastwerks): every endpoint and field the HMI sends |
| `postman\` | Postman collection and Site environment to import |

## Requirements

- Windows 10 or 11, with Docker Desktop running and set to start when you sign in
- Google Chrome or Microsoft Edge, for full-screen mode
- About 1.5 GB of free disk space
- For the robot API: this PC and the SEER M4 server on the same network

## First-time install

1. Copy this whole folder to the PC, for example to `C:\HMI-ASRS-V2\`. Keep it somewhere permanent, because the desktop icon points into it.
2. Double-click **start-hmi.bat**. It:
   - loads the images (a few minutes, once per release);
   - creates `.env` with a random database password and a random robot API key;
   - starts everything and waits until it is ready;
   - creates or updates the **ASRS HMI V2** desktop icon;
   - opens the screen full-screen;
   - shows the robot API address(es) for SEER.
3. Once, right-click **allow-robot-api-firewall.bat** → **Run as administrator**. This lets SEER M4 reach port 8090 through Windows Firewall. To allow only the M4 server, run it from an administrator prompt with that server's IP: `allow-robot-api-firewall.bat 192.168.1.20`.

From then on, start the system with the **ASRS HMI V2** desktop icon.

## Installing a newer release

1. Copy the new release folder **next to** the old one, e.g. `C:\HMI-ASRS-V2\hmi-asrs-v2-2026.11.30c\`.
2. Double-click **start-hmi.bat** in the new folder. You don't need to stop the old one first.
   - It copies `.env` from the previous release folder, so the database password still matches, and adds any new settings.
   - The desktop icon moves to the new folder. Its tooltip shows the release number.
   - The database and its data are kept.

## Settings (.env)

Edit `.env` in Notepad, save, then run **start-hmi.bat** again to apply.

| Setting | Default | Meaning |
|---|---|---|
| `ASRS_BASE_URL` | `http://192.168.100.130:8090` | Mao Yuan ASRS at Park Royal. An empty value from an older release is filled in with this address. Empty = lift/shutter/pallet calls answer 503 |
| `ASRS_STATUS_METHOD` | POST | How status reads are sent. Set `GET` if the ASRS answers 404 or 405 to `LiftStatus` / `ShutterDoorStatus` |
| `ASRS_SCISSOR_LIFT_ID` … `ASRS_WEIGHT_SENSOR_ID` | `LIFT-001` … | Equipment IDs from Mao Yuan |
| `ROBOT_API_KEYS` | random | The key SEER sends in the `x-api-key` header. Give it to SEER privately |
| `ROBOT_API_PORT` | 8090 | Robot API port on the network |
| `ROBOT_API_PUBLIC_URL` | (empty) | Optional: the address SEER uses, shown in the DEV panel |
| `DEV_PANEL_ENABLED` | true | Set to `false` after commissioning to hide the DEV button |
| `HMI_PORT` / `HMI_BIND` | 8080 / 127.0.0.1 | Operator screen. Keep it on 127.0.0.1: these routes have no login |
| `POSTGRES_PASSWORD` | random | Set once when the database is created. **Never change it** |

Keep a copy of `.env` somewhere safe. If it is lost, the database password is lost with it.

## Daily use

| To | Do this |
|---|---|
| Start the system | Double-click the **ASRS HMI V2** desktop icon |
| Leave full-screen | Press **Alt+F4** |
| Reopen the screen without restarting | Double-click **open-kiosk.bat** |
| See what the HMI received and sent | Click **DEV** (bottom right, above the status bar) |
| Stop the system | Double-click **stop-hmi.bat** |

Stopping keeps all data. The database lives in the Docker volume `hmi_asrs_v2_pgdata`. Never run `docker compose down -v`: it deletes that volume.

## Checking the connections

- **DEV → Overview → Test ASRS connection**: two status reads from the ASRS. Nothing moves.
- **DEV → Robot API (M4)**: every call SEER M4 makes, with its request and the HMI's answer. Calls from other PCs may show Docker's gateway address (e.g. 172.x.x.x) instead of the caller's real IP.
- **Postman**: import the collection and the Site environment from `postman\`. The guide is `docs\HMI-ASRS-V2-Postman-Guide.pdf`.

## Testing the equipment (DEV → ASRS test)

Only with someone standing at the equipment and the area clear.

1. `ASRS_BASE_URL` is already `http://192.168.100.130:8090`. If Mao Yuan gave other equipment IDs, set them in `.env`, then run **start-hmi.bat** again. From this PC, `Test-NetConnection 192.168.100.130 -Port 8090` in PowerShell must say `TcpTestSucceeded : True`.
2. **DEV → Overview → Test ASRS connection**: both status reads must say OK. Nothing moves.
3. **DEV → ASRS test**: the scissor lift and shutter door status refresh every 2 seconds. (The **Shutter + Lift** screen moves the lift and door too.)
   - **Lift UP / Lift DOWN** (`LiftUp` / `LiftDown`) and **Open door / Close door** (`OpenShutterDoor` / `CloseShutterDoor`).
   - **Pallets in the ASRS**: every storage location from the ASRS profile, by level (3 levels × 14 locations), refreshed every 5 seconds. **Use for Retrieve** on a pallet fills PalletCode and BeginCell (= its LocationId, e.g. `031110`) and a test TaskID. **Store here** on a free slot fills EndLevel.
   - **Retrieve pallet** (`Pallet`): TaskID, PalletCode, BeginCell (storage cell), EndStation. EndStation is typed in: get the station names from Mao Yuan.
   - **Store pallet** (`PalletReturn`): TaskID, PalletCode, BeginStation, EndLevel (storage level). BeginStation is typed in.
   - Every button asks for confirmation. The result list shows the ASRS's ResultCode and message: `0` = accepted (the move has started, not finished), anything else = refused, with the reason.
4. **DEV → HMI → ASRS** shows exactly what was sent and what came back. Copy (the clipboard button) sends a tab to the developers.

The same commands are in Postman folder 6. Fill in the store/retrieve values in the Site environment first.

## Troubleshooting

| Problem | Fix |
|---|---|
| "Docker Desktop is not running" | Start Docker Desktop, wait for the whale icon to stop animating, try again |
| Port 8080, 8090 or 5432 in use | Change `HMI_PORT`, `ROBOT_API_PORT` or `POSTGRES_PORT` in `.env` |
| "the HMI server stopped unexpectedly" | `docker logs hmi-v2-backend`. A password error means `.env` is not the one this database was created with |
| SEER cannot reach the robot API | Run `allow-robot-api-firewall.bat` as administrator. Check the IP shown by start-hmi.bat; from the M4 server, `http://THIS-PC-IP:8090/health` must answer `{"status":"ok"}` |
| Lift/shutter calls answer 503 | `ASRS_BASE_URL` is empty in `.env` |
| Status reads fail but commands work, or the ASRS answers 404/405 | Set `ASRS_STATUS_METHOD=GET` in `.env` and run start-hmi.bat again |
| Lift/shutter calls answer 502 or 504 | The ASRS PC cannot be reached or did not answer in 8 s: check its IP/port and that its software runs |
