import { HttpError } from "../../shared/errors.js";
import { log } from "../../shared/logger.js";
import { clip, recordOutgoing } from "../../shared/request-journal.js";
import { parseRobotNames } from "./m4.rules.js";

// HTTP client for the SEER M4 fleet server (docs/seer-m4/, "M4 API - Park
// Royal.pdf"). The HMI asks M4 for robot status; M4 never pushes it. Every
// call carries the xyy-app-id / xyy-app-key headers. M4 answers HTTP 400 with
// { code, message } when it refuses a request and 401 for a wrong app id/key.

export type M4Endpoint =
  | "ping"
  | "scenes/list"
  | "robots/all-all"
  | "clear-alarm"
  | "set-soft-emc"
  | "execute"
  | "falcon-orders";

// Calls that change something in M4. They are always logged; reads are not,
// because the status poller makes one every couple of seconds.
const COMMANDS: ReadonlySet<M4Endpoint> = new Set(["clear-alarm", "set-soft-emc", "execute"]);

const positive = (value: string | undefined, fallback: number) => {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : fallback;
};

export const m4Config = {
  // Same PC as the HMI. From inside the backend container that is
  // http://host.docker.internal:5800, not 127.0.0.1.
  baseUrl: () => process.env.M4_BASE_URL?.trim().replace(/\/+$/, "") || null,
  appId: () => process.env.M4_APP_ID?.trim() || null,
  appKey: () => process.env.M4_APP_KEY?.trim() || null,
  sceneId: () => process.env.M4_SCENE_ID?.trim() || null,
  sceneName: () => process.env.M4_SCENE_NAME?.trim() || null,
  timeoutMs: () => positive(process.env.M4_TIMEOUT_MS, 5_000),
  pollMs: () => Math.max(1_000, positive(process.env.M4_POLL_MS, 2_000)),
  robots: () => parseRobotNames(process.env.M4_ROBOTS),
  // SEER's custom task for the ballroom drop-off. The other labels (store
  // back, retrieve with robot) are not decided yet.
  dropOffTaskLabel: () => process.env.M4_DROP_OFF_TASK_LABEL?.trim() || "PPP Ballroom Event Drop Off",
};

// The settings still missing before the HMI can talk to M4.
export function m4Missing(): string[] {
  const missing: string[] = [];
  if (!m4Config.baseUrl()) missing.push("M4_BASE_URL");
  if (!m4Config.appId()) missing.push("M4_APP_ID");
  if (!m4Config.appKey()) missing.push("M4_APP_KEY");
  if (!m4Config.sceneId() && !m4Config.sceneName()) missing.push("M4_SCENE_ID or M4_SCENE_NAME");
  return missing;
}

export interface M4Request {
  method: "GET" | "POST";
  path: string;
  query?: Record<string, string>;
  body?: unknown;
}

export interface M4CallResult {
  endpoint: M4Endpoint;
  httpStatus: number;
  body: unknown;
  durationMs: number;
}

// Sends one call and returns M4's 2xx reply. Throws HttpError otherwise:
// 503 not configured, 504 timeout, 502 unreachable / wrong app id or key /
// invalid reply, 409 refused by M4 (HTTP 400, with M4's code and message).
export async function callM4(endpoint: M4Endpoint, request: M4Request, options: { actor: string }): Promise<M4CallResult> {
  const missing = m4Missing();
  const baseUrl = m4Config.baseUrl();
  if (missing.length > 0 || !baseUrl) {
    throw new HttpError(503, `M4 connection is not configured: set ${missing.join(", ")} on the HMI`);
  }

  const query = new URLSearchParams(request.query ?? {}).toString();
  const url = `${baseUrl}${request.path}${query ? `?${query}` : ""}`;
  const command = COMMANDS.has(endpoint);
  const journal = { target: "m4" as const, endpoint, method: request.method, url, actor: options.actor, request: request.body ?? null };
  const started = Date.now();

  let httpStatus: number;
  let text: string;
  try {
    const response = await fetch(url, {
      method: request.method,
      headers: {
        "xyy-app-id": m4Config.appId()!,
        "xyy-app-key": m4Config.appKey()!,
        ...(request.body === undefined ? {} : { "Content-Type": "application/json; charset=utf-8" }),
      },
      body: request.body === undefined ? undefined : JSON.stringify(request.body),
      signal: AbortSignal.timeout(m4Config.timeoutMs()),
    });
    httpStatus = response.status;
    text = await response.text();
  } catch (error) {
    const timedOut = error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
    const message = timedOut
      ? `M4 did not answer ${endpoint} within ${m4Config.timeoutMs() / 1000} s`
      : `M4 could not be reached for ${endpoint}`;
    recordOutgoing({ ...journal, ok: false, httpStatus: null, durationMs: Date.now() - started, response: null, error: `${message}: ${String(error)}` });
    if (command) await record("error", message, { endpoint, url, request: request.body, actor: options.actor, error: String(error) });
    throw new HttpError(timedOut ? 504 : 502, message);
  }

  const durationMs = Date.now() - started;
  let parsed: unknown = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = null;
  }
  const response = clip(parsed ?? text.slice(0, 2000));

  if (httpStatus >= 200 && httpStatus < 300) {
    recordOutgoing({ ...journal, ok: true, httpStatus, durationMs, response, error: null });
    if (command) await record("info", `M4 accepted ${endpoint}`, { endpoint, url, request: request.body, reply: parsed, actor: options.actor, durationMs });
    return { endpoint, httpStatus, body: parsed, durationMs };
  }

  const refusal = refusalFrom(parsed);
  const [status, message] =
    httpStatus === 401
      ? [502, `M4 rejected the HMI's app id/key for ${endpoint}: check M4_APP_ID and M4_APP_KEY`]
      : httpStatus === 400 && refusal
        ? [409, `M4 refused ${endpoint}: ${refusal}`]
        : [502, `M4 gave an invalid reply to ${endpoint} (HTTP ${httpStatus})`];
  recordOutgoing({ ...journal, ok: false, httpStatus, durationMs, response, error: message });
  if (command) await record(status === 409 ? "warn" : "error", message, { endpoint, url, request: request.body, httpStatus, body: text.slice(0, 2000), actor: options.actor, durationMs });
  throw new HttpError(status, message);
}

