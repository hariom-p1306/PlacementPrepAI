import assert from "node:assert/strict";
import test from "node:test";
import {
  reciprocalRank,
  meanReciprocalRank,
  precisionAtK,
  recallAtK,
  rrfFuse,
} from "../src/lib/rag-metrics.mjs";

test("reciprocalRank returns 1 when the first result is relevant", () => {
  assert.equal(reciprocalRank(["a", "b", "c"], ["a"]), 1);
});

test("reciprocalRank returns 1/3 for rank three", () => {
  assert.equal(reciprocalRank(["x", "y", "a"], ["a", "b"]), 1 / 3);
});

test("reciprocalRank returns 0 when nothing is relevant or inputs are empty", () => {
  assert.equal(reciprocalRank(["a", "b"], ["z"]), 0);
  assert.equal(reciprocalRank([], ["a"]), 0);
  assert.equal(reciprocalRank(["a"], []), 0);
});

test("meanReciprocalRank averages across runs", () => {
  const runs = [
    { rankedIds: ["a", "b"], relevantIds: ["a"] },
    { rankedIds: ["b", "a"], relevantIds: ["a"] },
  ];
  assert.equal(meanReciprocalRank(runs), (1 + 0.5) / 2);
  assert.equal(meanReciprocalRank([]), 0);
});

test("precisionAtK counts relevant hits inside the top k", () => {
  assert.equal(precisionAtK(["a", "x", "b"], ["a", "b"], 3), 2 / 3);
  assert.equal(precisionAtK(["a", "x", "y"], ["a", "b"], 3), 1 / 3);
  assert.equal(precisionAtK(["x", "a"], ["a"], 0), 0);
});

test("recallAtK measures coverage of the relevant set", () => {
  assert.equal(recallAtK(["a", "x", "b"], ["a", "b"], 5), 1);
  assert.equal(recallAtK(["a", "x", "y"], ["a", "b"], 3), 0.5);
  assert.equal(recallAtK(["a"], [], 3), 0);
});

test("rrfFuse sums 1/(k+rank) across lists and rewards agreement", () => {
  const fused = rrfFuse([["a", "b"], ["b", "a"]]);
  // "a": rank 1 in list 1, rank 2 in list 2; "b": rank 2 then rank 1 -> tie.
  const expectedA = 1 / 61 + 1 / 62;
  assert.ok(Math.abs(fused.get("a") - expectedA) < 1e-12);
  assert.equal(fused.get("a"), fused.get("b"));
});

test("rrfFuse keeps ids that appear in only one list", () => {
  const fused = rrfFuse([["a", "b", "c"], ["c"]]);
  assert.ok(Math.abs(fused.get("c") - (1 / 61 + 1 / 63)) < 1e-12);
  assert.ok(Math.abs(fused.get("b") - 1 / 62) < 1e-12);
});

test("rrfFuse handles empty and missing lists", () => {
  assert.equal(rrfFuse([]).size, 0);
  assert.equal(rrfFuse([[], ["a"]]).get("a"), 1 / 61);
  assert.equal(rrfFuse(null).size, 0);
});

test("rrfFuse supports a custom k constant", () => {
  const fused = rrfFuse([["a"]], { k: 10 });
  assert.ok(Math.abs(fused.get("a") - 1 / 11) < 1e-12);
});
