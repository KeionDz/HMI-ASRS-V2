
import { Router } from "express";

import eventsRoutes from "../modules/events/events.routes.js";
import storageRoutes from "../modules/storage/storage.routes.js";
import adminRoutes from "../modules/admin/admin.routes.js";
import processRoutes from "../modules/process/process.routes.js";
import logsRoutes from "../modules/logs/logs.routes.js";
import scissorLiftRoutes from "../modules/scissor-lift/scissor-lift.routes.js";
import agvRoutes from "../modules/agv/agv.routes.js";
import assetsRoutes from "../modules/assets/assets.routes.js";
import scheduleRoutes from "../modules/schedule/schedule.routes.js";
import robotRoutes from "../modules/robot/robot.routes.js";
import deviceRoutes from "../modules/asrs-interface/asrs-interface.routes.js";
import m4Routes from "../modules/m4/m4.routes.js";
import devRoutes from "../modules/dev/dev.routes.js";

const router = Router();

router.use("/events", eventsRoutes);
router.use("/storage", storageRoutes);
router.use("/admin", adminRoutes);
router.use("/process", processRoutes);
router.use("/logs", logsRoutes);
router.use("/scissor-lift", scissorLiftRoutes);
router.use("/agv", agvRoutes);
router.use("/assets", assetsRoutes);
router.use("/schedule", scheduleRoutes);
// Scissor lift, shutter door, main lift, weight and profile through the
// Mao Yuan ASRS interface (operator screen).
router.use("/devices", deviceRoutes);
// SEER M4 fleet server: live robot status, clear alarm, soft emergency stop,
// Falcon tasks (operator screen).
router.use("/m4", m4Routes);
// Robot / fleet-facing API with its own API-key auth (docs/ROBOT_API.md).
router.use("/robot/v1", robotRoutes);
// Developer panel: recent traffic and configuration (DEV_PANEL_ENABLED).
router.use("/dev", devRoutes);

export default router;
