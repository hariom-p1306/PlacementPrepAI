import assert from "node:assert/strict";
import test from "node:test";
import { getDashboardResumeAtsScore } from "../src/lib/dashboard-metrics.mjs";

test("returns the rounded ATS score from the latest analysis", () => {
  assert.equal(getDashboardResumeAtsScore({ atsScore: 87.6 }), 88);
});

test("returns zero when there is no resume analysis", () => {
  assert.equal(getDashboardResumeAtsScore(undefined), 0);
});
