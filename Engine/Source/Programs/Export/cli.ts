// `bun run export web <game>`     builds one of the engine's projects into .export/web/<game>/
// `bun run export serve <game>`   plays that folder at http://localhost:3200/
//
//   --project <dir> [--engine <prefix>]   a project in any folder, in place of <game>; its build goes
//                                         to .export/web/<slug>/ in the project (Engine/Docs/projects.md)
//   --out <dir>                           the folder of the build, in place of that one
//   --scene <name>                        the scene to open, in place of the main one (web)
//   --port <n>                            (serve)
//
// Limits now:
// - Web only.

import { exportWeb, sampleNamed, serve } from "./web";
import { Refused } from "../project/game";
import { given, valued } from "../project/place.js";

const USAGE = `usage: bun run export web <game> [--scene <name>] [--out <dir>]
       bun run export web --project <dir> [--engine <prefix>] [--scene <name>] [--out <dir>]
       bun run export serve <game> | --project <dir> [--engine <prefix>] | --out <dir> [--port 3200]`;

async function main(args: string[]): Promise<number | null> {
  const { place, rest } = given(args);
  const scene = valued(rest, "--scene"), out = valued(rest, "--out"), port = valued(rest, "--port");
  const [cmd, slug, ...more] = rest;
  const named = Number(!!slug) + Number(!!place);
  if (more.length || slug?.startsWith("--")) throw new Refused(USAGE);
  if (cmd === "web" && named === 1 && !port) return (await exportWeb(place ?? sampleNamed(slug), { scene, out })).ok ? 0 : 1;
  if (cmd === "serve" && !scene && (named === 1 || (named === 0 && out))) {
    return (await serve(place ?? (slug ? sampleNamed(slug) : null), out, Number(port) || 3200)) ? null : 1;
  }
  throw new Refused(USAGE);
}

try {
  const code = await main(Bun.argv.slice(2));
  if (code !== null) process.exit(code);
} catch (e) {
  console.error(e instanceof Refused ? e.message : e);
  process.exit(1);
}
