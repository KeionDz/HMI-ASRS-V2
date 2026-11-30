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
- **HMI → Mao Yuan ASRS**: once `ASRS_BASE_URL` is set, the HMI sends the lift and shutter commands and reads statuses.
- **Developer panel**: the **DEV** button on the screen shows every request received and sent, the server log and a connection test.

What is not connected yet:

- **The operator screen.** The buttons that move equipment or change data are switched off, and the lists are empty ("No data yet") instead of showing sample data.
- **HMI → SEER M4 dispatch** (sending missions to the robots).

## Documents in this folder

| File | For |
|---|---|
| `docs\HMI-ASRS-V2-Release-Notes-2026.11.30c.pdf` | What this version contains, in short |
| `docs\HMI-Robot-API-for-SEER-M4.pdf` | **For SEER**: the endpoints, the trolley-pickup task step by step, the connection test |
| `docs\HMI-ASRS-V2-Site-Test-Plan-2026-12-01.pdf` | Our team: what to test on the deployment PC, in order (internal) |
| `docs\HMI-ASRS-V2-Postman-Guide.pdf` | Checking every connection with Postman |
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
| `ASRS_BASE_URL` | (empty) | Mao Yuan ASRS PC, e.g. `http://192.168.1.60:8080`. Empty = lift/shutter calls answer 503 |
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

## Troubleshooting

| Problem | Fix |
|---|---|
| "Docker Desktop is not running" | Start Docker Desktop, wait for the whale icon to stop animating, try again |
| Port 8080, 8090 or 5432 in use | Change `HMI_PORT`, `ROBOT_API_PORT` or `POSTGRES_PORT` in `.env` |
| "the HMI server stopped unexpectedly" | `docker logs hmi-v2-backend`. A password error means `.env` is not the one this database was created with |
| SEER cannot reach the robot API | Run `allow-robot-api-firewall.bat` as administrator. Check the IP shown by start-hmi.bat; from the M4 server, `http://THIS-PC-IP:8090/health` must answer `{"status":"ok"}` |
| Lift/shutter calls answer 503 | `ASRS_BASE_URL` is empty in `.env` |
| Lift/shutter calls answer 502 or 504 | The ASRS PC cannot be reached or did not answer in 8 s: check its IP/port and that its software runs |
