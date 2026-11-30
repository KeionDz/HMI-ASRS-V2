import { Router, type Response } from "express";
import { HttpError } from "../../shared/errors.js";
import type { AsrsCallResult } from "./asrs-interface.client.js";
import {
  clearErrorAndResume,
  liftStatus,
  mainLiftStatus,
  moveLift,
  moveShutter,
  profile,
  shutterStatus,
  weight,
} from "./asrs-interface.service.js";

// Operator screen access to the ASRS equipment, through the Mao Yuan
// interface. Mounted at /api/devices. Robots use /api/robot/v1 instead.
const router = Router();

function actorFrom(body: unknown): string {
  const value = (body as { actor?: unknown } | undefined)?.actor;
  if (value === undefined) return "operator";
  if (typeof value !== "string" || !value.trim() || value.trim().length > 100) {
    throw new HttpError(400, "actor must be a string of 1 to 100 characters");
  }
  return value.trim();
}

function requiredText(value: unknown, field: string): string {
  if (typeof value === "number") return String(value);
  if (typeof value !== "string" || !value.trim() || value.trim().length > 100) {
    throw new HttpError(400, `${field} is required (1 to 100 characters)`);
  }
  return value.trim();
}

// Accepted = 200. Refused by the ASRS = 409 with its ResultCode and message,
// which the screen shows to the operator (§2.2).
function sendCommand(response: Response, result: AsrsCallResult) {
  response.status(result.accepted ? 200 : 409).json({
    data: {
      accepted: result.accepted,
      interId: result.interId,
      resultCode: result.reply.ResultCode,
      resultMessage: result.reply.ResultMessage,
    },
  });
}

router.get("/scissor-lift", async (_request, response) => {
  response.json({ data: await liftStatus({ actor: "operator" }) });
});

router.post("/scissor-lift/up", async (request, response) => {
  sendCommand(response, await moveLift("up", { actor: actorFrom(request.body) }));
});

router.post("/scissor-lift/down", async (request, response) => {
  sendCommand(response, await moveLift("down", { actor: actorFrom(request.body) }));
});

router.get("/shutter-door", async (_request, response) => {
  response.json({ data: await shutterStatus({ actor: "operator" }) });
});

router.post("/shutter-door/open", async (request, response) => {
  sendCommand(response, await moveShutter("open", { actor: actorFrom(request.body) }));
});

router.post("/shutter-door/close", async (request, response) => {
  sendCommand(response, await moveShutter("close", { actor: actorFrom(request.body) }));
});

router.get("/main-lift", async (_request, response) => {
  response.json({ data: await mainLiftStatus({ actor: "operator" }) });
});

router.get("/weight", async (request, response) => {
  const sensorId = typeof request.query.sensorId === "string" ? request.query.sensorId : undefined;
  response.json({ data: await weight(sensorId, { actor: "operator" }) });
});

router.get("/asrs-profile", async (_request, response) => {
  response.json({ data: await profile({ actor: "operator" }) });
});

// The error modal's single "Clear error" button (29 Oct meeting).
router.post("/asrs/clear-error", async (request, response) => {
  const body = (request.body ?? {}) as Record<string, unknown>;
  const operatorId = actorFrom({ actor: body.operatorId });
  const result = await clearErrorAndResume(
    {
      errorCode: requiredText(body.errorCode, "errorCode"),
      taskId: requiredText(body.taskId, "taskId"),
      operatorId,
    },
    { actor: operatorId },
  );
  response.status(result.cleared ? 200 : 409).json({ data: result });
});

export default router;
