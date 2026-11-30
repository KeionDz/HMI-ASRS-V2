import { HttpError } from "../../shared/errors.js";
import {
  ROBOT_EVENTS,
  type RobotAlarm,
  type RobotCommandInput,
  type RobotEventInput,
  type RobotEventType,
  type RobotHeartbeatInput,
} from "./robot.types.js";

function asObject(value: unknown, what: string): Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new HttpError(400, `${what} must be a JSON object`);
  }
  return value as Record<string, unknown>;
}

function text(value: unknown, field: string, max: number): string {
  if (typeof value !== "string" || !value.trim() || value.trim().length > max) {
    throw new HttpError(400, `${field} must be a string of 1 to ${max} characters`);
  }
  return value.trim();
}

function optionalText(value: unknown, field: string, max: number): string | null {
  return value === undefined || value === null ? null : text(value, field, max);
}

// Robot ids are matched against agv_state (agv-1, agv-2) by the repository.
export function parseRobotId(value: unknown): string {
  return text(value, "robotId", 50);
}

export function parseMessageId(value: unknown): string {
  const id = text(value, "messageId", 100);
  if (!/^[A-Za-z0-9._:-]+$/.test(id)) {
    throw new HttpError(400, "messageId may contain only letters, digits, '.', '_', ':' and '-'");
  }
  return id;
}

function parseAlarms(value: unknown): RobotAlarm[] {
  if (!Array.isArray(value)) {
    throw new HttpError(400, "alarms must be an array");
  }
  if (value.length > 50) {
    throw new HttpError(400, "alarms cannot contain more than 50 entries");
  }
  return value.map((entry, index) => {
    const alarm = asObject(entry, `alarms[${index}]`);
    const severity = alarm.severity ?? "error";
    if (severity !== "warn" && severity !== "error") {
      throw new HttpError(400, `alarms[${index}].severity must be warn or error`);
    }
    return {
      code: text(typeof alarm.code === "number" ? String(alarm.code) : alarm.code, `alarms[${index}].code`, 100),
      message: text(alarm.message, `alarms[${index}].message`, 500),
      severity,
    };
  });
}

export function parseHeartbeat(value: unknown): RobotHeartbeatInput {
  const body = asObject(value, "Heartbeat");
  const input: RobotHeartbeatInput = { robotId: parseRobotId(body.robotId) };

  if (body.battery !== undefined) {
    if (
      typeof body.battery !== "number" ||
      !Number.isFinite(body.battery) ||
      body.battery < 0 ||
      body.battery > 100
    ) {
      throw new HttpError(400, "battery must be a number from 0 to 100");
    }
    input.battery = Math.round(body.battery);
  }
  if (body.charging !== undefined) {
    if (typeof body.charging !== "boolean") {
      throw new HttpError(400, "charging must be a boolean");
    }
    input.charging = body.charging;
  }
  if (body.location !== undefined) {
    input.location = text(body.location, "location", 100);
  }
  if (body.alarms !== undefined) {
    input.alarms = parseAlarms(body.alarms);
  }
  return input;
}

export function parseEvent(value: unknown): RobotEventInput {
  const body = asObject(value, "Event");

  if (!ROBOT_EVENTS.includes(body.event as RobotEventType)) {
    throw new HttpError(400, `event must be one of: ${ROBOT_EVENTS.join(", ")}`);
  }
  const event = body.event as RobotEventType;

  const details = body.details === undefined ? {} : asObject(body.details, "details");
  if (JSON.stringify(details).length > 4_000) {
    throw new HttpError(400, "details cannot exceed 4000 characters");
  }

  const input: RobotEventInput = {
    messageId: parseMessageId(body.messageId),
    robotId: parseRobotId(body.robotId),
    event,
    location: optionalText(body.location, "location", 100),
    palletId: optionalText(body.palletId, "palletId", 50),
    fleetTaskId: optionalText(body.fleetTaskId, "fleetTaskId", 100),
    details,
  };

  if ((event === "arrived" || event === "pallet_delivered") && input.location === null) {
    throw new HttpError(400, `location is required for ${event}`);
  }
  return input;
}

// Scissor lift up/down and shutter door open/close all take the same body.
export function parseCommand(value: unknown): RobotCommandInput {
  const body = asObject(value, "Command");
  return {
    messageId: parseMessageId(body.messageId),
    robotId: parseRobotId(body.robotId),
  };
}
