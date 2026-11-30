import { Router, type ErrorRequestHandler, type RequestHandler, type Response } from "express";
import { HttpError } from "../../shared/errors.js";
import { log } from "../../shared/logger.js";
import { apiKeyMatches, parseApiKeys } from "./robot.rules.js";
import { parseCommand, parseEvent, parseHeartbeat } from "./robot.schema.js";
import {
  command,
  event,
  heartbeat,
  scissorLiftStatus,
  shutterDoorStatus,
  type RobotCommand,
} from "./robot.service.js";
import type { RobotReply } from "./robot.types.js";

// Robot / fleet-facing API (SEER M4 calls these). Mounted at /api/robot/v1.
// Every route needs an API key from ROBOT_API_KEYS. With no key configured the
// whole API answers 503: it fails closed rather than running unprotected.
const router = Router();

const requireApiKey: RequestHandler = (request, _response, next) => {
  const keys = parseApiKeys(process.env.ROBOT_API_KEYS);
  if (keys.length === 0) {
    next(new HttpError(503, "Robot API is disabled: ROBOT_API_KEYS is not set on the HMI"));
    return;
  }
  const header = request.get("x-api-key") ?? request.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!apiKeyMatches(header, keys)) {
    next(new HttpError(401, "Missing or invalid API key"));
    return;
  }
  next();
};

function send<T>(response: Response, result: RobotReply<T> | { reply: RobotReply<T>; replayed: boolean }) {
  const { reply, replayed } = "reply" in result ? result : { reply: result, replayed: false };
  if (replayed) response.setHeader("Idempotent-Replay", "true");
  response.setHeader("Cache-Control", "no-store");
  response.status(reply.status).json(reply.body);
}

router.use(requireApiKey);

router.post("/heartbeat", async (request, response) => {
  send(response, await heartbeat(parseHeartbeat(request.body)));
});

router.post("/events", async (request, response) => {
  send(response, await event(parseEvent(request.body), request.body));
});

// Scissor lift and shutter door: commands and statuses, forwarded to the
// ASRS through the Mao Yuan interface (docs/ROBOT_API.md).
const COMMANDS: RobotCommand[] = [
  "scissor-lift/up",
  "scissor-lift/down",
  "shutter-door/open",
  "shutter-door/close",
];
for (const name of COMMANDS) {
  router.post(`/${name}`, async (request, response) => {
    send(response, await command(name, parseCommand(request.body), request.body));
  });
}

// ?robotId= is optional and only labels the call in the log.
function caller(query: unknown): string {
  const robotId = (query as { robotId?: unknown }).robotId;
  return typeof robotId === "string" && robotId.trim() ? robotId.trim().slice(0, 50) : "robot";
}

router.get("/scissor-lift", async (request, response) => {
  send(response, await scissorLiftStatus(caller(request.query)));
});

router.get("/shutter-door", async (request, response) => {
  send(response, await shutterDoorStatus(caller(request.query)));
});

// Same envelope for errors as for successes, so the fleet system has one
// shape to parse: resultCode is non-zero and mirrors the HTTP status.
const robotErrorHandler: ErrorRequestHandler = (error: unknown, request, response, _next) => {
  const body = request.body as { messageId?: unknown } | undefined;
  const messageId = typeof body?.messageId === "string" ? body.messageId : null;

  let status = 500;
  let message = "Internal error";
  if (error instanceof HttpError) {
    status = error.statusCode;
    message = error.message;
  } else {
    void log({
      level: "error",
      category: "system",
      source: "robot-api",
      actor: "system",
      message: error instanceof Error ? error.message : "Unknown robot API error",
      details: {
        method: request.method,
        path: request.originalUrl,
        stack: error instanceof Error ? error.stack : undefined,
      },
    }).catch((loggingError: unknown) => {
      console.error("Failed to log robot API error:", loggingError);
    });
  }

  response.status(status).json({ messageId, resultCode: status, resultMessage: message });
};

router.use(robotErrorHandler);

export default router;
