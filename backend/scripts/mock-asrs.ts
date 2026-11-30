// Mock of the Mao Yuan ASRS interface for testing the HMI without the site.
// Follows "Park Royal – Mao Yuan Interface" (Eastwerks): every endpoint is
// /InterfaceLogic/WCSInterface/<Name>, answers the common envelope, and uses
// the §6 result codes. NOT the real ASRS: values the vendor has not confirmed
// (positions, IDs, timings) are placeholders.
//
//   npm run mock:asrs                     listens on 127.0.0.1:18080
//   MOCK_ASRS_PORT=19000 MOCK_MOVE_MS=3000 npm run mock:asrs
//
// Test controls (not part of the vendor interface):
//   POST /__mock/state     merge { estop, mode, interlock, online, fault, delayMs }
//   GET  /__mock/received  every request received, oldest first
//   POST /__mock/reset     back to the starting state

import { createServer, type IncomingMessage, type ServerResponse } from "node:http";

const PORT = Number(process.env.MOCK_ASRS_PORT ?? 18080);
const MOVE_MS = Number(process.env.MOCK_MOVE_MS ?? 1500);
const LIFT_ID = process.env.ASRS_SCISSOR_LIFT_ID ?? "LIFT-001";
const DOOR_ID = process.env.ASRS_SHUTTER_DOOR_ID ?? "DOOR-001";

type Level = "HOME" | "STOREROOM";

function initialState() {
  return {
    lift: { level: "HOME" as Level, moving: false },
    shutter: { movement: "CLOSED" as "OPEN" | "CLOSED" | "MOVING" },
    estop: false,
    mode: "AUTOMATIC",
    interlock: "SAFE",
    online: true,
    fault: null as null | { code: string; message: string; stillActive: boolean },
    delayMs: 0,
  };
}

let state = initialState();
let received: Array<{ at: string; endpoint: string; body: unknown }> = [];

const now = () => new Date().toISOString();

function envelope(interId: unknown, code: number, message: string, extra: Record<string, unknown> = {}) {
  return { InterId: typeof interId === "string" ? interId : "", ResultCode: code, ResultMessage: message, ...extra };
}

// Shared refusal checks for the lift and the shutter (§6).
function refusal(): [number, string] | null {
  if (!state.online) return [3, "Lift offline or sensor disconnected"];
  if (state.estop) return [4, "Emergency stop active"];
  if (state.mode !== "AUTOMATIC") return [7, "Not in automatic mode"];
  if (state.interlock === "BLOCKED") return [6, "Interlock blocked"];
  return null;
}

function liftStatus() {
  return {
    LiftId: LIFT_ID,
    MovementStatus: state.lift.moving ? "MOVING" : state.estop ? "STOPPED" : "IDLE",
    CurrentLevel: state.lift.level,
    OperatingMode: state.mode,
    Online: state.online,
    PlatformStatus: "READY",
    WeightKg: 0,
    Overload: false,
    InterlockStatus: state.interlock,
    EmergencyStopStatus: state.estop ? "ACTIVE" : "RELEASED",
    AlarmCode: "",
    FaultCode: state.fault?.code ?? "",
    Timestamp: now(),
  };
}

function moveLift(target: Level): [number, string] {
  const refused = refusal();
  if (refused) return refused;
  if (state.lift.moving) return [2, "Lift busy (already moving)"];
  if (state.lift.level === target) return [5, "Already at the end position"];
  state.lift.moving = true;
  setTimeout(() => {
    state.lift.moving = false;
    if (!state.estop) state.lift.level = target;
  }, MOVE_MS);
  return [0, "OK"];
}

function moveShutter(target: "OPEN" | "CLOSED"): [number, string] {
  const refused = refusal();
  if (refused) return refused;
  if (state.shutter.movement === "MOVING") return [2, "Shutter door busy (already moving)"];
  if (state.shutter.movement === target) return [5, "Already at the end position"];
  state.shutter.movement = "MOVING";
  setTimeout(() => {
    state.shutter.movement = target;
  }, MOVE_MS);
  return [0, "OK"];
}

