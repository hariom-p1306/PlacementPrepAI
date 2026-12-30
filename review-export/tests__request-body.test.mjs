import assert from "node:assert/strict";
import test from "node:test";
import { readJsonWithLimit } from "../src/lib/request-body.mjs";

test("parses JSON within the byte limit", async () => {
  const request = new Request("http://localhost/api", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ message: "hello" }),
  });
  assert.deepEqual(await readJsonWithLimit(request, 100), {
    success: true,
    data: { message: "hello" },
  });
});

test("rejects a declared oversized body before reading it", async () => {
  const request = new Request("http://localhost/api", {
    method: "POST",
    headers: { "content-length": "1000" },
    body: "{}",
  });
  assert.deepEqual(await readJsonWithLimit(request, 10), {
    success: false,
    status: 413,
    error: "Request body is too large.",
  });
});

test("rejects an oversized streamed body without content-length", async () => {
  const request = new Request("http://localhost/api", {
    method: "POST",
    body: new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode('{"data":"too large"}'));
        controller.close();
      },
    }),
    duplex: "half",
  });
  assert.equal((await readJsonWithLimit(request, 5)).status, 413);
});

test("returns 400 for malformed JSON", async () => {
  const request = new Request("http://localhost/api", {
    method: "POST",
    body: "{invalid}",
  });
  assert.equal((await readJsonWithLimit(request, 100)).status, 400);
});

