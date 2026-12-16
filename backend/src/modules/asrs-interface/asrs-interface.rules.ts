import { createHash, randomUUID } from "node:crypto";

// Every Mao Yuan command and query answers with this envelope (§2.2).
export interface AsrsEnvelope {
  InterId: string;
  ResultCode: number;
  ResultMessage: string;
  [field: string]: unknown;
}

// Reads the ASRS reply. ResultCode may arrive as an integer or as a numeric
// string; anything without a usable ResultCode is not a valid reply.
export function parseAsrsReply(value: unknown): AsrsEnvelope | null {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return null;
  const body = value as Record<string, unknown>;
  const raw = body.ResultCode;
  const code =
    typeof raw === "number" ? raw : typeof raw === "string" && /^-?\d+$/.test(raw.trim()) ? Number(raw) : NaN;
  if (!Number.isInteger(code)) return null;
  return {
    ...body,
    InterId: typeof body.InterId === "string" ? body.InterId : "",
    ResultCode: code,
    ResultMessage: typeof body.ResultMessage === "string" ? body.ResultMessage : "",
  };
}

// InterId is a UUID the caller generates (§2.2). A robot command derives it
// from the robot's messageId, so a retried message reaches the ASRS with the
// same InterId and the ASRS can recognise the repeat. Operator commands get a
// random one.
export function interIdFor(messageId?: string): string {
  if (!messageId) return randomUUID();
  const hex = createHash("sha256").update(`hmi-robot:${messageId}`).digest("hex");
  // Shaped as a version-5-style UUID so a strict UUID parser accepts it.
  const variant = ((parseInt(hex[16]!, 16) & 0x3) | 0x8).toString(16);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-${variant}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

// ISO 8601 with the site's UTC offset, e.g. 2026-10-19T08:00:00+08:00 (§2.3).
export function isoWithOffset(date: Date, offsetMinutes = -date.getTimezoneOffset()): string {
  const local = new Date(date.getTime() + offsetMinutes * 60_000);
  const sign = offsetMinutes >= 0 ? "+" : "-";
  const abs = Math.abs(offsetMinutes);
  const hh = String(Math.floor(abs / 60)).padStart(2, "0");
  const mm = String(abs % 60).padStart(2, "0");
  return `${local.toISOString().slice(0, 19)}${sign}${hh}:${mm}`;
}

// Query string for a status read sent as GET (ASRS_STATUS_METHOD=GET): the
// same PascalCase fields as the JSON body, e.g. InterId=…&LiftId=LIFT-001.
export function statusQuery(fields: Record<string, unknown>): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(fields)) {
    if (value !== undefined && value !== null) query.set(key, String(value));
  }
  return query.toString();
}

// Returns a check that allows each key once per window: true the first time,
// false again until windowMs has passed. Used to log a repeated failure once
// instead of on every poll.
export function logThrottle(windowMs: number, now: () => number = Date.now): (key: string) => boolean {
  const last = new Map<string, number>();
  return (key) => {
    const at = now();
    const previous = last.get(key);
    if (previous !== undefined && at - previous < windowMs) return false;
    last.set(key, at);
    return true;
  };
}

const upper = (value: unknown) => (typeof value === "string" ? value.trim().toUpperCase() : "");

// Advisory, from the LiftStatus fields in §5.3: the lift is stationary,
// online, in automatic mode, with no emergency stop, interlock or overload.
// The lift's own interlocks remain the final authority.
export function liftSafeToMove(status: Record<string, unknown>): boolean {
  return (
    status.Online === true &&
    upper(status.MovementStatus) === "IDLE" &&
    upper(status.OperatingMode) === "AUTOMATIC" &&
    upper(status.EmergencyStopStatus) === "RELEASED" &&
    upper(status.InterlockStatus) !== "BLOCKED" &&
    status.Overload !== true
  );
}

// Where the door is, when MovementStatus does not say. The site ASRS keeps
// MovementStatus at IDLE through a whole open or close and reports the change
// in CurrentLevel instead (site test, 16 Dec 2026), the way LiftStatus does.
// The other names are guesses at what Mao Yuan may use.
const SHUTTER_POSITION_FIELDS = ["CurrentLevel", "CurrentLayer", "CurrentPosition", "Position", "DoorStatus", "DoorPosition"];

const anyWord = (value: string, words: string) => new RegExp(`(^|[^A-Z])(${words})([^A-Z]|$)`).test(value);

// From ShutterDoorStatus (§5.9): OPEN and CLOSED are the resting states.
// MovementStatus decides when it is OPEN, CLOSED or MOVING (the document);
// otherwise the position field does (the site). `position` is that field's
// value as received, for the screen.
export function shutterSummary(status: Record<string, unknown>): {
  open: boolean;
  closed: boolean;
  moving: boolean;
  position: string;
  positionField: string | null;
} {
  const movement = upper(status.MovementStatus);
  const positionField =
    SHUTTER_POSITION_FIELDS.find((field) => typeof status[field] === "number" || upper(status[field]) !== "") ?? null;
  const position = positionField === null ? "" : String(status[positionField]).trim();
  if (movement === "OPEN" || movement === "CLOSED" || movement === "MOVING") {
    return { open: movement === "OPEN", closed: movement === "CLOSED", moving: movement === "MOVING", position, positionField };
  }
  const where = position.toUpperCase();
  const moving = anyWord(where, "MOVING|OPENING|CLOSING|RUNNING");
  return {
    open: !moving && anyWord(where, "OPEN|OPENED|UP|RAISED|TOP"),
    closed: !moving && anyWord(where, "CLOSE|CLOSED|DOWN|LOWERED|BOTTOM"),
    moving,
    position,
    positionField,
  };
}
