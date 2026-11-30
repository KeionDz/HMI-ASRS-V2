import assert from "node:assert/strict";
import test from "node:test";
import {
  parseCommand,
  parseEvent,
  parseHeartbeat,
  parseMessageId,
} from "./robot.schema.js";

test("parseHeartbeat accepts the documented fields and rounds battery", () => {
  assert.deepEqual(
    parseHeartbeat({
      robotId: "agv-1",
      battery: 84.6,
      charging: false,
      location: "SCISSOR_LIFT",
      alarms: [{ code: 3001, message: "Obstacle detected" }],
    }),
    {
      robotId: "agv-1",
      battery: 85,
      charging: false,
      location: "SCISSOR_LIFT",
      alarms: [{ code: "3001", message: "Obstacle detected", severity: "error" }],
    },
  );
  assert.deepEqual(parseHeartbeat({ robotId: "agv-2" }), { robotId: "agv-2" });
});

test("parseHeartbeat rejects bad values", () => {
  assert.throws(() => parseHeartbeat(null));
  assert.throws(() => parseHeartbeat({ robotId: "" }));
  assert.throws(() => parseHeartbeat({ robotId: "agv-1", battery: 101 }));
  assert.throws(() => parseHeartbeat({ robotId: "agv-1", charging: "yes" }));
  assert.throws(() => parseHeartbeat({ robotId: "agv-1", alarms: {} }));
  assert.throws(() => parseHeartbeat({ robotId: "agv-1", alarms: [{ code: "1", message: "x", severity: "fatal" }] }));
});

test("parseMessageId allows only safe characters", () => {
  assert.equal(parseMessageId(" seer-task-17:step-3 "), "seer-task-17:step-3");
  assert.throws(() => parseMessageId("has space"));
  assert.throws(() => parseMessageId(""));
  assert.throws(() => parseMessageId("x".repeat(101)));
});

test("parseEvent validates the event type and required location", () => {
  const event = parseEvent({
    messageId: "m-1",
    robotId: "agv-1",
    event: "arrived",
    location: "SCISSOR_LIFT",
    fleetTaskId: "T-9",
  });
  assert.equal(event.event, "arrived");
  assert.equal(event.palletId, null);
  assert.deepEqual(event.details, {});

  assert.throws(() => parseEvent({ messageId: "m-2", robotId: "agv-1", event: "teleported" }));
  assert.throws(() => parseEvent({ messageId: "m-3", robotId: "agv-1", event: "arrived" }));
  assert.throws(() => parseEvent({ messageId: "m-4", robotId: "agv-1", event: "pallet_delivered" }));
  assert.throws(() => parseEvent({ messageId: "m-5", robotId: "agv-1", event: "mission_failed", details: [] }));
  assert.throws(() => parseEvent({ robotId: "agv-1", event: "mission_completed" }));
});

test("parseCommand requires messageId and robotId", () => {
  assert.deepEqual(parseCommand({ messageId: "m-6", robotId: "agv-2" }), { messageId: "m-6", robotId: "agv-2" });
  assert.throws(() => parseCommand({ robotId: "agv-2" }));
  assert.throws(() => parseCommand({ messageId: "m-7" }));
  assert.throws(() => parseCommand(null));
});
