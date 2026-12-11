import { Router, type RequestHandler } from "express";
import { pool } from "../../db/pool.js";
import { HttpError } from "../../shared/errors.js";
import {
  clearJournal,
  journalSummary,
  listIncoming,
  listOutgoing,
  type CallerKind,
} from "../../shared/request-journal.js";
import { asrsConfig } from "../asrs-interface/asrs-interface.client.js";
import { liftStatus, shutterStatus } from "../asrs-interface/asrs-interface.service.js";
import { m4Api, m4Config, m4Missing } from "../m4/m4.client.js";
import { m4PollState } from "../m4/m4.monitor.js";
import { robotsStatus } from "../m4/m4.service.js";
import { parseApiKeys } from "../robot/robot.rules.js";

// Developer panel (floating DEV button on the operator screen). Read-only
// views of recent traffic and configuration, plus read-only ASRS and M4 checks.
// Mounted at /api/dev, which the release serves only on the HMI PC itself
// (the robot port forwards /api/robot/v1 and nothing else). Switch it off
// with DEV_PANEL_ENABLED=false once commissioning is finished.
const router = Router();
const startedAt = Date.now();

export function devPanelEnabled(): boolean {
  return process.env.DEV_PANEL_ENABLED?.trim().toLowerCase() !== "false";
}

const requireEnabled: RequestHandler = (_request, _response, next) => {
  next(devPanelEnabled() ? undefined : new HttpError(404, "Developer panel is disabled (DEV_PANEL_ENABLED=false)"));
};

router.use(requireEnabled);
router.use((_request, response, next) => {
  response.setHeader("Cache-Control", "no-store");
  next();
});

// M4_ROBOTS as the panel shows it: the mapping, or why it is invalid.
function m4Robots(): Array<{ robotId: string; m4Name: string }> | string {
  try {
    return m4Config.robots();
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

function limitFrom(value: unknown): number {
  const limit = Number(value ?? 200);
  if (!Number.isInteger(limit) || limit < 1 || limit > 500) {
    throw new HttpError(400, "limit must be an integer from 1 to 500");
  }
  return limit;
}

router.get("/status", async (_request, response) => {
  let database: { ok: boolean; error?: string };
  try {
    await pool.query("SELECT 1");
    database = { ok: true };
  } catch (error) {
    database = { ok: false, error: error instanceof Error ? error.message : String(error) };
  }

  response.json({
    data: {
      version: process.env.HMI_VERSION ?? "dev",
      serverTime: new Date().toISOString(),
      uptimeSeconds: Math.round((Date.now() - startedAt) / 1000),
      database,
      asrs: {
        configured: asrsConfig.baseUrl() !== null,
        baseUrl: asrsConfig.baseUrl(),
        timeoutMs: asrsConfig.timeoutMs(),
        statusMethod: asrsConfig.statusMethod(),
        ids: {
          scissorLift: asrsConfig.scissorLiftId(),
          mainLift: asrsConfig.mainLiftId(),
          shutterDoor: asrsConfig.shutterDoorId(),
          asrs: asrsConfig.asrsId(),
          weightSensor: asrsConfig.weightSensorId(),
        },
      },
      m4: {
        configured: m4Missing().length === 0,
        missing: m4Missing(),
        baseUrl: m4Config.baseUrl(),
        appIdSet: m4Config.appId() !== null,
        scene: m4Config.sceneId() ?? m4Config.sceneName(),
        robots: m4Robots(),
        timeoutMs: m4Config.timeoutMs(),
        poll: m4PollState(),
      },
      robotApi: {
        enabled: parseApiKeys(process.env.ROBOT_API_KEYS).length > 0,
        keyCount: parseApiKeys(process.env.ROBOT_API_KEYS).length,
        publicUrl: process.env.ROBOT_API_PUBLIC_URL?.trim() || null,
        // The PC's own IPv4 addresses, detected by start-hmi.bat: the container
        // cannot see them itself.
        hostUrls: (process.env.HMI_HOST_IPS ?? "")
          .split(/\s+/)
          .filter((ip) => /^\d{1,3}(\.\d{1,3}){3}$/.test(ip))
          .map((ip) => `http://${ip}:${process.env.ROBOT_API_PORT?.trim() || "8090"}/api/robot/v1`),
      },
      mqtt: { configured: Boolean(process.env.ASSETS_MQTT_URL?.trim()) },
      scheduleExecutor: process.env.SCHEDULE_EXECUTOR_ENABLED === "true",
      traffic: journalSummary(),
    },
  });
});

router.get("/requests", (request, response) => {
  const kind = request.query.kind;
  if (kind !== undefined && kind !== "robot" && kind !== "operator" && kind !== "other") {
    throw new HttpError(400, "kind must be robot, operator or other");
  }
  response.json({
    data: listIncoming({
      kind: kind as CallerKind | undefined,
      errorsOnly: request.query.errors === "1" || request.query.errors === "true",
      limit: limitFrom(request.query.limit),
    }),
  });
});

router.get("/outgoing", (request, response) => {
  const target = request.query.target;
  if (target !== undefined && target !== "asrs" && target !== "m4") {
    throw new HttpError(400, "target must be asrs or m4");
  }
  response.json({ data: listOutgoing(limitFrom(request.query.limit), target) });
});

router.post("/clear", (_request, response) => {
  clearJournal();
  response.json({ data: { cleared: true } });
});

async function check(name: string, read: () => Promise<unknown>) {
  const started = Date.now();
  try {
    const result = await read();
    return { name, ok: true, durationMs: Date.now() - started, result };
  } catch (error) {
    return {
      name,
      ok: false,
      durationMs: Date.now() - started,
      status: error instanceof HttpError ? error.statusCode : 500,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

// Two status reads (no movement): is the ASRS reachable and answering?
router.post("/asrs-check", async (_request, response) => {
  response.json({
    data: [
      await check("LiftStatus", () => liftStatus({ actor: "dev-panel" })),
      await check("ShutterDoorStatus", () => shutterStatus({ actor: "dev-panel" })),
    ],
  });
});

// Reads only (no robot moves or stops): app id/key accepted, scene and robot
// names right?
router.post("/m4-check", async (_request, response) => {
  response.json({
    data: [
      await check("ping", async () => (await m4Api.ping({ actor: "dev-panel" })).body),
      await check("robots/all-all", () => robotsStatus({ actor: "dev-panel" })),
    ],
  });
});

export default router;
