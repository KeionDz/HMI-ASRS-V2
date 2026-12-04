import type { RequestHandler } from "express";

// In-memory record of recent HTTP traffic for the developer panel: requests
// the HMI received (operator screen, SEER M4 / robots, Postman) and calls the
// HMI made to the equipment (Mao Yuan ASRS) and to the SEER M4 fleet server. Lost on restart by design; the
// audit trail stays in the `logs` table. Each call target has its own buffer,
// so the M4 status poller cannot push the ASRS commands out. Secrets are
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
const incoming: IncomingEntry[] = [];
const outgoing: Record<OutgoingTarget, OutgoingEntry[]> = { asrs: [], m4: [] };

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
    push(incoming, {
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

export function recordOutgoing(entry: Omit<OutgoingEntry, "id" | "at">): void {
  push(outgoing[entry.target], { id: nextId++, at: new Date().toISOString(), ...entry });
}

export function listIncoming(filter: { kind?: CallerKind; errorsOnly?: boolean; limit: number }): IncomingEntry[] {
  return incoming
    .filter((entry) => (filter.kind ? entry.kind === filter.kind : true))
    .filter((entry) => (filter.errorsOnly ? entry.status >= 400 : true))
    .slice(-filter.limit)
    .reverse();
}

export function listOutgoing(limit: number, target?: OutgoingTarget): OutgoingEntry[] {
  const entries = target ? outgoing[target] : [...outgoing.asrs, ...outgoing.m4].sort((a, b) => a.id - b.id);
  return entries.slice(-limit).reverse();
}

export function journalSummary() {
  const since = Date.now() - 5 * 60_000;
  const recent = incoming.filter((entry) => Date.parse(entry.at) >= since);
  const lastRobot = [...incoming].reverse().find((entry) => entry.kind === "robot") ?? null;
  const lastAsrs = outgoing.asrs.at(-1) ?? null;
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
  incoming.length = 0;
  outgoing.asrs.length = 0;
  outgoing.m4.length = 0;
}
