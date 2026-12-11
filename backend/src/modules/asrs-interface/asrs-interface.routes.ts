import { Router, type Response } from "express";
import type { AsrsCallResult } from "./asrs-interface.client.js";
import { actorFrom, parseRetrievePallet, parseStorePallet, requiredText } from "./asrs-interface.schema.js";
import {
  clearErrorAndResume,
  liftStatus,
  mainLiftStatus,
  moveLift,
  moveShutter,
  profile,
  retrievePallet,
  shutterStatus,
  storePallet,
  weight,
} from "./asrs-interface.service.js";

// Operator screen access to the ASRS equipment, through the Mao Yuan
// interface. Mounted at /api/devices. Robots use /api/robot/v1 instead.
const router = Router();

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

// Store and retrieve a pallet (§3.1 Pallet, §3.2 PalletReturn). The caller
// gives the task, pallet, cell/level and station; for now that is the DEV
// panel's ASRS test tab and Postman. Accepted means the ASRS took the task:
// it reports progress on its MQTT heartbeat, not to this call (§3.3).
router.post("/asrs/retrieve", async (request, response) => {
  const input = parseRetrievePallet(request.body);
  sendCommand(response, await retrievePallet(input, { actor: actorFrom(request.body) }));
});

router.post("/asrs/store", async (request, response) => {
  const input = parseStorePallet(request.body);
  sendCommand(response, await storePallet(input, { actor: actorFrom(request.body) }));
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
