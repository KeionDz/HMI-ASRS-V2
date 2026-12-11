import { HttpError } from "../../shared/errors.js";
import { log } from "../../shared/logger.js";
import { clip, recordOutgoing } from "../../shared/request-journal.js";
import { interIdFor, isoWithOffset, logThrottle, parseAsrsReply, statusQuery, type AsrsEnvelope } from "./asrs-interface.rules.js";

// HTTP client for the Mao Yuan ASRS interface ("Park Royal – ASRS Integration
// API Reference", Eastwerks). Every endpoint is /InterfaceLogic/WCSInterface/
// <Name>. Commands are POST with a JSON body. The document shows the status
// reads (LiftStatus, Weight, ShutterDoorStatus, MainLiftStatus, ASRSProfile)
// as GET with the same fields (question A16): they are POST with a JSON body
// unless ASRS_STATUS_METHOD=GET, which sends the fields as a query string.

export type AsrsEndpoint =
  | "Pallet"
  | "PalletReturn"
  | "LiftUp"
  | "LiftDown"
  | "LiftStatus"
  | "Weight"
  | "ClearError"
  | "ResumeTask"
  | "OpenShutterDoor"
  | "CloseShutterDoor"
  | "ShutterDoorStatus"
  | "MainLiftStatus"
  | "ASRSProfile";

const COMMANDS: ReadonlySet<AsrsEndpoint> = new Set([
  "Pallet",
  "PalletReturn",
  "LiftUp",
  "LiftDown",
  "ClearError",
  "ResumeTask",
  "OpenShutterDoor",
  "CloseShutterDoor",
]);

export const asrsConfig = {
  baseUrl: () => process.env.ASRS_BASE_URL?.trim().replace(/\/+$/, "") || null,
  timeoutMs: () => {
    const value = Number(process.env.ASRS_TIMEOUT_MS);
    return Number.isFinite(value) && value > 0 ? value : 8_000; // §2.1
  },
  statusMethod: (): "GET" | "POST" => (process.env.ASRS_STATUS_METHOD?.trim().toUpperCase() === "GET" ? "GET" : "POST"),
  // Example values from the interface document until Mao Yuan confirms the
  // real ones (question A19).
  scissorLiftId: () => process.env.ASRS_SCISSOR_LIFT_ID?.trim() || "LIFT-001",
  mainLiftId: () => process.env.ASRS_MAIN_LIFT_ID?.trim() || "LIFT-001",
  shutterDoorId: () => process.env.ASRS_SHUTTER_DOOR_ID?.trim() || "DOOR-001",
  asrsId: () => process.env.ASRS_ID?.trim() || "ASRS-001",
  weightSensorId: () => process.env.ASRS_WEIGHT_SENSOR_ID?.trim() || "WS-001",
};

// The operator screen reads the ASRS status every few seconds, around the
// clock. While the ASRS is down or refuses a status read, the same failure is
// logged once a minute per endpoint instead of on every read. Commands are
// always logged.
const statusLogAllowed = logThrottle(60_000);

export interface AsrsCallResult {
  endpoint: AsrsEndpoint;
  interId: string;
  accepted: boolean; // ResultCode === 0
  reply: AsrsEnvelope;
  durationMs: number;
}

