import { HttpError } from "../../shared/errors.js";

// Request bodies of the operator routes at /api/devices.

const MAX_TEXT = 100;

export function actorFrom(body: unknown): string {
  const value = (body as { actor?: unknown } | undefined)?.actor;
  if (value === undefined) return "operator";
  if (typeof value !== "string" || !value.trim() || value.trim().length > MAX_TEXT) {
    throw new HttpError(400, "actor must be a string of 1 to 100 characters");
  }
  return value.trim();
}

// The ASRS fields are strings (§3); a number such as EndLevel 3 is accepted
// and sent as "3".
export function requiredText(value: unknown, field: string): string {
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (typeof value !== "string" || !value.trim() || value.trim().length > MAX_TEXT) {
    throw new HttpError(400, `${field} is required (1 to ${MAX_TEXT} characters)`);
  }
  return value.trim();
}

function bodyObject(body: unknown): Record<string, unknown> {
  if (body === null || typeof body !== "object" || Array.isArray(body)) {
    throw new HttpError(400, "Request body must be a JSON object");
  }
  return body as Record<string, unknown>;
}

export interface RetrievePalletInput {
  taskId: string;
  palletCode: string;
  beginCell: string;
  endStation: string;
}

export interface StorePalletInput {
  taskId: string;
  palletCode: string;
  beginStation: string;
  endLevel: string;
}

// Retrieve pallet (§3.1, Pallet): from storage cell BeginCell to EndStation.
export function parseRetrievePallet(body: unknown): RetrievePalletInput {
  const input = bodyObject(body);
  return {
    taskId: requiredText(input.taskId, "taskId"),
    palletCode: requiredText(input.palletCode, "palletCode"),
    beginCell: requiredText(input.beginCell, "beginCell"),
    endStation: requiredText(input.endStation, "endStation"),
  };
}

// Load (return) pallet (§3.2, PalletReturn): from BeginStation into storage
// level EndLevel.
export function parseStorePallet(body: unknown): StorePalletInput {
  const input = bodyObject(body);
  return {
    taskId: requiredText(input.taskId, "taskId"),
    palletCode: requiredText(input.palletCode, "palletCode"),
    beginStation: requiredText(input.beginStation, "beginStation"),
    endLevel: requiredText(input.endLevel, "endLevel"),
  };
}
