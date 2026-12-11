import type { RequestHandler } from "express";

// In-memory record of recent HTTP traffic for the developer panel: requests
// the HMI received (operator screen, SEER M4 / robots, Postman) and calls the
// HMI made to the equipment (Mao Yuan ASRS) and to the SEER M4 fleet server. Lost on restart by design; the
// audit trail stays in the `logs` table. Frequent routine traffic has its own
// buffers so it cannot push the rare entries out: robot calls are kept apart
// from the operator screen's status polling, and ASRS commands apart from ASRS
// status reads and from the M4 status poller. Secrets are
// never stored (not the M4 app key either): of the
// request headers only the user agent and whether an API key was sent are kept.

const MAX_ENTRIES = 500;
const MAX_BODY_CHARS = 4_000;

export type CallerKind = "robot" | "operator" | "dev" | "other";

export interface IncomingEntry {
  id: number;
  at: string;
  kind: CallerKind;
  method: string;
  path: string;
  status: number;
  durationMs: number;
  ip: string | null;
  userAgent: string | null;
  apiKeySent: boolean;
  requestBody: unknown;
  responseBody: unknown;
}

export type OutgoingTarget = "asrs" | "m4";

export interface OutgoingEntry {
  id: number;
  at: string;
  target: OutgoingTarget;
  endpoint: string;
  method: string;
  url: string;
  actor: string;
  ok: boolean;
  httpStatus: number | null;
  durationMs: number;
  request: unknown;
  response: unknown;
  error: string | null;
}

let nextId = 1;
const incoming: Record<"robot" | "rest", IncomingEntry[]> = { robot: [], rest: [] };
const outgoing: Record<"asrsCommands" | "asrsStatus" | "m4", OutgoingEntry[]> = { asrsCommands: [], asrsStatus: [], m4: [] };

const byId = (a: { id: number }, b: { id: number }) => a.id - b.id;
const allIncoming = () => [...incoming.robot, ...incoming.rest].sort(byId);
const asrsOutgoing = () => [...outgoing.asrsCommands, ...outgoing.asrsStatus].sort(byId);

function push<T>(list: T[], entry: T): void {
  list.push(entry);
  if (list.length > MAX_ENTRIES) list.splice(0, list.length - MAX_ENTRIES);
}

// Keeps JSON readable in the panel but bounded in memory.
export function clip(value: unknown): unknown {
  if (value === undefined) return null;
  let text: string;
  try {
    text = JSON.stringify(value);
  } catch {
    return "[unserialisable]";
  }
  if (text === undefined) return null;
  return text.length > MAX_BODY_CHARS ? `${text.slice(0, MAX_BODY_CHARS)}… [${text.length} chars]` : value;
}

export function callerKind(path: string): CallerKind {
  if (path.startsWith("/api/robot/")) return "robot";
  if (path.startsWith("/api/dev")) return "dev";
  if (path.startsWith("/api/") || path === "/health") return "operator";
  return "other";
}

// Mount after express.json() so parsed bodies are available. The panel's own
// polling (/api/dev/*) is not recorded, or it would drown everything else.
export const recordRequests: RequestHandler = (request, response, next) => {
  const startedAt = process.hrtime.bigint();
  const path = request.originalUrl.split("?")[0] ?? request.originalUrl;
  const kind = callerKind(path);
  if (kind === "dev") {
    next();
    return;
  }

  let responseBody: unknown = null;
  const originalJson = response.json.bind(response);
  response.json = (body: unknown) => {
    responseBody = body;
    return originalJson(body);
  };

  response.on("finish", () => {
    push(kind === "robot" ? incoming.robot : incoming.rest, {
      id: nextId++,
      at: new Date().toISOString(),
      kind,
      method: request.method,
      path: request.originalUrl.slice(0, 300),
      status: response.statusCode,
      durationMs: Number((process.hrtime.bigint() - startedAt) / 1_000_000n),
      ip: request.ip ?? null,
      userAgent: request.get("user-agent")?.slice(0, 200) ?? null,
      apiKeySent: Boolean(request.get("x-api-key") || request.get("authorization")),
      requestBody: request.method === "GET" ? null : clip(request.body),
      responseBody: clip(responseBody),
    });
  });
  next();
};

// `routine` marks a status read (polled every few seconds) as opposed to a
// command, so that ASRS commands are kept in their own buffer.
export function recordOutgoing(entry: Omit<OutgoingEntry, "id" | "at">, routine = false): void {
  const list = entry.target === "m4" ? outgoing.m4 : routine ? outgoing.asrsStatus : outgoing.asrsCommands;
  push(list, { id: nextId++, at: new Date().toISOString(), ...entry });
}

export function listIncoming(filter: { kind?: CallerKind; errorsOnly?: boolean; limit: number }): IncomingEntry[] {
  return allIncoming()
    .filter((entry) => (filter.kind ? entry.kind === filter.kind : true))
    .filter((entry) => (filter.errorsOnly ? entry.status >= 400 : true))
    .slice(-filter.limit)
    .reverse();
}

export function listOutgoing(limit: number, target?: OutgoingTarget): OutgoingEntry[] {
  const entries =
    target === "asrs" ? asrsOutgoing() : target === "m4" ? outgoing.m4 : [...asrsOutgoing(), ...outgoing.m4].sort(byId);
  return entries.slice(-limit).reverse();
}

export function journalSummary() {
  const since = Date.now() - 5 * 60_000;
  const recent = allIncoming().filter((entry) => Date.parse(entry.at) >= since);
  const lastRobot = incoming.robot.at(-1) ?? null;
  const lastAsrs = asrsOutgoing().at(-1) ?? null;
  const lastM4 = outgoing.m4.at(-1) ?? null;
  return {
    last5Minutes: {
      requests: recent.length,
      robotRequests: recent.filter((entry) => entry.kind === "robot").length,
      errors: recent.filter((entry) => entry.status >= 400).length,
    },
    lastRobotRequest: lastRobot && { at: lastRobot.at, method: lastRobot.method, path: lastRobot.path, status: lastRobot.status, ip: lastRobot.ip },
    lastAsrsCall: lastAsrs && { at: lastAsrs.at, endpoint: lastAsrs.endpoint, ok: lastAsrs.ok, durationMs: lastAsrs.durationMs, error: lastAsrs.error },
    lastM4Call: lastM4 && { at: lastM4.at, endpoint: lastM4.endpoint, ok: lastM4.ok, durationMs: lastM4.durationMs, error: lastM4.error },
  };
}

export function clearJournal(): void {
  incoming.robot.length = 0;
  incoming.rest.length = 0;
  outgoing.asrsCommands.length = 0;
  outgoing.asrsStatus.length = 0;
  outgoing.m4.length = 0;
}
