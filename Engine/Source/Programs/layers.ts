// The hands of LAYERS.bend: finds the repository's code files and the imports in them, and the
// files a build reaches from its entry. It decides nothing: LAYERS.bend says what each file is
// and whether an import may be.
// A file goes by the name LAYERS.bend knows it by: its path in the repository; for a project outside
// the engine (Engine/Source/Programs/project/place.js), game/<path>; for another Bend package,
// package/<name>/<path>. An import of the engine by its package is the engine's own path, so a game
// is held to the same rules whichever way it writes its imports.
//
// Limits now:
// - Imports are read as text: `import <path>.bend` and an effect's `import "./x.js"` in .bend;
//   `import ... from "x"`, `export ... from "x"`, `import "x"` and `import("x")` in JS and TS;
//   `src=` and `href=` in HTML. A path computed at run time is not seen.
// - In JS and TS a bare specifier resolves to node_modules/<package>/<rest>; node and Bun built-ins
//   ("node:fs", "bun") are not files and are left out.
// - A package that is not in the Bend library has a name and no file: Bend says it is missing.

import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, normalize, relative, resolve as absolute } from "node:path";

export const ROOT = join(import.meta.dir, "..", "..", "..");
const SKIP = new Set([".git", "node_modules", ".cache", "dist", ".export", "tothinkabout"]);
const CODE = /\.(bend|js|mjs|ts|html)$/;
const LIBRARY = absolute(process.env.BEND_LIB ?? join(homedir(), ".bend", "lib"));   // as ../bend/bend2/bend.ts finds it

type Project = { dir: string; prefix: string };
const real = (path: string) => existsSync(path) ? realpathSync(path) : path;
const HOME = real(ROOT);
const within = (path: string, dir: string) => {
  const inside = relative(dir, path).replaceAll("\\", "/");
  return inside === ".." || inside.startsWith("../") ? null : inside;
};

// The folder of a package in the Bend library, from what an import writes (<name>@<version> or
// 0x<hash>); null when it is not there.
export function packageFolder(name: string): string | null {
  const names = join(LIBRARY, "names", name);
  const hash = name.startsWith("0x") ? name : existsSync(names) ? readFileSync(names, "utf8").trim() : "";
  return hash && existsSync(join(LIBRARY, hash)) ? realpathSync(join(LIBRARY, hash)) : null;
}

const isOutside = (project: Project | null) => project !== null && within(project.dir, HOME) === null;

// The name of a file on disk, and the file of a name (null: a package that is not installed).
function nameOf(path: string, project: Project | null): string {
  const home = within(path, HOME);
  const inside = home === null && isOutside(project) ? within(path, project!.dir) : null;
  if (inside !== null) return inside.startsWith(".export/gen/") ? inside : `game/${inside}`;
  return home ?? relative(HOME, path).replaceAll("\\", "/");
}
export function fileOf(name: string, project: Project | null = null): string | null {
  if (name.startsWith("package/")) {
    const [, pack, ...rest] = name.split("/");
    const folder = packageFolder(pack);
    return folder && join(folder, ...rest);
  }
  if (isOutside(project)) {
    if (name.startsWith("game/")) return join(project!.dir, name.slice("game/".length));
    if (name.startsWith(".export/gen/")) return join(project!.dir, name);
  }
  return join(HOME, name);
}

// The name of what a .bend file imports by package: the engine's own path when the package is this engine.
function packaged(spec: string, project: Project | null): string {
  const [pack, ...rest] = normalize(spec).split("/");
  const engine = (project?.prefix && spec.startsWith(project.prefix)) || packageFolder(pack) === HOME;
  return engine ? rest.join("/") : `package/${[pack, ...rest].join("/")}`;
}

// LAYERS.bend, loaded through ../bend's plugin (the engine's Bend, see Engine/Docs/not-in-bend.txt).
export async function rules() {
  const plugin = (await import(join(ROOT, "..", "bend", "bend2", "main.ts"))).default;
  Bun.plugin(plugin);
  return (await import(join(ROOT, "LAYERS.bend"))).default;
}