function handle(endpoint: string, body: Record<string, unknown>) {
  const id = body.InterId;
  const wrongLift = (key: string) => body[key] !== undefined && body[key] !== LIFT_ID;

  switch (endpoint) {
    case "LiftUp":
    case "LiftDown": {
      if (wrongLift("LiftId")) return envelope(id, 1, "Lift not found");
      const [code, message] = moveLift(endpoint === "LiftUp" ? "STOREROOM" : "HOME");
      return envelope(id, code, message);
    }
    case "LiftStatus":
      if (wrongLift("LiftId")) return envelope(id, 1, "Lift not found");
      return envelope(id, 0, "OK", liftStatus());
    case "OpenShutterDoor":
    case "CloseShutterDoor": {
      if (body.ShutterDoorId !== undefined && body.ShutterDoorId !== DOOR_ID) return envelope(id, 1, "Shutter door not found");
      const [code, message] = moveShutter(endpoint === "OpenShutterDoor" ? "OPEN" : "CLOSED");
      return envelope(id, code, message);
    }
    case "ShutterDoorStatus":
      return envelope(id, 0, "OK", {
        ShutterDoorId: DOOR_ID,
        MovementStatus: state.shutter.movement,
        OperatingMode: state.mode,
        Online: state.online,
        EmergencyStopStatus: state.estop ? "ACTIVE" : "RELEASED",
        AlarmCode: "",
        FaultCode: "",
        Timestamp: now(),
      });
    case "MainLiftStatus":
      return envelope(id, 0, "OK", { ...liftStatus(), LiftId: body.LiftId ?? "LIFT-001", CurrentLevel: "LEVEL-01" });
    case "Weight":
      return envelope(id, 0, "OK", {
        SensorId: body.SensorId ?? "WS-001",
        AssignedPosition: "PLATFORM-01",
        WeightKg: 125.5,
        Unit: "kg",
        Stable: true,
        Overload: false,
        Loaded: true,
        ConnectionStatus: "CONNECTED",
        Heartbeat: "OK",
        ErrorCode: "",
        Timestamp: now(),
      });
    case "ASRSProfile":
      return envelope(id, 0, "OK", {
        ASRSId: body.ASRSId ?? "ASRS-001",
        StorageLocations: [
          { LocationId: "010101", PalletId: "PALLET-001", WeightKg: 120, Status: "Occupied", Level: 1, Row: 1, Depth: 1 },
          { LocationId: "010102", PalletId: "", WeightKg: 0, Status: "Available", Level: 1, Row: 1, Depth: 2 },
          { LocationId: "020101", PalletId: "PALLET-002", WeightKg: 88, Status: "Occupied", Level: 2, Row: 1, Depth: 1 },
        ],
        Timestamp: now(),
      });
    case "ClearError":
      if (!state.fault || String(body.ErrorCode) !== state.fault.code) return envelope(id, 1, "Error code not found");
      if (state.fault.stillActive) return envelope(id, 8, "Fault still active, cannot clear");
      state.fault = null;
      return envelope(id, 0, "OK");
    case "ResumeTask":
      return state.fault ? envelope(id, 8, "Fault still active, cannot resume") : envelope(id, 0, "OK");
    case "Pallet":
    case "PalletReturn":
      return envelope(id, 0, "OK");
    default:
      return null;
  }
}

function readBody(request: IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve) => {
    let text = "";
    request.on("data", (chunk) => (text += chunk));
    request.on("end", () => {
      try {
        const value = text ? JSON.parse(text) : {};
        resolve(value && typeof value === "object" ? value : {});
      } catch {
        resolve({});
      }
    });
  });
}

function json(response: ServerResponse, status: number, value: unknown) {
  response.writeHead(status, { "Content-Type": "application/json" });
  response.end(JSON.stringify(value));
}

const server = createServer(async (request, response) => {
  const url = new URL(request.url ?? "/", `http://${request.headers.host}`);
  const body = await readBody(request);

  if (url.pathname === "/__mock/state" && request.method === "POST") {
    state = { ...state, ...body } as typeof state;
    return json(response, 200, state);
  }
  if (url.pathname === "/__mock/received") return json(response, 200, received);
  if (url.pathname === "/__mock/reset" && request.method === "POST") {
    state = initialState();
    received = [];
    return json(response, 200, state);
  }

  const match = /^\/InterfaceLogic\/WCSInterface\/([A-Za-z]+)$/.exec(url.pathname);
  if (!match) return json(response, 404, { error: "Not found" });

  received.push({ at: now(), endpoint: match[1]!, body });
  const reply = handle(match[1]!, body);
  if (!reply) return json(response, 404, { error: `Unknown endpoint ${match[1]}` });

  if (state.delayMs > 0) await new Promise((resolve) => setTimeout(resolve, state.delayMs));
  json(response, 200, reply);
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`Mock ASRS (Mao Yuan interface) on http://127.0.0.1:${PORT}/InterfaceLogic/WCSInterface/`);
});
