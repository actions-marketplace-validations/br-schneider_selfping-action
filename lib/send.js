"use strict";

const ENDPOINT = "https://www.selfping.com/api/sms";
const TIMEOUT_MS = 15000;
const VERSION = require("../package.json").version;

function notSent(code, detail) {
  return { sent: false, remaining: null, code, detail };
}

async function sendFromAction({ message, apiKey }, fetchImpl = fetch) {
  const text = typeof message === "string" ? message.trim() : "";
  const key = typeof apiKey === "string" ? apiKey.trim() : "";

  if (!key) {
    return notSent(
      "missing_key",
      "No API key. Add your key as a repository secret named SELFPING_API_KEY and pass it as api-key. Secrets are not available to workflows triggered from forks."
    );
  }
  if (!text) return notSent("missing_message", "The message input is empty.");

  let response;
  let raw;
  try {
    response = await fetchImpl(ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": `selfping-action/${VERSION}`,
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({ message: text }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    raw = await response.text();
  } catch (err) {
    if (err?.name === "TimeoutError" || err?.name === "AbortError") {
      return notSent(
        "timeout",
        `SelfPing did not answer within ${TIMEOUT_MS / 1000}s. The text may still arrive.`
      );
    }
    return notSent("network_error", `Could not reach SelfPing: ${err?.message ?? String(err)}`);
  }

  let body = null;
  try {
    body = JSON.parse(raw);
  } catch {}

  if (!response.ok) {
    const error = body?.error;
    const detail = [error?.message || `SelfPing answered with status ${response.status}.`, error?.hint]
      .filter(Boolean)
      .join(" ");
    return notSent(error?.code || `http_${response.status}`, detail);
  }

  return {
    sent: true,
    remaining: Number.isInteger(body?.remaining) ? body.remaining : null,
    code: null,
    detail: "",
  };
}

module.exports = { sendFromAction, ENDPOINT };
