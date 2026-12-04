import { Router } from "express";
import { HttpError } from "../../shared/errors.js";
import { m4Config } from "./m4.client.js";
import { clearAlarm, robotsStatus, setSoftEmergencyStop, startTask, taskStatus } from "./m4.service.js";

// Operator screen access to the SEER M4 fleet server. Mounted at /api/m4.
// Robot status here is read live from M4; the AGV rows (/api/agv) are kept
// up to date by the M4 status poller.
const router = Router();

function actorFrom(body: unknown): string {
  const value = (body as { actor?: unknown } | undefined)?.actor;
  if (value === undefined) return "operator";
  if (typeof value !== "string" || !value.trim() || value.trim().length > 100) {
    throw new HttpError(400, "actor must be a string of 1 to 100 characters");
  }
  return value.trim();
}

function text(value: unknown, field: string): string {
  if (typeof value !== "string" || !value.trim() || value.trim().length > 100) {
    throw new HttpError(400, `${field} is required (1 to 100 characters)`);
  }
  return value.trim();
}

router.get("/robots", async (_request, response) => {
  response.json({ data: await robotsStatus({ actor: "operator" }) });
});

// The robot's own errors. If the cause is still there, the robot reports the
// alarm again.
router.post("/robots/:robotId/clear-alarm", async (request, response) => {
  response.json({ data: await clearAlarm(request.params.robotId, { actor: actorFrom(request.body) }) });
});

// { "enable": true } stops the robot at once; { "enable": false } releases it.
router.post("/robots/:robotId/soft-emc", async (request, response) => {
  const enable = (request.body as { enable?: unknown } | undefined)?.enable;
  if (typeof enable !== "boolean") throw new HttpError(400, "enable must be true or false");
  response.json({ data: await setSoftEmergencyStop(request.params.robotId, enable, { actor: actorFrom(request.body) }) });
});

// Starts a Falcon task in M4. Accepted = 200 with M4's taskId; refused by M4
// (code other than 200) = 409 with its message. The destination values are
// not decided yet; SEER's example sends an empty one.
router.post("/tasks", async (request, response) => {
  const body = (request.body ?? {}) as Record<string, unknown>;
  if (body.destination !== undefined && (typeof body.destination !== "string" || body.destination.trim().length > 100)) {
    throw new HttpError(400, "destination must be a string of up to 100 characters");
  }
  const result = await startTask(
    {
      taskLabel: body.taskLabel === undefined ? m4Config.dropOffTaskLabel() : text(body.taskLabel, "taskLabel"),
      destination: typeof body.destination === "string" ? body.destination.trim() : "",
    },
    { actor: actorFrom(body) },
  );
  response.status(result.accepted ? 200 : 409).json({ data: result });
});

router.get("/tasks/:taskId", async (request, response) => {
  response.json({ data: await taskStatus(text(request.params.taskId, "taskId"), { actor: "operator" }) });
});

export default router;