// Sends one call. Returns the ASRS reply whether it accepted or refused (a
// refusal is a normal answer). Throws HttpError when the ASRS cannot be
// reached or answers with something that is not a valid reply:
// 503 not configured, 504 timeout, 502 unreachable or invalid reply.
export async function callAsrs(
  endpoint: AsrsEndpoint,
  fields: Record<string, unknown>,
  options: { actor: string; messageId?: string },
): Promise<AsrsCallResult> {
  const baseUrl = asrsConfig.baseUrl();
  if (!baseUrl) {
    throw new HttpError(503, "ASRS connection is not configured: set ASRS_BASE_URL on the HMI");
  }

  const interId = interIdFor(options.messageId);
  const request = { InterId: interId, ...fields };
  const command = COMMANDS.has(endpoint);
  const method = command ? "POST" : asrsConfig.statusMethod();
  const path = `${baseUrl}/InterfaceLogic/WCSInterface/${endpoint}`;
  const url = method === "GET" ? `${path}?${statusQuery(request)}` : path;
  const started = Date.now();

  let httpStatus: number | null = null;
  let text = "";
  try {
    const response = await fetch(url, {
      method,
      ...(method === "POST"
        ? { headers: { "Content-Type": "application/json; charset=utf-8" }, body: JSON.stringify(request) }
        : {}),
      signal: AbortSignal.timeout(asrsConfig.timeoutMs()),
    });
    httpStatus = response.status;
    text = await response.text();
  } catch (error) {
    const timedOut = error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
    const message = timedOut
      ? `ASRS did not answer ${endpoint} within ${asrsConfig.timeoutMs() / 1000} s`
      : `ASRS could not be reached for ${endpoint}`;
    recordOutgoing({ target: "asrs", endpoint, method, url, actor: options.actor, ok: false, httpStatus: null, durationMs: Date.now() - started, request, response: null, error: `${message}: ${String(error)}` }, !command);
    if (command || statusLogAllowed(`${endpoint} ${message}`)) {
      await record("error", `${message}`, { endpoint, url, request, actor: options.actor, durationMs: Date.now() - started, error: String(error) });
    }
    throw new HttpError(timedOut ? 504 : 502, message);
  }

  const durationMs = Date.now() - started;
  let parsed: unknown = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = null;
  }
  const reply = parseAsrsReply(parsed);

  if (!reply || httpStatus < 200 || httpStatus >= 300) {
    const message = `ASRS gave an invalid reply to ${endpoint} (HTTP ${httpStatus})`;
    recordOutgoing({ target: "asrs", endpoint, method, url, actor: options.actor, ok: false, httpStatus, durationMs, request, response: clip(parsed ?? text.slice(0, 2000)), error: message }, !command);
    if (command || statusLogAllowed(`${endpoint} ${message}`)) {
      await record("error", message, { endpoint, url, request, actor: options.actor, durationMs, httpStatus, body: text.slice(0, 2000) });
    }
    throw new HttpError(502, message);
  }

  const accepted = reply.ResultCode === 0;
  recordOutgoing({ target: "asrs", endpoint, method, url, actor: options.actor, ok: accepted, httpStatus, durationMs, request, response: clip(parsed), error: null }, !command);
  // Every command is logged with its full request and reply (the debug panel
  // reads these). Successful status reads are not, since they are polled
  // every second or two and would flood the log; refused ones are.
  if (command || (!accepted && statusLogAllowed(`${endpoint} refused ${reply.ResultCode}`))) {
    await record(
      accepted ? "info" : "warn",
      accepted
        ? `ASRS accepted ${endpoint}`
        : `ASRS refused ${endpoint}: ${reply.ResultCode} ${reply.ResultMessage}`.trim(),
      { endpoint, url, request, reply, actor: options.actor, durationMs, httpStatus },
    );
  }
  return { endpoint, interId, accepted, reply, durationMs };
}

async function record(level: "info" | "warn" | "error", message: string, details: Record<string, unknown>) {
  try {
    await log({
      level,
      category: "device",
      source: "asrs-interface",
      actor: typeof details.actor === "string" ? details.actor : "system",
      message,
      details,
    });
  } catch (error) {
    console.error("[ASRS interface] Logging failed:", error);
  }
}

// ── One function per documented endpoint ──────────────────────────────────

type Who = { actor: string; messageId?: string };

export const asrsApi = {
  retrievePallet: (input: { taskId: string; palletCode: string; endStation: string; beginCell: string }, who: Who) =>
    callAsrs("Pallet", {
      TaskID: input.taskId,
      PalletCode: input.palletCode,
      EndStation: input.endStation,
      BeginCell: input.beginCell,
    }, who),
  returnPallet: (input: { taskId: string; palletCode: string; beginStation: string; endLevel: string }, who: Who) =>
    callAsrs("PalletReturn", {
      TaskID: input.taskId,
      PalletCode: input.palletCode,
      BeginStation: input.beginStation,
      EndLevel: input.endLevel,
    }, who),
  liftUp: (who: Who) => callAsrs("LiftUp", { LiftId: asrsConfig.scissorLiftId() }, who),
  liftDown: (who: Who) => callAsrs("LiftDown", { LiftId: asrsConfig.scissorLiftId() }, who),
  liftStatus: (who: Who) => callAsrs("LiftStatus", { LiftId: asrsConfig.scissorLiftId() }, who),
  openShutter: (who: Who) => callAsrs("OpenShutterDoor", { ShutterDoorId: asrsConfig.shutterDoorId() }, who),
  closeShutter: (who: Who) => callAsrs("CloseShutterDoor", { ShutterDoorId: asrsConfig.shutterDoorId() }, who),
  shutterStatus: (who: Who) => callAsrs("ShutterDoorStatus", { ShutterDoorId: asrsConfig.shutterDoorId() }, who),
  mainLiftStatus: (who: Who) => callAsrs("MainLiftStatus", { LiftId: asrsConfig.mainLiftId() }, who),
  weight: (sensorId: string | undefined, who: Who) =>
    callAsrs("Weight", { SensorId: sensorId ?? asrsConfig.weightSensorId() }, who),
  profile: (who: Who) => callAsrs("ASRSProfile", { ASRSId: asrsConfig.asrsId() }, who),
  clearError: (input: { errorCode: string; operatorId: string }, who: Who) =>
    callAsrs("ClearError", {
      ErrorCode: input.errorCode,
      OperatorId: input.operatorId,
      Timestamp: isoWithOffset(new Date()),
    }, who),
  resumeTask: (input: { taskId: string; operatorId: string }, who: Who) =>
    callAsrs("ResumeTask", {
      TaskID: input.taskId,
      OperatorId: input.operatorId,
      Timestamp: isoWithOffset(new Date()),
    }, who),
};
