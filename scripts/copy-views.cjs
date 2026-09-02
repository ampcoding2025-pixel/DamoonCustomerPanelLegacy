"use strict";

const { cpSync, existsSync, rmSync } = require("fs");
const { join } = require("path");

const root = join(__dirname, "..");
const src = join(root, "src", "views");
const dest = join(root, "dist", "views");

if (!existsSync(src)) {
  console.error("src/views not found");
  process.exit(1);
}

if (existsSync(dest)) {
  rmSync(dest, { recursive: true, force: true });
}

cpSync(src, dest, { recursive: true });
console.log("Copied src/views -> dist/views");
