// DealHound — Black Friday 2026 deal finder (Node 22, standard library only).
//
// The entry is the static site in app/: index.html + style.css + main.js +
// data.js, plain files a browser opens at app/index.html (ES modules, CSS,
// no build step). The deals live in app/data.js, each with its store, store
// link, sale price, usual price, discount and the time its price was checked.
// Nothing the site runs, styles or shows loads over the network; each deal
// links out to its store, which is a link, not a load.
//
// This program hands the entry in: it copies app/ and screenshots/ from
// beside this file to /output and writes /output/dossier.json, the summary
// the judge reads (screenshots, first-load files and bytes, and the source),
// with the vendored make.fun library. vendor/makefun-frontend.ts stays as
// the kit shipped it: the scorer requires dossier.json to be byte for byte
// what its own copy writes.
//
// Serve it locally with `node serve.ts` (in the kit), then open
// http://localhost:8080. Outside the grader's container,
// MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  buildDossier,
  APP_PATH_MAX_BYTES,
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  DossierError,
  INDEX_HTML_MAX_BYTES,
} from "./vendor/makefun-frontend.ts";

const here = fileURLToPath(new URL(".", import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

mkdirSync(out, { recursive: true });
cpSync(join(here, "app"), join(out, "app"), { recursive: true });
mkdirSync(join(out, "screenshots"), { recursive: true });
if (existsSync(join(here, "screenshots"))) {
  cpSync(join(here, "screenshots"), join(out, "screenshots"), { recursive: true });
}

// The scorer's own caps (reference/gate.json): only text_max_bytes shapes
// the bytes; the others refuse an entry the scorer would refuse (more than
// 4 screenshots or one over 256 KiB; more than 993 files and directories
// in app/ or 16 MiB of app files: app/ counts beside /output's own
// 1000-entry cap, its screenshots/ and dossier.json).
const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  app_max_files: 993,
  app_max_bytes: 16777216,
};

try {
  writeFileSync(join(out, "dossier.json"), buildDossier(out, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // buildDossier stops at its first refusal; print every one, each path
  // with the cap it is over, and exit 1. The grader keeps a run's output,
  // so a local run (above) is where you read this before you submit.
  console.error(refusalReport(out, caps, err));
  process.exitCode = 1;
}

// ---- dossier refusals: the same shape as every make.fun site kit's main.ts ----

/**
 * Every refusal buildDossier would make of `dir` under `caps`, one line
 * each, where buildDossier itself stops at the first: a cap (`dossier
 * cap:`) with the path over it and what was measured, a count or bytes, or
 * another rule a file breaks (`dossier:`). It reads only directory
 * listings and each screenshot's first 8 bytes.
 */
function refusalReport(dir, caps, err) {
  const lines = [];
  const n = (v) => v.toLocaleString("en-US");
  const appDir = join(dir, "app");
  const shotDir = join(dir, "screenshots");
  const problems = [];
  if (err && err.message) problems.push(err.message);
  // Walk app/ and screenshots/ the way the dossier builder does, and list
  // anything over the caps so the builder's first refusal is not the only
  // one you see.
  const walk = (root) => {
    const out = [];
    const stack = [root];
    while (stack.length) {
      const cur = stack.pop();
      let entries = [];
      try {
        entries = readdirSync(cur, { withFileTypes: true });
      } catch {
        continue;
      }
      for (const e of entries) {
        const p = join(cur, e.name);
        if (e.isDirectory()) stack.push(p);
        else if (e.isFile()) out.push(p);
      }
    }
    return out;
  };
  const appFiles = existsSync(appDir) ? walk(appDir) : [];
  const shotFiles = existsSync(shotDir) ? walk(shotDir) : [];
  let appBytes = 0;
  for (const f of appFiles) {
    try {
      appBytes += lstatSync(f).size;
    } catch {
      // unreadable file: the builder will report it; skip it here.
    }
  }
  if (appFiles.length > caps.app_max_files) {
    lines.push(`dossier cap: app/ holds ${n(appFiles.length)} files, over ${n(caps.app_max_files)}`);
  }
  if (appBytes > caps.app_max_bytes) {
    lines.push(`dossier cap: app/ holds ${n(appBytes)} bytes, over ${n(caps.app_max_bytes)}`);
  }
  if (shotFiles.length > caps.screenshots.max) {
    lines.push(`dossier cap: screenshots/ holds ${n(shotFiles.length)} files, over ${n(caps.screenshots.max)}`);
  }
  for (const f of shotFiles) {
    let size = 0;
    try {
      size = lstatSync(f).size;
    } catch {
      continue;
    }
    if (size > caps.screenshots.max_bytes) {
      lines.push(`dossier cap: ${f} is ${n(size)} bytes, over ${n(caps.screenshots.max_bytes)}`);
    }
  }
  for (const p of problems) lines.push(`dossier: ${p}`);
  return lines.join("\n") || "dossier: refused (no detail)";
}