function refusalFrom(body: unknown): string | null {
  if (body === null || typeof body !== "object") return null;
  const { code, message } = body as { code?: unknown; message?: unknown };
  const parts = [code, message].filter((part) => typeof part === "string" || typeof part === "number").map(String);
  return parts.length > 0 ? parts.join(" ") : null;
}

async function record(level: "info" | "warn" | "error", message: string, details: Record<string, unknown>) {
  try {
    await log({
      level,
      category: "device",
      source: "m4-interface",
      actor: typeof details.actor === "string" ? details.actor : "system",
      message,
      details,
    });
  } catch (error) {
    console.error("[M4 interface] Logging failed:", error);
  }
}

// ── Scene ─────────────────────────────────────────────────────────────────
// Robot reads accept the scene name, but the robot commands need the scene
// id in the path. With only M4_SCENE_NAME set, the id is looked up once.

let sceneLookup: { name: string; id: Promise<string> } | null = null;

export function resolveSceneId(who: { actor: string }): Promise<string> {
  const configured = m4Config.sceneId();
  if (configured) return Promise.resolve(configured);
  const name = m4Config.sceneName() ?? "";
  if (sceneLookup?.name === name) return sceneLookup.id;

  const id = callM4("scenes/list", { method: "GET", path: "/api/fleet/scenes/list" }, who).then((result) => {
    const scenes = Array.isArray(result.body) ? (result.body as Array<{ id?: unknown; name?: unknown }>) : [];
    const scene = scenes.find((entry) => entry.name === name);
    if (typeof scene?.id !== "string") {
      throw new HttpError(502, `M4 has no scene named "${name}": check M4_SCENE_NAME, or set M4_SCENE_ID`);
    }
    return scene.id;
  });
  sceneLookup = { name, id };
  id.catch(() => {
    if (sceneLookup?.id === id) sceneLookup = null;
  });
  return id;
}

function sceneQuery(): Record<string, string> {
  const id = m4Config.sceneId();
  return id ? { sceneId: id } : { sceneName: m4Config.sceneName() ?? "" };
}

// ── One function per M4 call the HMI uses ─────────────────────────────────

type Who = { actor: string };

export const m4Api = {
  ping: (who: Who) => callM4("ping", { method: "GET", path: "/api/ping" }, who),
  // Map of M4 robot name → UiRobotReport, for the whole scene.
  robots: (who: Who) => callM4("robots/all-all", { method: "GET", path: "/api/fleet/robots/all-all", query: sceneQuery() }, who),
  clearAlarm: async (m4Names: string[], who: Who) =>
    callM4("clear-alarm", {
      method: "POST",
      path: `/api/fleet/robots/${encodeURIComponent(await resolveSceneId(who))}/clear-alarm`,
      body: { robotNames: m4Names },
    }, who),
  setSoftEmc: async (m4Names: string[], enable: boolean, who: Who) =>
    callM4("set-soft-emc", {
      method: "POST",
      path: `/api/fleet/robots/${encodeURIComponent(await resolveSceneId(who))}/set-soft-emc`,
      body: { robotNames: m4Names, enable },
    }, who),
  // SEER's two custom Park Royal calls. The method is not confirmed yet; the
  // examples carry a JSON body, so POST.
  execute: (input: { taskLabel: string; destination: string }, who: Who) =>
    callM4("execute", {
      method: "POST",
      path: "/api/execute",
      body: { task_label: input.taskLabel, destination: input.destination },
    }, who),
  falconOrders: (taskId: string, who: Who) =>
    callM4("falcon-orders", { method: "POST", path: "/api/falcon-orders", body: { id: taskId } }, who),
};
