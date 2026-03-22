import assert from "node:assert/strict";
import test from "node:test";
import {
  parseAllowedCecCommand,
  toCecStdinLine,
} from "./allowed-cec-command.mjs";

test("parseAllowedCecCommand accepts as, is, and standby", () => {
  assert.equal(parseAllowedCecCommand("as"), "as");
  assert.equal(parseAllowedCecCommand("is"), "is");
  assert.equal(parseAllowedCecCommand("standby"), "standby");
  assert.equal(parseAllowedCecCommand("  as  "), "as");
});

test("toCecStdinLine maps standby to libcec standby line", () => {
  assert.equal(toCecStdinLine("as"), "as");
  assert.equal(toCecStdinLine("is"), "is");
  assert.equal(toCecStdinLine("standby"), "standby 0");
  assert.equal(
    toCecStdinLine("standby", { standbyLogicalAddress: "5" }),
    "standby 5",
  );
});

test("parseAllowedCecCommand rejects unknown or empty", () => {
  assert.equal(parseAllowedCecCommand("x"), null);
  assert.equal(parseAllowedCecCommand(""), null);
  assert.equal(parseAllowedCecCommand(null), null);
});
