import { HttpError } from "../../shared/errors.js";
import { m4Api, m4Config } from "./m4.client.js";
import {
  parseExecuteReply,
  parseFalconOrdersReply,
  robotSummary,
  type M4RobotReport,
  type RobotName,
} from "./m4.rules.js";

type Who = { actor: string };

// A bad M4_ROBOTS is a configuration error, not a server fault.
export function configuredRobots(): RobotName[] {
  try {
    return m4Config.robots();
  } catch (error) {
    throw new HttpError(503, error instanceof Error ? error.message : String(error));
  }
}

function robotName(robotId: string): RobotName {
  const robot = configuredRobots().find((name) => name.robotId === robotId);
  if (!robot) throw new HttpError(404, `Unknown robotId ${robotId}`);
  return robot;
}

// ── Robot reports ─────────────────────────────────────────────────────────
// The poller and the operator screen read the same thing every couple of
// seconds. Calls within the same half second share one M4 request.
const CACHE_MS = 500;
let cache: { at: number; value: Promise<Record<string, M4RobotReport>> } | null = null;

export function readRobotReports(who: Who): Promise<Record<string, M4RobotReport>> {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.value;
  const value = m4Api.robots(who).then((result) => {
    if (result.body === null || typeof result.body !== "object" || Array.isArray(result.body)) {
      throw new HttpError(502, "M4 gave an invalid reply to robots/all-all (expected a map of robot name to report)");
    }
    return result.body as Record<string, M4RobotReport>;
  });
  const entry = { at: Date.now(), value };
  cache = entry;
  value.catch(() => {
    if (cache === entry) cache = null;
  });
  return value;
}

export async function robotsStatus(who: Who) {
  const robots = configuredRobots();
  const reports = await readRobotReports(who);
  return {
    scene: m4Config.sceneId() ?? m4Config.sceneName(),
    robots: robots.map((robot) => robotSummary(robot, reports[robot.m4Name])),
  };
}

// ── Robot commands ────────────────────────────────────────────────────────

export async function clearAlarm(robotId: string, who: Who) {
  const robot = robotName(robotId);
  await m4Api.clearAlarm([robot.m4Name], who);
  cache = null;
  return { robotId, m4Name: robot.m4Name, cleared: true };
}

export async function setSoftEmergencyStop(robotId: string, enable: boolean, who: Who) {
  const robot = robotName(robotId);
  await m4Api.setSoftEmc([robot.m4Name], enable, who);
  cache = null;
  return { robotId, m4Name: robot.m4Name, softEmergencyStop: enable };
}

// ── Falcon tasks (SEER's custom /api/execute and /api/falcon-orders) ──────

export async function startTask(input: { taskLabel: string; destination: string }, who: Who) {
  const result = await m4Api.execute(input, who);
  const reply = parseExecuteReply(result.body);
  if (!reply) throw new HttpError(502, "M4 gave an invalid reply to execute (expected { code, msg, taskId })");
  return { ...reply, taskLabel: input.taskLabel, destination: input.destination };
}

export async function taskStatus(taskId: string, who: Who) {
  const result = await m4Api.falconOrders(taskId, who);
  const reply = parseFalconOrdersReply(result.body, taskId);
  if (!reply) {
    const body = result.body as { code?: unknown; msg?: unknown; Msg?: unknown } | null;
    const code = body && typeof body === "object" ? body.code : undefined;
    if (code !== undefined && code !== 200) {
      throw new HttpError(409, `M4 refused falcon-orders: ${String(code)} ${String(body?.msg ?? body?.Msg ?? "")}`.trim());
    }
    throw new HttpError(502, "M4 gave an invalid reply to falcon-orders (expected { code, msg, data })");
  }
  if (!reply.found) throw new HttpError(404, `M4 has no task ${taskId}`);
  return reply.found;
}