export function codeFiles(dir = ROOT): string[] {
  return readdirSync(dir).sort().flatMap((n) => {
    if (SKIP.has(n) || n.startsWith(".checking")) return [];   // .checking-<pid>: the script checker's drafts
    const p = join(dir, n);
    return statSync(p).isDirectory() ? codeFiles(p) : CODE.test(n) ? [relative(ROOT, p)] : [];
  });
}

// A project's .bend files, by name. (Its folder may hold the engine's checkout: that is not the project's.)
export function projectFiles(project: Project): string[] {
  const own = isOutside(project) ? "game/" : "";
  return codeFiles(project.dir).filter((f) => f.endsWith(".bend")).map((f) => nameOf(join(ROOT, f), project)).filter((n) => n.startsWith(own)).sort();
}

const BUILTIN = /^(node:|bun$|bun:)/;
const NODE = new Set(["fs", "path", "os", "url", "child_process", "zlib", "crypto", "util", "stream", "events", "worker_threads"]);

function resolve(from: string, spec: string, project: Project | null): string | null {
  const file = fileOf(from, project)!;
  // Bend and Bun read a link's target, so in a project outside the engine a link is where it leads.
  const beside = (path: string) => { const to = absolute(dirname(file), path); return isOutside(project) ? real(to) : to; };
  if (from.endsWith(".bend") && spec.endsWith(".bend")) {
    // Bend's rule: a name@version or 0x<hash> is a package; every other path, "./" or not, starts at the file.
    if (/^(0x[0-9a-f]+|[^/]*@[^/]*)\//.test(spec)) return packaged(spec, project);
    const at = beside(spec);
    // A package's files name each other by path; they keep the package's name.
    const own = from.startsWith("package/") ? packageFolder(from.split("/")[1]) : null;
    const inside = own && within(at, own);
    return inside ? `package/${from.split("/")[1]}/${inside}` : nameOf(at, project);
  }
  if (BUILTIN.test(spec) || NODE.has(spec) || /^[a-z]+:\/\//.test(spec) || spec.startsWith("/") || spec.startsWith("#")) return null;
  return spec.startsWith(".") ? nameOf(beside(spec.split(/[?#]/)[0]), project) : `node_modules/${spec}${spec.includes("/") ? "" : "/"}`;
}

export function imports(file: string, project: Project | null = null): string[] {
  const raw = readFileSync(fileOf(file, project)!, "utf8");
  // JS and TS comments are dropped first, so an example in a comment is not an import.
  const src = /\.(js|mjs|ts)$/.test(file) ? raw.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1") : raw;
  const specs: string[] = [];
  const add = (re: RegExp) => { for (const m of src.matchAll(re)) specs.push(m[1]); };
  if (file.endsWith(".bend")) {
    add(/^[ \t]*import[ \t]+([^\s"]+\.bend)(?=\s|$)/gm);
    add(/^\s+import\s+"([^"]+)"/gm);
  } else if (file.endsWith(".html")) {
    add(/\ssrc=["']([^"']+)["']/g);
    add(/<link\b[^>]*\shref=["']([^"']+)["']/g);
  } else {
    add(/(?:^|[\s;])(?:import|export)\s[^'"`;]*?\sfrom\s*["']([^"']+)["']/gm);
    add(/(?:^|[\s;])import\s*["']([^"']+)["']/gm);
    add(/import\(\s*["']([^"']+)["']\s*\)/g);
  }
  return [...new Set(specs.map((s) => resolve(file, s, project)).filter((x): x is string => x !== null))];
}

// Every file a build reaches from its entries, following the imports of each code file.
export function closure(entries: string[], project: Project | null = null): string[] {
  const seen = new Set<string>();
  const todo = [...entries];
  while (todo.length) {
    const f = todo.pop()!;
    if (seen.has(f)) continue;
    seen.add(f);
    const path = CODE.test(f) ? fileOf(f, project) : null;
    if (path && existsSync(path) && statSync(path).isFile()) todo.push(...imports(f, project));
  }
  return [...seen].sort();
}
