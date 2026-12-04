import assert from "node:assert/strict";
import test from "node:test";
import {
  alarmsFromReport,
  blockedReason,
  falconStatus,
  heartbeatFromReport,
  hmiRobotId,
  parseExecuteReply,
  parseFalconOrdersReply,
  parseRobotNames,
  robotSummary,
} from "./m4.rules.js";

test("parseRobotNames defaults to the HMI ids and reads agv-N=<name> pairs", () => {
  assert.deepEqual(parseRobotNames(undefined), [
    { robotId: "agv-1", m4Name: "agv-1" },
    { robotId: "agv-2", m4Name: "agv-2" },
  ]);
  assert.deepEqual(parseRobotNames(" agv-1=AMB-01 , agv-2 = AMB 02 "), [
    { robotId: "agv-1", m4Name: "AMB-01" },
    { robotId: "agv-2", m4Name: "AMB 02" },
  ]);
});

test("parseRobotNames refuses unknown HMI ids, bad entries and duplicates", () => {
  assert.throws(() => parseRobotNames("agv-3=AMB-03"), /agv-1=<M4 robot name>/);
  assert.throws(() => parseRobotNames("AMB-01"), /agv-1=<M4 robot name>/);
  assert.throws(() => parseRobotNames("agv-1=AMB-01,agv-1=AMB-02"), /agv-1 twice/);
  assert.throws(() => parseRobotNames("agv-1=AMB-01,agv-2=AMB-01"), /AMB-01 twice/);
});

test("hmiRobotId accepts either the M4 name or the HMI id", () => {
  const names = parseRobotNames("agv-1=AMB-01,agv-2=AMB-02");
  assert.equal(hmiRobotId("AMB-02", names), "agv-2");
  assert.equal(hmiRobotId("agv-1", names), "agv-1");
});

test("alarmsFromReport skips Info, maps Warning to warn and the rest to error, once per code", () => {
  const alarms = alarmsFromReport({
    alarms: [
      { level: "Info", code: 1, message: "Charging" },
      { level: "Warning", code: 52100, message: "Low battery" },
      { level: "Fatal", code: "54001", message: "Motor fault" },
      { level: "Error", code: 54001, message: "Motor fault again" },
      { level: "Error", code: 54002, message: "  " },
      { level: "Error", message: "no code" },
    ],
  });
  assert.deepEqual(alarms, [
    { code: "52100", message: "Low battery", severity: "warn" },
    { code: "54001", message: "Motor fault", severity: "error" },
    { code: "54002", message: "M4 alarm 54002", severity: "error" },
  ]);
});

test("only an online robot counts as a heartbeat", () => {
  assert.equal(heartbeatFromReport("agv-1", undefined), null);
  assert.equal(heartbeatFromReport("agv-1", { online: false, battery: 0.5 }), null);
  assert.deepEqual(heartbeatFromReport("agv-1", { online: true, battery: 0.874, charging: true, p: " PARK-01 ", alarms: [] }), {
    robotId: "agv-1",
    alarms: [],
    battery: 87,
    charging: true,
    location: "PARK-01",
  });
  // Battery outside 0..1 is clamped; a blank point is not a location.
  assert.deepEqual(heartbeatFromReport("agv-2", { online: true, battery: 1.2, p: "" }), { robotId: "agv-2", alarms: [], battery: 100 });
});

test("blockedReason names the documented reasons", () => {
  assert.equal(blockedReason(1), "laser");
  assert.equal(blockedReason(42), "reason 42");
  assert.equal(blockedReason(null), null);
});

test("robotSummary reports a missing robot as not found", () => {
  assert.deepEqual(robotSummary({ robotId: "agv-1", m4Name: "AMB-01" }, undefined), {
    robotId: "agv-1",
    m4Name: "AMB-01",
    found: false,
  });
  const summary = robotSummary({ robotId: "agv-1", m4Name: "AMB-01" }, {
    online: true,
    blocked: true,
    blockedMsg: 6,
    battery: 0.5,
    alarms: [{ level: "Error", code: 54001, message: "Motor fault", times: 2, timestamp: 0 }],
  });
  assert.equal(summary.found, true);
  if (summary.found) {
    assert.equal(summary.blockedReason, "dynamic obstacle");
    assert.equal(summary.battery, 50);
    assert.deepEqual(summary.alarms, [{ level: "Error", code: "54001", message: "Motor fault", times: 2, timestamp: new Date(0).toISOString() }]);
  }
});

test("falconStatus: only Finished, Cancelled and Failed are final; Error waits for recovery", () => {
  assert.deepEqual(falconStatus(160), { name: "Finished", final: true, ok: true });
  assert.deepEqual(falconStatus(140), { name: "Error", final: false, ok: false });
  assert.deepEqual(falconStatus(200), { name: "Failed", final: true, ok: false });
  assert.deepEqual(falconStatus(999), { name: "Unknown (999)", final: false, ok: false });
});

test("parseExecuteReply needs code 200 and a task id to count as accepted", () => {
  assert.deepEqual(parseExecuteReply({ code: 200, msg: "Success", taskId: "FT20261127-000022" }), {
    accepted: true,
    taskId: "FT20261127-000022",
    message: "Success",
  });
  assert.deepEqual(parseExecuteReply({ code: 200, msg: "Success" }), { accepted: false, taskId: null, message: "Success" });
  assert.deepEqual(parseExecuteReply({ code: "500", Msg: "No such task" }), { accepted: false, taskId: null, message: "No such task" });
  assert.equal(parseExecuteReply({ msg: "no code" }), null);
  assert.equal(parseExecuteReply("OK"), null);
});

test("parseFalconOrdersReply finds the task and converts its times", () => {
  const body = {
    code: 200,
    Msg: "success",
    data: [
      {
        id: "FT20261127-000022",
        defLabel: "Test",
        status: 160,
        statusName: "Finished",
        endedReason: "",
        createdOn: 1795770513482,
        modifiedOn: 1795770513757,
        endedOn: 1795770513757,
      },
    ],
  };
  assert.deepEqual(parseFalconOrdersReply(body, "FT20261127-000022"), {
    message: "success",
    found: {
      id: "FT20261127-000022",
      label: "Test",
      status: 160,
      statusName: "Finished",
      final: true,
      ok: true,
      endedReason: null,
      createdOn: new Date(1795770513482).toISOString(),
      modifiedOn: new Date(1795770513757).toISOString(),
      endedOn: new Date(1795770513757).toISOString(),
    },
  });
  assert.deepEqual(parseFalconOrdersReply({ code: 200, msg: "success", data: [] }, "FT1"), { found: null, message: "success" });
  assert.equal(parseFalconOrdersReply({ code: 400, msg: "bad" }, "FT1"), null);
});
