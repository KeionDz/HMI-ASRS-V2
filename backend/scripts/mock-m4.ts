// Mock of the SEER M4 fleet server for testing the HMI (and Postman) without
// the site. Follows "M4 HTTP 和 WebSocket 接口文档" and "M4 Fleet API"
// (seer-group.feishu.cn, text copy in docs/seer-m4/): app auth headers,
// GET /api/ping, robots, alarms, scenes, clear-alarm, set-soft-emc, plus
// SEER's two custom Park Royal calls from "M4 API - Park Royal.pdf"
// (/api/execute, /api/falcon-orders). NOT the real M4: robot names, the
// scene, point names and task labels are placeholders until SEER confirms
// them (B6), and the method of the custom calls is assumed to be POST.
//
//   npm run mock:m4                       listens on 127.0.0.1:18090
//   MOCK_M4_PORT=19090 MOCK_M4_APP_ID=hmi MOCK_M4_APP_KEY=secret npm run mock:m4
//
// HMI settings for this mock: M4_BASE_URL=http://127.0.0.1:18090
// M4_APP_ID=hmi-asrs M4_APP_KEY=mock-m4-app-key M4_SCENE_NAME=ParkRoyal
// M4_ROBOTS=agv-1=AMB-01,agv-2=AMB-02
//
// A started task is Created for 2 s, then Running until MOCK_M4_TASK_SECONDS
// (default 20) have passed, then Finished.
//
// Test controls (not part of the M4 API):
//   POST /__mock/robot     merge { name, online, battery, charging, p, emc, alarms }
//   POST /__mock/task      set { id, status, endedReason } (e.g. 140 Error, 200 Failed)
//   POST /__mock/reset     back to the starting state

import { createServer, type IncomingMessage, type ServerResponse } from "node:http";

const PORT = Number(process.env.MOCK_M4_PORT ?? 18090);
const APP_ID = process.env.MOCK_M4_APP_ID ?? "hmi-asrs";
const APP_KEY = process.env.MOCK_M4_APP_KEY ?? "mock-m4-app-key";
const SCENE = { id: "MOCKSCENE0000000000000001", name: "ParkRoyal" };
const TASK_SECONDS = Number(process.env.MOCK_M4_TASK_SECONDS ?? 20);
const TASK_LABELS = ["PPP Ballroom Event Drop Off"];
const STATUS_NAMES: Record<number, string> = { 100: "Created", 120: "Running", 140: "Error", 160: "Finished", 180: "Cancelled", 200: "Failed" };

type Alarm = { level: "Info" | "Warning" | "Error" | "Fatal"; code: string; message: string; times: number; timestamp: number };

function robot(name: string, p: string, battery: number) {
  return {
    name,
    offDuty: false,
    online: true,
    disabled: false,
    mock: true,
    rTime: Date.now(),
    groupId: 0,
    groupName: "RobotGroup-1",
    x: 0,
    y: 0,
    d: 0,
    p,
    bp: p,
    emc: false,
    sEmc: false,
    blocked: false,
    alarms: [] as Alarm[],
    battery,
    charging: false,
    cmdStatus: "Idle",
    withBzOrder: false,
    orders: [] as string[],
  };
}

type Task = { id: string; label: string; destination: string; createdOn: number; status: number | null; endedReason: string; endedOn: number | null };

function initialState() {
  return {
    robots: { "AMB-01": robot("AMB-01", "PARK-01", 0.87), "AMB-02": robot("AMB-02", "PARK-02", 0.54) } as Record<string, ReturnType<typeof robot>>,
    tasks: new Map<string, Task>(),
    taskCount: 0,
  };
}

// Status from the task's age, unless /__mock/task set one.
function taskView(task: Task) {
  const age = Date.now() - task.createdOn;
  const status = task.status ?? (age < 2_000 ? 100 : age < TASK_SECONDS * 1000 ? 120 : 160);
  const endedOn = task.endedOn ?? (status === 160 ? task.createdOn + TASK_SECONDS * 1000 : null);
  return {
    id: task.id,
    defLabel: task.label,
    defId: "MOCKTASKDEF0000000000001",
    defVersion: 1,
    status,
    statusName: STATUS_NAMES[status] ?? "Unknown",
    endedReason: task.endedReason,
    createdOn: task.createdOn,
    modifiedOn: endedOn ?? Date.now(),
    endedOn: endedOn ?? 0,
  };
}

// RobotNamesReq: every name must be a robot in the scene.
function namedRobots(body: Record<string, unknown>) {
  const names = body.robotNames;
  if (!Array.isArray(names) || names.length === 0) throw new Error("robotNames is required");
  return names.map((name) => {
    const found = state.robots[String(name)];
    if (!found) throw Object.assign(new Error(`Robot '${String(name)}' not found`), { code: "NoSuchRobot" });
    return found;
  });
}

let state = initialState();

function json(response: ServerResponse, status: number, body: unknown) {
  response.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(body));
}

// M4 answers 400 with { code, message }; 401 when not signed in.
const badRequest = (response: ServerResponse, code: string, message: string) => json(response, 400, { code, message });

async function readBody(request: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk as Buffer);
  const text = Buffer.concat(chunks).toString("utf8");
  return text ? JSON.parse(text) : {};
}

function sceneMatches(url: URL): boolean {
  const id = url.searchParams.get("sceneId");
  const name = url.searchParams.get("sceneName");
  return id ? id === SCENE.id : name === SCENE.name;
}

