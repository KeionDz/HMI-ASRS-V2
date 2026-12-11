import { HttpError } from "../../shared/errors.js";
import { asrsApi, type AsrsCallResult } from "./asrs-interface.client.js";
import { liftSafeToMove, shutterSummary } from "./asrs-interface.rules.js";
import type { RetrievePalletInput, StorePalletInput } from "./asrs-interface.schema.js";

type Who = { actor: string; messageId?: string };

// ── One command at a time per device ──────────────────────────────────────
// A robot and the operator must not send the lift (or the shutter) two
// commands at once. A second command while one is in flight is refused
// rather than queued: by the time it ran, the situation it was sent for may
// have changed.
const busy = new Set<string>();

async function exclusive<T>(device: string, run: () => Promise<T>): Promise<T> {
  if (busy.has(device)) {
    throw new HttpError(409, `A ${device} command is already being sent; try again in a moment`);
  }
  busy.add(device);
  try {
    return await run();
  } finally {
    busy.delete(device);
  }
}

// ── Short status cache ────────────────────────────────────────────────────
// Robots and the operator screen poll status every second or two. Calls that
// arrive within the same half second share one ASRS request.
const CACHE_MS = 500;
const cache = new Map<string, { at: number; value: Promise<AsrsCallResult> }>();

function cached(key: string, load: () => Promise<AsrsCallResult>): Promise<AsrsCallResult> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.value;
  const value = load();
  cache.set(key, { at: Date.now(), value });
  value.catch(() => cache.delete(key));
  return value;
}

function invalidate(key: string) {
  cache.delete(key);
}

// A status call the ASRS refuses (non-zero ResultCode) has no usable status.
function statusOrThrow(result: AsrsCallResult, what: string) {
  if (!result.accepted) {
    throw new HttpError(
      502,
      `ASRS refused the ${what} status request: ${result.reply.ResultCode} ${result.reply.ResultMessage}`.trim(),
    );
  }
  const { InterId: _interId, ResultCode: _code, ResultMessage: _message, ...status } = result.reply;
  return status;
}

// ── Scissor lift ──────────────────────────────────────────────────────────

export async function liftStatus(who: Who) {
  const status = statusOrThrow(await cached("lift", () => asrsApi.liftStatus(who)), "scissor lift");
  return { ...status, safeToMove: liftSafeToMove(status) };
}

export function moveLift(direction: "up" | "down", who: Who) {
  return exclusive("scissor lift", async () => {
    const result = direction === "up" ? await asrsApi.liftUp(who) : await asrsApi.liftDown(who);
    invalidate("lift");
    return result;
  });
}

// ── Shutter door ──────────────────────────────────────────────────────────

export async function shutterStatus(who: Who) {
  const status = statusOrThrow(await cached("shutter", () => asrsApi.shutterStatus(who)), "shutter door");
  return { ...status, ...shutterSummary(status) };
}

export function moveShutter(action: "open" | "close", who: Who) {
  return exclusive("shutter door", async () => {
    const result = action === "open" ? await asrsApi.openShutter(who) : await asrsApi.closeShutter(who);
    invalidate("shutter");
    return result;
  });
}

// ── Store and retrieve a pallet ───────────────────────────────────────────
// One pallet command at a time, retrieve or store, so a double press cannot
// send the same task twice.

export function retrievePallet(input: RetrievePalletInput, who: Who) {
  return exclusive("pallet", () => asrsApi.retrievePallet(input, who));
}

export function storePallet(input: StorePalletInput, who: Who) {
  return exclusive("pallet", () => asrsApi.returnPallet(input, who));
}

// ── Main lift, weight, profile ────────────────────────────────────────────

export async function mainLiftStatus(who: Who) {
  return statusOrThrow(await cached("main-lift", () => asrsApi.mainLiftStatus(who)), "main lift");
}

export async function weight(sensorId: string | undefined, who: Who) {
  return statusOrThrow(await cached(`weight:${sensorId ?? ""}`, () => asrsApi.weight(sensorId, who)), "weight");
}

export async function profile(who: Who) {
  return statusOrThrow(await asrsApi.profile(who), "ASRS profile");
}

// ── Clear error, then resume (29 Oct: two APIs behind one button) ─────────
// ClearError first. If the ASRS does not accept it, the error stays on screen
// and ResumeTask is NOT sent. Only an accepted clear is followed by
// ResumeTask for the interrupted task.
export function clearErrorAndResume(
  input: { errorCode: string; taskId: string; operatorId: string },
  who: Who,
) {
  return exclusive("ASRS error-clear", async () => {
    const clear = await asrsApi.clearError({ errorCode: input.errorCode, operatorId: input.operatorId }, who);
    if (!clear.accepted) {
      return { cleared: false, resumed: false, clearError: clear.reply, resumeTask: null };
    }
    const resume = await asrsApi.resumeTask({ taskId: input.taskId, operatorId: input.operatorId }, who);
    return { cleared: true, resumed: resume.accepted, clearError: clear.reply, resumeTask: resume.reply };
  });
}
