import type { RobotAlarm, RobotHeartbeatInput } from "../robot/robot.types.js";

// Pure rules for the SEER M4 interface (docs/seer-m4/M4-Fleet-API.md and
// "M4 API - Park Royal.pdf"). No I/O here, so the tests need no M4 server.

// ── Robot names ─────────────────────────────────────────────────────────────

export const HMI_ROBOT_IDS = ["agv-1", "agv-2"] as const;

export interface RobotName {
  robotId: string; // HMI id (agv_state)
  m4Name: string; // robot name in the M4 scene
}

// M4_ROBOTS="agv-1=AMB-01,agv-2=AMB-02". Unset: the M4 robots carry the HMI
// ids as their names. SEER has not named the Park Royal robots yet.
export function parseRobotNames(value: string | undefined): RobotName[] {
  if (!value?.trim()) return HMI_ROBOT_IDS.map((robotId) => ({ robotId, m4Name: robotId }));

  const names = value
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const match = /^([^=\s]+)\s*=\s*(\S(?:.*\S)?)$/.exec(part);
      if (!match || !HMI_ROBOT_IDS.includes(match[1] as (typeof HMI_ROBOT_IDS)[number])) {
        throw new Error(`M4_ROBOTS entry "${part}" must look like agv-1=<M4 robot name>`);
      }
      return { robotId: match[1]!, m4Name: match[2]! };
    });

  for (const key of ["robotId", "m4Name"] as const) {
    const seen = new Set<string>();
    for (const name of names) {
      if (seen.has(name[key])) throw new Error(`M4_ROBOTS lists ${name[key]} twice`);
      seen.add(name[key]);
    }
  }
  return names;
}

// The M4 task script may send either the HMI id or the M4 robot name.
export function hmiRobotId(id: string, names: RobotName[]): string {
  return names.find((name) => name.m4Name === id)?.robotId ?? id;
}

// ── Robot reports (GET /api/fleet/robots/all-all) ───────────────────────────

export interface M4RobotAlarm {
  level?: string; // Info | Warning | Error | Fatal
  code?: string | number;
  message?: string;
  times?: number;
  timestamp?: number;
}

// The UiRobotReport fields the HMI uses. M4 sends many more.
export interface M4RobotReport {
  name?: string;
  online?: boolean;
  offDuty?: boolean;
  disabled?: boolean;
  connectMsg?: unknown;
  p?: string | null;
  emc?: boolean;
  sEmc?: boolean;
  blocked?: boolean;
  blockedMsg?: number | null;
  alarms?: M4RobotAlarm[];
  battery?: number;
  charging?: boolean;
  cmdStatus?: string;
  targetPoint?: string | null;
  cuOrderId?: string | null;
  rTime?: number | string;
}

// RobotSelfReportMain.blockedReason.
const BLOCKED_REASONS = [
  "ultrasonic sensor",
  "laser",
  "fall-prevention sensor",
  "collision sensor",
  "infrared sensor",
  "vehicle lock switch",
  "dynamic obstacle",
  "virtual laser point",
  "3D camera",
];

export function blockedReason(code: unknown): string | null {
  return typeof code === "number" && Number.isInteger(code) ? (BLOCKED_REASONS[code] ?? `reason ${code}`) : null;
}

// Info alarms are notices, not faults; Warning → warn; Error and Fatal → error.
export function alarmsFromReport(report: M4RobotReport): RobotAlarm[] {
  const alarms: RobotAlarm[] = [];
  for (const alarm of report.alarms ?? []) {
    const level = String(alarm.level ?? "Error");
    if (level === "Info") continue;
    const code = String(alarm.code ?? "").trim().slice(0, 100);
    if (!code || alarms.some((existing) => existing.code === code)) continue;
    alarms.push({
      code,
      message: (String(alarm.message ?? "").trim() || `M4 alarm ${code}`).slice(0, 500),
      severity: level === "Warning" ? "warn" : "error",
    });
  }
  return alarms;
}

// An online robot counts as a heartbeat. An offline or missing one does not,
// so the AGV heartbeat monitor flags it after its usual timeout.
export function heartbeatFromReport(robotId: string, report: M4RobotReport | undefined): RobotHeartbeatInput | null {
  if (!report || report.online !== true) return null;
  const input: RobotHeartbeatInput = { robotId, alarms: alarmsFromReport(report) };
  if (typeof report.battery === "number" && Number.isFinite(report.battery)) {
    input.battery = Math.round(Math.min(1, Math.max(0, report.battery)) * 100);
  }
  if (typeof report.charging === "boolean") input.charging = report.charging;
  if (typeof report.p === "string" && report.p.trim()) input.location = report.p.trim().slice(0, 100);
  return input;
}

