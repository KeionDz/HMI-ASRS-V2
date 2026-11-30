import { createHash } from "node:crypto";
import type { PoolClient } from "pg";
import { pool } from "../../db/pool.js";
import { ingestDeviceAlarm } from "../../shared/device-alarms.js";
import { HttpError } from "../../shared/errors.js";
import { log } from "../../shared/logger.js";
import { mapAgvRow, type AgvRow } from "../agv/agv.repository.js";
import type { AgvState } from "../agv/agv.types.js";
import { chargingTransition, planEventEffect } from "./robot.rules.js";
import type { RobotEventInput, RobotHeartbeatInput, RobotReply } from "./robot.types.js";

const SOURCE = "robot-api";

// ── Idempotent command messages ─────────────────────────────────────────────

// Runs `effect` once per messageId, inside one transaction with the record of
// the message, so a crash can never apply a command without remembering it.
// A resend with the same body gets the stored reply; a resend with a
// different body is refused.
export async function runOnce<T>(
  message: { messageId: string; robotId: string; route: string; body: unknown },
  effect: (client: PoolClient) => Promise<RobotReply<T>>,
): Promise<{ reply: RobotReply<T>; replayed: boolean }> {
  const hash = createHash("sha256")
    .update(JSON.stringify({ route: message.route, body: message.body }))
    .digest("hex");
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const inserted = await client.query(
      `INSERT INTO robot_messages (message_id, robot_id, route, request_hash)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (message_id) DO NOTHING
       RETURNING message_id`,
      [message.messageId, message.robotId, message.route, hash],
    );

    if (inserted.rowCount === 0) {
      // Waits for a concurrent first delivery to commit before reading it.
      const existing = await client.query<{
        request_hash: string;
        status_code: number | null;
        response: RobotReply<T>["body"] | null;
      }>(
        `SELECT request_hash, status_code, response
         FROM robot_messages WHERE message_id = $1 FOR UPDATE`,
        [message.messageId],
      );
      const row = existing.rows[0];
      await client.query("COMMIT");

      if (!row || row.status_code === null || row.response === null) {
        throw new HttpError(409, "messageId is being processed; retry shortly");
      }
      if (row.request_hash !== hash) {
        throw new HttpError(409, "messageId was already used for a different request");
      }
      return { reply: { status: row.status_code, body: row.response }, replayed: true };
    }

    const reply = await effect(client);
    await client.query(
      `UPDATE robot_messages SET status_code = $2, response = $3 WHERE message_id = $1`,
      [message.messageId, reply.status, JSON.stringify(reply.body)],
    );
    await client.query("COMMIT");
    return { reply, replayed: false };
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

// A plain read, not a lock: used around ASRS calls that can take up to the
// 8 s timeout, during which the robot's own heartbeat must still get through.
export async function assertRobotExists(client: PoolClient, robotId: string): Promise<void> {
  const result = await client.query(`SELECT 1 FROM agv_state WHERE id = $1`, [robotId]);
  if (result.rowCount === 0) throw new HttpError(404, `Unknown robotId ${robotId}`);
}

async function lockRobot(client: PoolClient, robotId: string): Promise<AgvRow> {
  const result = await client.query<AgvRow>(
    `SELECT * FROM agv_state WHERE id = $1 FOR UPDATE`,
    [robotId],
  );
  const row = result.rows[0];
  if (!row) throw new HttpError(404, `Unknown robotId ${robotId}`);
  return row;
}

// ── Heartbeat ───────────────────────────────────────────────────────────────

export async function recordHeartbeat(input: RobotHeartbeatInput): Promise<AgvState> {
  const client = await pool.connect();
  let state: AgvState;

  try {
    await client.query("BEGIN");
    const before = await lockRobot(client, input.robotId);
    const nextStatus =
      input.charging === undefined ? null : chargingTransition(before.status, input.charging);

    const updated = await client.query<AgvRow>(
      `UPDATE agv_state
       SET last_heartbeat = CURRENT_TIMESTAMP,
           heartbeat_alert_active = false,
           battery_level = COALESCE($2, battery_level),
           location = COALESCE($3, location),
           status = COALESCE($4, status),
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $1
       RETURNING *`,
      [input.robotId, input.battery ?? null, input.location ?? null, nextStatus],
    );

    if (before.heartbeat_alert_active) {
      await log(
        {
          level: "info",
          category: "device",
          source: SOURCE,
          actor: input.robotId,
          message: `AGV ${input.robotId} heartbeat restored`,
          details: { robotId: input.robotId },
        },
        client,
      );
    }
    if (nextStatus !== null) {
      await log(
        {
          level: "info",
          category: "device",
          source: SOURCE,
          actor: input.robotId,
          message: `AGV ${input.robotId} ${nextStatus === "charging" ? "started" : "stopped"} charging`,
          details: { robotId: input.robotId, battery: input.battery ?? before.battery_level },
        },
        client,
      );
    }

    await client.query("COMMIT");
    state = mapAgvRow(updated.rows[0]!);
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }

  if (input.alarms !== undefined) {
    await syncRobotAlarms(input.robotId, input.alarms);
  }
  return state;
}

// The heartbeat carries the robot's full list of active alarms: listed codes
// are raised, previously active codes that are no longer listed are cleared.
async function syncRobotAlarms(
  robotId: string,
  alarms: NonNullable<RobotHeartbeatInput["alarms"]>,
): Promise<void> {
  for (const alarm of alarms) {
    await ingestDeviceAlarm({ deviceId: robotId, ...alarm, active: true }, robotId);
  }
  const active = await pool.query<{ code: string; severity: "warn" | "error"; message: string }>(
    `SELECT code, severity, message FROM device_alarms
     WHERE device_id = $1 AND active = true`,
    [robotId],
  );
  const listed = new Set(alarms.map((alarm) => alarm.code));
  for (const row of active.rows) {
    if (!listed.has(row.code)) {
      await ingestDeviceAlarm({ deviceId: robotId, ...row, active: false }, robotId);
    }
  }
}

// ── Mission events ──────────────────────────────────────────────────────────

export async function recordEvent(
  client: PoolClient,
  input: RobotEventInput,
): Promise<{ robot: AgvState; eventId: number; note: string | null }> {
  const before = await lockRobot(client, input.robotId);
  const effect = planEventEffect(
    { status: before.status, currentPalletId: before.current_pallet_id },
    input.event,
  );

  let row = before;
  if (input.location !== null || effect.action !== "none") {
    const updated = await client.query<AgvRow>(
      `UPDATE agv_state
       SET location = COALESCE($2, location),
           status = CASE $3::text
                      WHEN 'complete' THEN 'idle'
                      WHEN 'error' THEN 'error'
                      ELSE status END,
           current_pallet_id = CASE WHEN $3::text = 'complete' THEN NULL ELSE current_pallet_id END,
           destination = CASE WHEN $3::text = 'complete' THEN NULL ELSE destination END,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $1
       RETURNING *`,
      [input.robotId, input.location, effect.action],
    );
    row = updated.rows[0]!;
  }

  const inserted = await client.query<{ id: number }>(
    `INSERT INTO robot_events (message_id, robot_id, event, location, pallet_id, fleet_task_id, details)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING id`,
    [
      input.messageId,
      input.robotId,
      input.event,
      input.location,
      input.palletId,
      input.fleetTaskId,
      JSON.stringify(input.details),
    ],
  );

  const palletMismatch =
    input.palletId !== null &&
    before.current_pallet_id !== null &&
    input.palletId !== before.current_pallet_id;

  await log(
    {
      level: effect.action === "error" ? "error" : palletMismatch ? "warn" : "info",
      category: "process",
      source: SOURCE,
      actor: input.robotId,
      palletId: input.palletId ?? before.current_pallet_id ?? undefined,
      message: describeEvent(input, effect.action),
      details: {
        event: input.event,
        location: input.location,
        fleetTaskId: input.fleetTaskId,
        assignedPalletId: before.current_pallet_id,
        ...(palletMismatch ? { warning: "reported pallet differs from the assigned pallet" } : {}),
        ...input.details,
      },
    },
    client,
  );

  return {
    robot: mapAgvRow(row),
    eventId: inserted.rows[0]!.id,
    note:
      effect.action === "none" && effect.note
        ? effect.note
        : palletMismatch
          ? `Recorded; reported pallet ${input.palletId} differs from assigned pallet ${before.current_pallet_id}`
          : null,
  };
}

function describeEvent(input: RobotEventInput, action: string): string {
  const where = input.location ? ` at ${input.location}` : "";
  switch (input.event) {
    case "arrived":
      return `AGV ${input.robotId} arrived${where}`;
    case "pallet_picked_up":
      return `AGV ${input.robotId} picked up pallet${input.palletId ? ` ${input.palletId}` : ""}${where}`;
    case "pallet_on_lift":
      return `AGV ${input.robotId} moved the pallet back onto the scissor lift`;
    case "pallet_delivered":
      return `AGV ${input.robotId} delivered pallet${input.palletId ? ` ${input.palletId}` : ""}${where}`;
    case "mission_completed":
      return action === "complete"
        ? `AGV ${input.robotId} reported mission completed; delivery closed`
        : `AGV ${input.robotId} reported mission completed`;
    case "mission_failed":
      return `AGV ${input.robotId} reported mission failed`;
  }
}

// ── Read-only view for the operator screen ──────────────────────────────────

export async function listRobotEvents(robotId: string | null, limit: number) {
  const result = await pool.query<{
    id: number;
    robot_id: string;
    event: string;
    location: string | null;
    pallet_id: string | null;
    fleet_task_id: string | null;
    details: Record<string, unknown>;
    received_at: Date;
  }>(
    `SELECT * FROM robot_events
     WHERE ($1::text IS NULL OR robot_id = $1)
     ORDER BY received_at DESC, id DESC
     LIMIT $2`,
    [robotId, limit],
  );
  return result.rows.map((row) => ({
    id: row.id,
    robotId: row.robot_id,
    event: row.event,
    location: row.location,
    palletId: row.pallet_id,
    fleetTaskId: row.fleet_task_id,
    details: row.details,
    receivedAt: row.received_at.toISOString(),
  }));
}
