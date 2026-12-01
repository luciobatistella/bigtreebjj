"use strict";

const { existsSync } = require("node:fs");
const { homedir } = require("node:os");
const { dirname, join, resolve } = require("node:path");

// Hostinger's managed Node.js runtime looks for a concrete server entry file.
// Keep the production orchestration in its ES module and expose this conventional
// CommonJS entry at the repository root for reliable platform detection.
if (!process.env.DATABASE_URL) {
  // The app root moves between Hostinger layouts (domains/<site>/nodejs, then
  // domains/<site>/hbuilds/versions/<id>/nodejs), so look for the private file
  // in the home directory and in every ancestor of the app root.
  const candidates = [homedir()];
  for (let dir = resolve(process.env.LSNODE_ROOT || __dirname); ; dir = dirname(dir)) {
    candidates.push(dir);
    if (dirname(dir) === dir) break;
  }
  const privateEnvironmentFile = candidates
    .map((dir) => join(dir, ".config", "bigtreebjj", "production.env"))
    .find((file) => existsSync(file));
  if (privateEnvironmentFile) {
    process.loadEnvFile(privateEnvironmentFile);
    console.log("[startup] Loaded the private Hostinger runtime environment.");
  }
}

import("./scripts/start-hostinger.mjs").catch((error) => {
  console.error("[startup] Failed to initialize the application:", error);
  process.exitCode = 1;
});