// What the operator screen shows per robot: the fields SEER highlighted.
export function robotSummary(robot: RobotName, report: M4RobotReport | undefined) {
  if (!report) return { ...robot, found: false as const };
  return {
    ...robot,
    found: true as const,
    online: report.online === true,
    offDuty: report.offDuty === true,
    disabled: report.disabled === true,
    connectMsg: report.connectMsg ?? null,
    point: report.p ?? null,
    emergencyStop: report.emc === true,
    softEmergencyStop: report.sEmc === true,
    blocked: report.blocked === true,
    blockedReason: report.blocked === true ? blockedReason(report.blockedMsg) : null,
    battery: typeof report.battery === "number" ? Math.round(report.battery * 100) : null,
    charging: report.charging === true,
    cmdStatus: report.cmdStatus ?? null,
    targetPoint: report.targetPoint ?? null,
    currentOrderId: report.cuOrderId ?? null,
    alarms: (report.alarms ?? []).map((alarm) => ({
      level: alarm.level ?? null,
      code: alarm.code === undefined ? null : String(alarm.code),
      message: alarm.message ?? null,
      times: alarm.times ?? null,
      timestamp: typeof alarm.timestamp === "number" ? new Date(alarm.timestamp).toISOString() : null,
    })),
  };
}

// ── Falcon tasks (SEER's /api/execute and /api/falcon-orders) ───────────────

const FALCON_STATUSES: Record<number, { name: string; final: boolean; ok: boolean }> = {
  100: { name: "Created", final: false, ok: true },
  120: { name: "Running", final: false, ok: true },
  140: { name: "Error", final: false, ok: false },
  160: { name: "Finished", final: true, ok: true },
  180: { name: "Cancelled", final: true, ok: false },
  200: { name: "Failed", final: true, ok: false },
};

// "Error" (140) is not final: the task waits for recovery in M4.
export function falconStatus(code: unknown) {
  const known = typeof code === "number" ? FALCON_STATUSES[code] : undefined;
  return known ?? { name: `Unknown (${String(code)})`, final: false, ok: false };
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

// Both replies carry an application code next to the HTTP status: 200 = OK.
// The message field is "msg" in one example and "Msg" in the other.
function envelope(body: unknown): { code: number | null; message: string } | null {
  if (!isObject(body)) return null;
  const code = typeof body.code === "number" ? body.code : Number.isFinite(Number(body.code)) ? Number(body.code) : null;
  const message = [body.msg, body.Msg, body.message].find((value) => typeof value === "string") as string | undefined;
  return { code, message: message ?? "" };
}

export function parseExecuteReply(body: unknown): { accepted: boolean; taskId: string | null; message: string } | null {
  const head = envelope(body);
  if (!head || head.code === null) return null;
  const taskId = isObject(body) && typeof body.taskId === "string" && body.taskId.trim() ? body.taskId.trim() : null;
  return { accepted: head.code === 200 && taskId !== null, taskId, message: head.message };
}

export interface FalconTask {
  id: string;
  label: string | null;
  status: number | null;
  statusName: string;
  final: boolean;
  ok: boolean;
  endedReason: string | null;
  createdOn: string | null;
  modifiedOn: string | null;
  endedOn: string | null;
}

const isoFromMs = (value: unknown) => (typeof value === "number" && value > 0 ? new Date(value).toISOString() : null);

export function parseFalconOrdersReply(body: unknown, taskId: string): { found: FalconTask | null; message: string } | null {
  const head = envelope(body);
  if (!head || head.code !== 200 || !isObject(body) || !Array.isArray(body.data)) return null;
  const row = body.data.find((entry): entry is Record<string, unknown> => isObject(entry) && entry.id === taskId);
  if (!row) return { found: null, message: head.message };
  const status = typeof row.status === "number" ? row.status : null;
  const known = falconStatus(status);
  return {
    message: head.message,
    found: {
      id: taskId,
      label: typeof row.defLabel === "string" ? row.defLabel : null,
      status,
      statusName: typeof row.statusName === "string" && row.statusName ? row.statusName : known.name,
      final: known.final,
      ok: known.ok,
      endedReason: typeof row.endedReason === "string" && row.endedReason ? row.endedReason : null,
      createdOn: isoFromMs(row.createdOn),
      modifiedOn: isoFromMs(row.modifiedOn),
      endedOn: isoFromMs(row.endedOn),
    },
  };
}