const server = createServer(async (request, response) => {
  const url = new URL(request.url ?? "/", `http://127.0.0.1:${PORT}`);
  const path = url.pathname;

  try {
    if (path === "/__mock/reset" && request.method === "POST") {
      state = initialState();
      return json(response, 200, { ok: true });
    }
    if (path === "/__mock/task" && request.method === "POST") {
      const body = (await readBody(request)) as Record<string, unknown>;
      const task = state.tasks.get(String(body.id));
      if (!task) return json(response, 404, { message: "unknown task" });
      task.status = typeof body.status === "number" ? body.status : null;
      task.endedReason = typeof body.endedReason === "string" ? body.endedReason : "";
      task.endedOn = task.status !== null && task.status >= 160 ? Date.now() : null;
      return json(response, 200, taskView(task));
    }
    if (path === "/__mock/robot" && request.method === "POST") {
      const body = (await readBody(request)) as Record<string, unknown>;
      const target = state.robots[String(body.name)];
      if (!target) return json(response, 404, { message: "unknown robot" });
      Object.assign(target, body, { rTime: Date.now() });
      return json(response, 200, target);
    }

    if (request.headers["xyy-app-id"] !== APP_ID || request.headers["xyy-app-key"] !== APP_KEY) {
      return json(response, 401, { code: "NotSignedIn", message: "Not signed in or wrong app id/key" });
    }

    if (request.method === "GET" && path === "/api/ping") {
      return json(response, 200, { id: APP_ID, username: APP_ID, roAdmin: false, permissions: null });
    }
    if (request.method === "GET" && path === "/api/fleet/scenes/list") {
      return json(response, 200, [{ id: SCENE.id, name: SCENE.name, disabled: false }]);
    }
    if (request.method === "GET" && path === "/api/fleet/robots/all-all") {
      if (!sceneMatches(url)) return badRequest(response, "NoSuchScene", "Scene not found");
      const only = url.searchParams.get("robotNames")?.split(",").map((name) => name.trim()).filter(Boolean);
      const robots = Object.fromEntries(
        Object.entries(state.robots).filter(([name]) => !only || only.includes(name)),
      );
      return json(response, 200, robots);
    }
    if (request.method === "GET" && path === "/api/fleet/robots/query-point") {
      if (url.searchParams.get("sceneId") !== SCENE.id) return badRequest(response, "NoSuchScene", "Scene not found");
      const found = state.robots[url.searchParams.get("robotName") ?? ""];
      if (!found) return badRequest(response, "NoSuchRobot", `Robot '${url.searchParams.get("robotName")}' not found`);
      return json(response, 200, { pointName: found.p, direction: found.d, x: found.x, y: found.y });
    }
    const command = /^\/api\/fleet\/robots\/([^/]+)\/(clear-alarm|set-soft-emc)$/.exec(path);
    if (request.method === "POST" && command) {
      if (decodeURIComponent(command[1]!) !== SCENE.id) return badRequest(response, "NoSuchScene", "Scene not found");
      const body = (await readBody(request)) as Record<string, unknown>;
      if (command[2] === "set-soft-emc" && typeof body.enable !== "boolean") return badRequest(response, "BadRequest", "enable is required");
      for (const target of namedRobots(body)) {
        if (command[2] === "clear-alarm") target.alarms = [];
        else target.sEmc = body.enable as boolean;
        target.rTime = Date.now();
      }
      response.writeHead(200);
      return response.end();
    }
    // SEER's custom calls answer HTTP 200 with their own code.
    if (request.method === "POST" && path === "/api/execute") {
      const body = (await readBody(request)) as Record<string, unknown>;
      if (typeof body.task_label !== "string" || !TASK_LABELS.includes(body.task_label)) {
        return json(response, 200, { code: 404, msg: `No task named '${String(body.task_label)}'` });
      }
      state.taskCount += 1;
      const day = new Date().toISOString().slice(0, 10).replaceAll("-", "");
      const id = `FT${day}-${String(state.taskCount).padStart(6, "0")}`;
      state.tasks.set(id, { id, label: body.task_label, destination: String(body.destination ?? ""), createdOn: Date.now(), status: null, endedReason: "", endedOn: null });
      return json(response, 200, { code: 200, msg: "Success", taskId: id });
    }
    if (request.method === "POST" && path === "/api/falcon-orders") {
      const body = (await readBody(request)) as Record<string, unknown>;
      const task = state.tasks.get(String(body.id));
      return json(response, 200, { code: 200, Msg: "success", data: task ? [taskView(task)] : [] });
    }
    if (request.method === "GET" && path === "/api/alarm/list-item") {
      const items = Object.values(state.robots).flatMap((r) =>
        r.alarms.map((alarm) => ({
          sceneId: SCENE.id,
          group: "Fleet",
          code: alarm.code,
          key: `${alarm.code}-${SCENE.id}-${r.name}`,
          level: alarm.level === "Fatal" ? "Error" : alarm.level,
          message: `${r.name}: ${alarm.message}`,
          count: alarm.times,
          timestamp: alarm.timestamp,
        })),
      );
      return json(response, 200, items);
    }
    if (request.method === "GET" && path === "/api/alarm/list-group") {
      return json(response, 200, [
        { name: "Falcon", label: "Falcon Tasks", displayOrder: 10 },
        { name: "Fleet", label: "Fleet Management", displayOrder: 15 },
        { name: "BgTask", label: "Background Tasks", displayOrder: 20 },
      ]);
    }
    return json(response, 404, { code: "NotFound", message: `No such API: ${request.method} ${path}` });
  } catch (error) {
    const code = (error as { code?: unknown }).code;
    return badRequest(response, typeof code === "string" ? code : "BadRequest", error instanceof Error ? error.message : "Bad request");
  }
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`Mock SEER M4 on http://127.0.0.1:${PORT} (app id "${APP_ID}", scene ${SCENE.id} "${SCENE.name}")`);
});
