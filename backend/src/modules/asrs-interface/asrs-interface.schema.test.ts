import assert from "node:assert/strict";
import test from "node:test";
import { HttpError } from "../../shared/errors.js";
import { actorFrom, parseRetrievePallet, parseStorePallet } from "./asrs-interface.schema.js";

const badRequest = (pattern: RegExp) => (error: unknown) =>
  error instanceof HttpError && error.statusCode === 400 && pattern.test(error.message);

test("parseRetrievePallet trims the four Pallet fields", () => {
  assert.deepEqual(
    parseRetrievePallet({ taskId: " T-001 ", palletCode: "PALLET-001", beginCell: "A-01-01", endStation: "ST-01", actor: "x" }),
    { taskId: "T-001", palletCode: "PALLET-001", beginCell: "A-01-01", endStation: "ST-01" },
  );
});

test("parseStorePallet accepts EndLevel as a number and sends it as text", () => {
  assert.deepEqual(
    parseStorePallet({ taskId: "T-001", palletCode: "PALLET-001", beginStation: "ST-01", endLevel: 3 }),
    { taskId: "T-001", palletCode: "PALLET-001", beginStation: "ST-01", endLevel: "3" },
  );
});

test("pallet commands name the first missing or blank field", () => {
  assert.throws(() => parseRetrievePallet({ taskId: "T-001", palletCode: "P", beginCell: "A" }), badRequest(/endStation/));
  assert.throws(() => parseStorePallet({ taskId: " ", palletCode: "P", beginStation: "S", endLevel: "3" }), badRequest(/taskId/));
  assert.throws(() => parseStorePallet({ taskId: "T", palletCode: "P", beginStation: "S", endLevel: Number.NaN }), badRequest(/endLevel/));
  assert.throws(() => parseRetrievePallet({ taskId: "x".repeat(101), palletCode: "P", beginCell: "A", endStation: "S" }), badRequest(/taskId/));
});

test("pallet commands need a JSON object body", () => {
  assert.throws(() => parseRetrievePallet(undefined), badRequest(/JSON object/));
  assert.throws(() => parseStorePallet([]), badRequest(/JSON object/));
});

test("actorFrom defaults to operator and rejects a blank actor", () => {
  assert.equal(actorFrom(undefined), "operator");
  assert.equal(actorFrom({ actor: " dev-panel " }), "dev-panel");
  assert.throws(() => actorFrom({ actor: "" }), badRequest(/actor/));
});
