import assert from "node:assert/strict";
import test from "node:test";
import {
  interIdFor,
  isoWithOffset,
  liftSafeToMove,
  logThrottle,
  parseAsrsReply,
  shutterSummary,
  statusQuery,
} from "./asrs-interface.rules.js";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

test("parseAsrsReply accepts ResultCode as a number or a numeric string", () => {
  assert.equal(parseAsrsReply({ InterId: "x", ResultCode: 0, ResultMessage: "OK" })?.ResultCode, 0);
  assert.equal(parseAsrsReply({ InterId: "x", ResultCode: "2", ResultMessage: "Lift busy" })?.ResultCode, 2);
  assert.equal(parseAsrsReply({ ResultCode: -1 })?.ResultMessage, "");
  assert.equal(parseAsrsReply({ InterId: "x", ResultCode: 0, MovementStatus: "IDLE" })?.MovementStatus, "IDLE");
});

test("parseAsrsReply rejects anything without a usable ResultCode", () => {
  assert.equal(parseAsrsReply(null), null);
  assert.equal(parseAsrsReply([]), null);
  assert.equal(parseAsrsReply({ InterId: "x" }), null);
  assert.equal(parseAsrsReply({ ResultCode: "OK" }), null);
  assert.equal(parseAsrsReply({ ResultCode: 1.5 }), null);
});

test("interIdFor is stable per messageId and a valid UUID", () => {
  const first = interIdFor("seer-17-lift-up");
  assert.match(first, UUID);
  assert.equal(interIdFor("seer-17-lift-up"), first);
  assert.notEqual(interIdFor("seer-17-lift-down"), first);
  assert.match(interIdFor(), UUID);
  assert.notEqual(interIdFor(), interIdFor());
});

test("isoWithOffset writes local site time with its UTC offset", () => {
  const date = new Date("2026-10-19T00:00:00.000Z");
  assert.equal(isoWithOffset(date, 480), "2026-10-19T08:00:00+08:00");
  assert.equal(isoWithOffset(date, 0), "2026-10-19T00:00:00+00:00");
  assert.equal(isoWithOffset(date, -330), "2026-10-18T18:30:00-05:30");
});

const idle = {
  Online: true,
  MovementStatus: "IDLE",
  OperatingMode: "AUTOMATIC",
  EmergencyStopStatus: "RELEASED",
  InterlockStatus: "SAFE",
  Overload: false,
};

test("liftSafeToMove needs online, idle, automatic, no e-stop, no interlock, no overload", () => {
  assert.equal(liftSafeToMove(idle), true);
  assert.equal(liftSafeToMove({ ...idle, Online: false }), false);
  assert.equal(liftSafeToMove({ ...idle, MovementStatus: "MOVING" }), false);
  assert.equal(liftSafeToMove({ ...idle, OperatingMode: "MANUAL" }), false);
  assert.equal(liftSafeToMove({ ...idle, EmergencyStopStatus: "RESET_REQUIRED" }), false);
  assert.equal(liftSafeToMove({ ...idle, InterlockStatus: "BLOCKED" }), false);
  assert.equal(liftSafeToMove({ ...idle, Overload: true }), false);
});

test("shutterSummary reads the shutter's movement status", () => {
  const none = { position: "", positionField: null };
  assert.deepEqual(shutterSummary({ MovementStatus: "OPEN" }), { open: true, closed: false, moving: false, ...none });
  assert.deepEqual(shutterSummary({ MovementStatus: "closed" }), { open: false, closed: true, moving: false, ...none });
  assert.deepEqual(shutterSummary({ MovementStatus: "MOVING" }), { open: false, closed: false, moving: true, ...none });
  assert.deepEqual(shutterSummary({ MovementStatus: "IDLE" }), { open: false, closed: false, moving: false, ...none });
});

test("shutterSummary falls back to CurrentLevel while MovementStatus stays IDLE (site ASRS)", () => {
  const at = (CurrentLevel: unknown) => shutterSummary({ MovementStatus: "IDLE", CurrentLevel });
  assert.deepEqual(at("OPEN"), { open: true, closed: false, moving: false, position: "OPEN", positionField: "CurrentLevel" });
  assert.equal(at("DOOR_CLOSED").closed, true);
  assert.equal(at("Up").open, true);
  assert.equal(at("LOWERED").closed, true);
  assert.equal(at("OPENING").moving, true);
  assert.equal(at("OPENING").open, false);
  // A level name says nothing about open or closed; it is passed on as is.
  assert.deepEqual(at("LEVEL-02"), { open: false, closed: false, moving: false, position: "LEVEL-02", positionField: "CurrentLevel" });
  assert.equal(at(2).position, "2");
  assert.equal(shutterSummary({ MovementStatus: "IDLE", Position: "CLOSED" }).positionField, "Position");
  // MovementStatus wins when it gives a position.
  assert.equal(shutterSummary({ MovementStatus: "CLOSED", CurrentLevel: "OPEN" }).open, false);
});

test("statusQuery sends the body fields as a query string for GET status reads", () => {
  assert.equal(statusQuery({ InterId: "abc", LiftId: "LIFT-001" }), "InterId=abc&LiftId=LIFT-001");
  assert.equal(statusQuery({ SensorId: "WS 1/2", Skip: undefined, Also: null }), "SensorId=WS+1%2F2");
});

test("logThrottle allows a key once per window, each key on its own", () => {
  let now = 0;
  const allowed = logThrottle(60_000, () => now);
  assert.equal(allowed("LiftStatus unreachable"), true);
  assert.equal(allowed("LiftStatus unreachable"), false);
  assert.equal(allowed("ShutterDoorStatus unreachable"), true);
  now = 59_999;
  assert.equal(allowed("LiftStatus unreachable"), false);
  now = 60_000;
  assert.equal(allowed("LiftStatus unreachable"), true);
});
