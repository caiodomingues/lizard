// Where a project is, and how its files name the engine's. The generators (registry.js, files.js,
// Engine/Source/Programs/shaders/catalog.js) and the script checker (Engine/Source/Programs/script/check.ts) ask it.
//
//   place(dir, prefix)       a project in any folder. prefix is what its files write before an engine
//                            path: "lizard-engine@0.0.1.0/" for a package of the engine, or "" for
//                            this checkout, reached by a relative path
//   sample(folder)           one of the engine's own projects, Projects/<folder>
//   engineImport(p, inside, path)   how a file in the project's folder `inside` ("" is the project's
//                            root, "scripts" one below) imports the engine's file `path`
//   given(args)              the place a command line names: --project <dir> [--engine <prefix>], or
//                            null without --project; rest holds the other arguments
//
// Limits now:
// - A package prefix is written as given: that the package exists, and is the engine these tools
//   belong to, is found by Bend when it reads the imports.
// - With no prefix, every folder between the project and the engine must have a name Bend takes in an
//   import (a letter or _, then letters, digits, _ and -).

import { existsSync, realpathSync } from "node:fs";
import { basename, join, relative, resolve, sep } from "node:path";
import { ROOT } from "../layers";

const slashes = (p) => p.split(sep).join("/");

// The folder is its real path: Bend resolves links before it names a module, so a relative import
// counted from a link would be wrong. shown is how a message names the project.
export function place(dir, prefix = "") {
  const at = existsSync(dir) ? realpathSync(dir) : resolve(dir);
  const inside = slashes(relative(realpathSync(ROOT), at));
  return { dir: at, prefix, name: basename(at), shown: inside.startsWith("..") ? basename(at) : inside };
}

export const sample = (folder) => place(join(ROOT, "Projects", folder));

export function engineImport(p, inside, path) {
  return p.prefix ? p.prefix + path : slashes(relative(join(p.dir, inside), join(realpathSync(ROOT), path)));
}

export function given(args) {
  const rest = [], named = {};
  for (let i = 0; i < args.length; i++) {
    if (args[i] !== "--project" && args[i] !== "--engine") { rest.push(args[i]); continue; }
    if (!args[i + 1] || args[i + 1].startsWith("--")) throw new Error(`${args[i]} needs a value`);
    named[args[i]] = args[++i];
  }
  const dir = named["--project"], prefix = named["--engine"] ?? "";
  if (!dir && prefix) throw new Error("--engine goes with --project <dir>");
  if (dir && !existsSync(dir)) throw new Error(`no such folder: ${dir}`);
  if (prefix && !prefix.endsWith("/")) throw new Error(`--engine is what goes before an engine path, so it ends in "/": ${prefix}/`);
  return { place: dir ? place(dir, prefix) : null, rest };
}
