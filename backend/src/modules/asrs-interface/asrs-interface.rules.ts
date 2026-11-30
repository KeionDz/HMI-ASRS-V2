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

// From ShutterDoorStatus (§5.9): OPEN and CLOSED are the resting states.
export function shutterSummary(status: Record<string, unknown>): {
  open: boolean;
  closed: boolean;
  moving: boolean;
} {
  const movement = upper(status.MovementStatus);
  return { open: movement === "OPEN", closed: movement === "CLOSED", moving: movement === "MOVING" };
}
