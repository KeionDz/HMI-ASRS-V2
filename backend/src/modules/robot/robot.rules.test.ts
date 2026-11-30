import assert from "node:assert/strict";
import test from "node:test";
import {
  apiKeyMatches,
  chargingTransition,
  parseApiKeys,
  planEventEffect,
} from "./robot.rules.js";

const KEY = "seer-m4-key-0123456789";

test("parseApiKeys ignores blanks and keys shorter than 16 characters", () => {
  assert.deepEqual(parseApiKeys(undefined), []);
  assert.deepEqual(parseApiKeys(` ${KEY} , short,, `), [KEY]);
});

test("apiKeyMatches accepts only a configured key", () => {
  assert.equal(apiKeyMatches(KEY, [KEY]), true);
  assert.equal(apiKeyMatches(`${KEY}x`, [KEY]), false);
  assert.equal(apiKeyMatches(undefined, [KEY]), false);
  assert.equal(apiKeyMatches(KEY, []), false);
});

test("robot charging reports switch only between idle and charging", () => {
  assert.equal(chargingTransition("idle", true), "charging");
  assert.equal(chargingTransition("charging", false), "idle");
  assert.equal(chargingTransition("in_progress", true), null);
  assert.equal(chargingTransition("error", false), null);
  assert.equal(chargingTransition("charging", true), null);
});

test("mission_completed closes a delivery, including one that failed mid-way", () => {
  assert.deepEqual(planEventEffect({ status: "in_progress", currentPalletId: "P1" }, "mission_completed"), { action: "complete" });
  assert.deepEqual(planEventEffect({ status: "error", currentPalletId: "P1" }, "mission_completed"), { action: "complete" });
  assert.equal(planEventEffect({ status: "idle", currentPalletId: null }, "mission_completed").action, "none");
});

test("mission_failed puts the robot in error once", () => {
  assert.deepEqual(planEventEffect({ status: "in_progress", currentPalletId: "P1" }, "mission_failed"), { action: "error" });
  assert.equal(planEventEffect({ status: "error", currentPalletId: "P1" }, "mission_failed").action, "none");
  assert.deepEqual(planEventEffect({ status: "in_progress", currentPalletId: "P1" }, "arrived"), { action: "none" });
});
