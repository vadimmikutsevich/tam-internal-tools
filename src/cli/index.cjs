#!/usr/bin/env node
require("dotenv").config({ quiet: true });

const { parseOptions } = require("./options.cjs");
const { loadConfig } = require("../config/load-config.cjs");
const { configureTransport } = require("../clients/transport.cjs");

const { createContext } = require("../workflows/context.cjs");
const { runWorkflow } = require("../workflows/run.cjs");

async function main() {
  const config = loadConfig(parseOptions());
  configureTransport();
  const controller = new AbortController();
  const stop = () => controller.abort();
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);

  try {
    const context = createContext(config, { log: (message) => console.log(message) });
    const result = await runWorkflow({ ...context, signal: controller.signal });
    if (result.unresolved?.length) process.exitCode = 2;
    if (config.mode === "export")
      console.log("[info] HTML сохранён локально. Страница BookStack не создавалась.");
  } finally {
    process.removeListener("SIGINT", stop);
    process.removeListener("SIGTERM", stop);
  }
}

main().catch((error) => {
  console.error(`[error] ${error.message || error}`);
  process.exitCode = error.name === "AbortError" ? 130 : 1;
});
