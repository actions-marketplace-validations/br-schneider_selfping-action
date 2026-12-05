"use strict";

const fs = require("node:fs");
const { sendFromAction } = require("./lib/send.js");

function escapeCommand(text) {
  return String(text).replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A");
}

function setOutput(name, value) {
  const file = process.env.GITHUB_OUTPUT;
  if (!file) return;
  fs.appendFileSync(file, `${name}=${String(value).replace(/[\r\n]+/g, " ")}\n`);
}

async function main() {
  const failOnError = (process.env["INPUT_FAIL-ON-ERROR"] || "").trim().toLowerCase() === "true";
  const result = await sendFromAction({
    message: process.env.INPUT_MESSAGE,
    apiKey: process.env["INPUT_API-KEY"],
  });

  setOutput("sent", result.sent);
  setOutput("remaining", result.remaining ?? "");
  setOutput("error-code", result.code ?? "");

  if (result.sent) {
    const left = result.remaining === null ? "" : ` ${result.remaining} left this month.`;
    process.stdout.write(`SelfPing accepted the text.${left}\n`);
    return;
  }

  const level = failOnError ? "error" : "warning";
  process.stdout.write(`::${level} title=SelfPing text not sent::${escapeCommand(result.detail)}\n`);
  if (failOnError) process.exitCode = 1;
}

main();
