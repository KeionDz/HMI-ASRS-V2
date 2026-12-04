import { HttpError } from "../../shared/errors.js";
import { log } from "../../shared/logger.js";
import { recordHeartbeat } from "../robot/robot.repository.js";
import { m4Config, m4Missing } from "./m4.client.js";
import { heartbeatFromReport } from "./m4.rules.js";
import { configuredRobots, readRobotReports } from "./m4.service.js";

// Polls M4 for the robots' status (SEER: the HMI asks M4; nothing is pushed).
// Each online robot in the reply counts as that AGV's heartbeat, with its
// battery, charging, point and alarms. An offline or missing robot gets no
// heartbeat, so the AGV heartbeat monitor raises its usual alert after 60 s.
// Starts only when the M4 connection is configured.

const ACTOR = "m4-monitor";

export interface M4PollState {
  running: boolean;
  intervalMs: number | null;
  lastPollAt: string | null;
  lastOkAt: string | null;
  ok: boolean | null;
  error: string | null;
  robotsOnline: string[];
}

const state: M4PollState = {
  running: false,
  intervalMs: null,
  lastPollAt: null,
  lastOkAt: null,
  ok: null,
  error: null,
  robotsOnline: [],
};

export function m4PollState(): M4PollState {
  return { ...state, robotsOnline: [...state.robotsOnline] };
}

let timer: ReturnType<typeof setInterval> | undefined;
let polling = false;

async function tick(): Promise<void> {
  if (polling) return;
  polling = true;
  state.lastPollAt = new Date().toISOString();

  try {
    const robots = configuredRobots();
    const reports = await readRobotReports({ actor: ACTOR });
    const online: string[] = [];
    for (const robot of robots) {
      const heartbeat = heartbeatFromReport(robot.robotId, reports[robot.m4Name]);
      if (!heartbeat) continue;
      online.push(robot.robotId);
      try {
        await recordHeartbeat(heartbeat);
      } catch (error) {
        console.error(`[M4] Recording ${robot.robotId} status failed:`, error);
      }
    }
    if (state.ok === false) {
      await record("info", "M4 connection restored", { robotsOnline: online });
    }
    state.ok = true;
    state.error = null;
    state.lastOkAt = new Date().toISOString();
    state.robotsOnline = online;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    // Logged once when the connection is lost (or the reason changes), not on
    // every poll.
    if (state.ok !== false || state.error !== message) {
      await record(error instanceof HttpError && error.statusCode === 409 ? "warn" : "error", `M4 status poll failed: ${message}`, {});
    }
    state.ok = false;
    state.error = message;
    state.robotsOnline = [];
  } finally {
    polling = false;
  }
}

async function record(level: "info" | "warn" | "error", message: string, details: Record<string, unknown>) {
  try {
    await log({ level, category: "device", source: "m4-interface", actor: ACTOR, message, details });
  } catch (error) {
    console.error("[M4] Logging failed:", error);
  }
}

export function startM4Monitor(): void {
  if (timer !== undefined) return;
  const missing = m4Missing();
  if (missing.length > 0) {
    console.log(`[M4] Status poller off: set ${missing.join(", ")}`);
    return;
  }

  state.running = true;
  state.intervalMs = m4Config.pollMs();
  timer = setInterval(() => {
    void tick();
  }, state.intervalMs);
  timer.unref();
  void tick();
  console.log(`[M4] Status poller started (every ${state.intervalMs} ms, ${m4Config.baseUrl()})`);
}

export function stopM4Monitor(): void {
  if (timer !== undefined) {
    clearInterval(timer);
    timer = undefined;
    state.running = false;
  }
}
