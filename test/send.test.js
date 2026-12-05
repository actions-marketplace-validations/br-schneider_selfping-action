"use strict";

const assert = require("node:assert/strict");
const { execFile } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { test } = require("node:test");
const { ENDPOINT, sendFromAction } = require("../lib/send.js");

const KEY = "a".repeat(22);

function answering(status, body) {
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url, options });
    return {
      ok: status >= 200 && status < 300,
      status,
      text: async () => (typeof body === "string" ? body : JSON.stringify(body)),
    };
  };
  return { calls, fetchImpl };
}

test("posts the trimmed message with the key", async () => {
  const { calls, fetchImpl } = answering(200, { ok: true, message: "SMS sent successfully", remaining: 97 });

  const result = await sendFromAction({ message: "  Deploy failed  ", apiKey: ` ${KEY}\n` }, fetchImpl);

  assert.deepEqual(result, { sent: true, remaining: 97, code: null, detail: "" });
  assert.equal(calls[0].url, ENDPOINT);
  assert.equal(calls[0].options.method, "POST");
  assert.equal(calls[0].options.headers.Authorization, `Bearer ${KEY}`);
  assert.match(calls[0].options.headers["User-Agent"], /^selfping-action\/\d+\.\d+\.\d+$/);
  assert.deepEqual(JSON.parse(calls[0].options.body), { message: "Deploy failed" });
});

test("reports no remaining count for a key without a monthly limit", async () => {
  const { fetchImpl } = answering(200, { ok: true, message: "SMS sent successfully", remaining: null });

  const result = await sendFromAction({ message: "hi", apiKey: KEY }, fetchImpl);

  assert.equal(result.sent, true);
  assert.equal(result.remaining, null);
});

test("a missing key sends nothing and explains forks", async () => {
  const { calls, fetchImpl } = answering(200, {});

  const result = await sendFromAction({ message: "hi", apiKey: "" }, fetchImpl);

  assert.equal(result.sent, false);
  assert.equal(result.code, "missing_key");
  assert.match(result.detail, /forks/);
  assert.equal(calls.length, 0);
});

test("an empty message sends nothing", async () => {
  const { calls, fetchImpl } = answering(200, {});

  const result = await sendFromAction({ message: "   ", apiKey: KEY }, fetchImpl);

  assert.equal(result.code, "missing_message");
  assert.equal(calls.length, 0);
});

test("an API error carries its code, message and hint", async () => {
  const { fetchImpl } = answering(429, {
    error: { code: "out_of_credits", message: "No texts left this month.", hint: "They refill on the 1st." },
  });

  const result = await sendFromAction({ message: "hi", apiKey: KEY }, fetchImpl);

  assert.deepEqual(result, {
    sent: false,
    remaining: null,
    code: "out_of_credits",
    detail: "No texts left this month. They refill on the 1st.",
  });
});

test("an error that is not JSON names the status", async () => {
  const { fetchImpl } = answering(502, "Bad gateway");

  const result = await sendFromAction({ message: "hi", apiKey: KEY }, fetchImpl);

  assert.equal(result.code, "http_502");
  assert.equal(result.detail, "SelfPing answered with status 502.");
});

test("a timeout and a network failure are reported, not thrown", async () => {
  const timeout = Object.assign(new Error("timed out"), { name: "TimeoutError" });
  const slow = await sendFromAction({ message: "hi", apiKey: KEY }, async () => {
    throw timeout;
  });
  const down = await sendFromAction({ message: "hi", apiKey: KEY }, async () => {
    throw new Error("getaddrinfo ENOTFOUND");
  });

  assert.equal(slow.code, "timeout");
  assert.match(slow.detail, /may still arrive/);
  assert.equal(down.code, "network_error");
  assert.match(down.detail, /ENOTFOUND/);
});

function runAction(env) {
  const output = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "selfping-action-")), "output");
  fs.writeFileSync(output, "");
  return new Promise((resolve) => {
    execFile(
      process.execPath,
      [path.join(__dirname, "..", "index.js")],
      { env: { PATH: process.env.PATH, GITHUB_OUTPUT: output, ...env } },
      (error, stdout) => {
        resolve({ code: error ? error.code : 0, stdout, output: fs.readFileSync(output, "utf8") });
      }
    );
  });
}

test("without a key the step warns, passes and sets outputs", async () => {
  const result = await runAction({ INPUT_MESSAGE: "hi", "INPUT_API-KEY": "", "INPUT_FAIL-ON-ERROR": "false" });

  assert.equal(result.code, 0);
  assert.match(result.stdout, /^::warning title=SelfPing text not sent::No API key/);
  assert.equal(result.output, "sent=false\nremaining=\nerror-code=missing_key\n");
});

test("fail-on-error turns a text that was not sent into a failed step", async () => {
  const result = await runAction({ INPUT_MESSAGE: "", "INPUT_API-KEY": "", "INPUT_FAIL-ON-ERROR": "true" });

  assert.equal(result.code, 1);
  assert.match(result.stdout, /^::error title=SelfPing text not sent::/);
});
