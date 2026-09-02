"use strict";

const { build } = require("esbuild");
const { mkdirSync } = require("fs");
const { join } = require("path");

const root = join(__dirname, "..");
const outdir = join(root, "dist");

mkdirSync(outdir, { recursive: true });

build({
  entryPoints: [join(root, "src", "server.ts")],
  outfile: join(outdir, "server.js"),
  bundle: true,
  platform: "node",
  target: "node18",
  format: "cjs",
  packages: "external",
  minify: true,
  legalComments: "none",
  sourcemap: false,
  alias: {
    "@": join(root, "src"),
  },
  logLevel: "info",
}).catch((err) => {
  console.error(err);
  process.exit(1);
});
