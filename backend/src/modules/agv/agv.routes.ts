
import { Router } from "express";
import { HttpError } from "../../shared/errors.js";
import { operatorRobotEvents } from "../robot/robot.service.js";

import {
  getAgvStatusController,
  getAgvByIdController,
  autoDispatchController,
  manualDispatchController,
  completeAgvController,
  updateAgvBatteryController,
  setAgvChargingController,
  updateAgvHeartbeatController,
  setAgvErrorController,
  recoverAgvController,
} from "./agv.controller.js";

const router = Router();

router.get("/status", getAgvStatusController);

router.post("/dispatch/auto", autoDispatchController);
router.post("/dispatch/manual", manualDispatchController);
router.post("/complete", completeAgvController);

router.post("/battery", updateAgvBatteryController);
router.post("/charging", setAgvChargingController);
router.post("/heartbeat", updateAgvHeartbeatController);
router.post("/error", setAgvErrorController);
router.post("/recover", recoverAgvController);

// What the robots have reported through the robot API (/api/robot/v1), for
// the operator screen and the debug panel.
router.get("/robot-events", async (request, response) => {
  const robotId = typeof request.query.robotId === "string" ? request.query.robotId : null;
  const limit = Number(request.query.limit ?? 50);
  if (!Number.isInteger(limit) || limit < 1 || limit > 200) {
    throw new HttpError(400, "limit must be an integer from 1 to 200");
  }
  response.json({ data: await operatorRobotEvents(robotId, limit) });
});

router.get("/:id", getAgvByIdController);

export default router;
