import { createHash, timingSafeEqual } from "node:crypto";
import type { AgvStatus } from "../agv/agv.types.js";
import type { RobotEventType } from "./robot.types.js";

export const MIN_API_KEY_LENGTH = 16;

// ROBOT_API_KEYS is a comma-separated list. Keys shorter than the minimum are
// ignored, so a typo cannot leave the API protected by a trivial key.
export function parseApiKeys(raw: string | undefined): string[] {
  return (raw ?? "")
    .split(",")
    .map((key) => key.trim())
    .filter((key) => key.length >= MIN_API_KEY_LENGTH);
}

// Compares digests so neither the length nor the content of a key leaks
// through response timing.
export function apiKeyMatches(provided: string | undefined, keys: readonly string[]): boolean {
  if (!provided) return false;
  const digest = createHash("sha256").update(provided).digest();
  let matched = false;
  for (const key of keys) {
    const candidate = createHash("sha256").update(key).digest();
    if (timingSafeEqual(digest, candidate)) matched = true;
  }
  return matched;
}

// Only idle <-> charging is driven by the robot's report. A robot that is
// delivering or in error keeps that status until the workflow or an operator
// changes it.
export function chargingTransition(status: AgvStatus, charging: boolean): AgvStatus | null {
  if (charging && status === "idle") return "charging";
  if (!charging && status === "charging") return "idle";
  return null;
}

export type EventEffect =
  | { action: "complete" }
  | { action: "error" }
  | { action: "none"; note?: string };

export function planEventEffect(
  agv: { status: AgvStatus; currentPalletId: string | null },
  event: RobotEventType,
): EventEffect {
  if (event === "mission_completed") {
    // Also from "error": a robot that failed mid-delivery still holds its
    // pallet, and the operator's Recover refuses while a pallet is assigned.
    // The robot reporting completion is what releases it.
    if (
      (agv.status === "in_progress" || agv.status === "error") &&
      agv.currentPalletId !== null
    ) {
      return { action: "complete" };
    }
    return { action: "none", note: "Recorded; the HMI had no active delivery for this robot" };
  }
  if (event === "mission_failed") {
    if (agv.status === "error") {
      return { action: "none", note: "Recorded; the robot was already in error" };
    }
    return { action: "error" };
  }
  return { action: "none" };
}
