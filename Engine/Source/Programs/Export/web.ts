// export's hands for the web: it measures, generates, bundles, hashes and writes. Every decision
// (what a game takes, the text of each generated file, what each built file is, whether the
// build ships, the manifest, the serve headers) is Engine/Source/Programs/Export/files.bend's, through the Bend loader
// of ../bend (the engine's Bend, see Engine/Docs/not-in-bend.txt).
//
// Limits now:
// - Bundling is Bun.build on the generated page with ../bend's loader, as `bend <page> -o <dir>`
//   does, plus the names files.bend gives (_/ and a/). A page with an inline module script is
//   not supported: the generated page has none.
// - A sample is built only when `bun run check` passes in full (several minutes); a project outside
//   the engine when its own check does (Engine/Source/Programs/project/check.ts).
// - The build is made in <folder>/.stage-<pid> and moved into place, game.json last: a folder without
//   game.json is not a game. A crash leaves the stage behind; the next build there clears it.

import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { closure, imports } from "../layers";
import { bend, BEND, openProject, Refused, rulesOfProjects, type Open } from "../project/game";
import { isSample, sample } from "../project/place.js";
import { projectShaders } from "../shaders/catalog.js";
import type { Place } from "../script/check";

export const ROOT = join(import.meta.dir, "..", "..", "..", "..");

const files = async () => (await bend(), (await import("./files.bend")).default);

type Bend = Awaited<ReturnType<typeof files>>;

const list = (l: { $: string; head?: any; tail?: any }) => {
  const out: any[] = [];
  for (let x = l; x.$ === "Con"; x = x.tail) out.push(x.head);
  return out;
};

const sha256 = (b: Uint8Array | string) => new Bun.CryptoHasher("sha256").update(b).digest("hex");

async function sh(cmd: string[], cwd = ROOT) {
  const p = Bun.spawn(cmd, { cwd, stdout: "pipe", stderr: "pipe" });
  const [out, err] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text()]);
  return { code: await p.exited, out, err };
}

// What the build machine has: the version ../bend says it is, whether its loader has the module tree
// shaking, and the shader tools.
function toolchain(F: Bend) {
  const read = (path: string) => existsSync(path) ? readFileSync(path, "utf8") : "";
  const version = /^const VERSION = "([^"]+)";$/m.exec(read(BEND))?.[1] ?? "unknown";
  const treeshake = read(join(BEND, "..", "comp.ts")).includes('&& !k.includes(":")');
  return F.tools(version, treeshake, Bun.which("dxc") !== null, Bun.which("spirv-cross") !== null);
}

function walk(dir: string, base = dir): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p, base) : [relative(base, p)];
  }).sort();
}

const samples = () => readdirSync(join(ROOT, "Projects")).filter((d) => existsSync(join(ROOT, "Projects", d, "GAME.bend"))).sort();

export function sampleNamed(slug: string): Place {
  if (!samples().includes(slug)) throw new Refused(`no game named "${slug}": the games are the folders of Projects/ with a GAME.bend (${samples().join(", ")})`);
  return sample(slug);
}

// Where a project's generated files and builds go: the engine's folder for a sample, its own otherwise.
const base = (at: Place) => isSample(at) ? realpathSync(ROOT) : at.dir;
const upTo = (from: string, to: string) => `${relative(from, to).replaceAll("\\", "/")}/`;

// The game's Bend (.export/gen/<slug>/game.bend), written for one scene ("" is the main one). `apart`
// ends the folder's name: the project's check writes its own, as it runs while a build waits for it.
export async function writeGame(at: Place, open: Open, scene = "", apart = "") {
  const F = await files(), Rules = await rulesOfProjects();
  const opens: string = Rules.scene_to_open(scene, open.game.main());
  const no: string = Rules.scene_refused(open.project.scenes(), open.game.name(), opens);
  if (no) throw new Refused(no);
  const name = `${F.gen_dir(open.slug)}${apart}/`, gen = join(base(at), name);
  const engine = upTo(gen, realpathSync(ROOT));
  const G = F.game(open.slug, open.game.name(), opens, open.project.opened(opens), at.prefix || engine, engine, upTo(gen, at.dir));
  rmSync(gen, { recursive: true, force: true });
  mkdirSync(gen, { recursive: true });
  await Bun.write(join(gen, "game.bend"), F.game_module(G));
  return { F, G, gen, name };
}

// The project's check, as a command of its own: what this process has loaded is not checked again.
function check(at: Place) {
  const sampled = isSample(at);
  const cmd = sampled ? ["bun", "run", "check"]
    : ["bun", join(ROOT, "Engine", "Source", "Programs", "check.ts"), "--project", at.dir, ...(at.prefix ? ["--engine", at.prefix] : [])];
  return { said: sampled ? "bun run check" : "the project's check", done: sh(cmd) };
}

// A folder a build may be written into: a new or empty one, or one that holds a build.
function takes(folder: string, at: Place) {
  if (!existsSync(folder)) return;
  if (!statSync(folder).isDirectory()) throw new Refused(`--out is a file: ${folder}`);
  const real = realpathSync(folder);
  const holds = readdirSync(folder).filter((n) => !n.startsWith(".stage-"));
  if ((holds.length && !holds.includes("game.json")) || `${at.dir}/`.startsWith(`${real}/`) || `${realpathSync(ROOT)}/`.startsWith(`${real}/`)) {
    throw new Refused(`${folder} is not empty and is not a build: --out takes a new folder, an empty one, or a build to replace`);
  }
}

const builds = (F: Bend, at: Place, slug: string, out: string) => out ? resolve(out) : join(base(at), F.folder(slug));
const shown = (path: string) => { const inside = relative(ROOT, path); return inside.startsWith("..") ? path : inside; };

// Builds one project into `out` (.export/web/<slug> without one).
export async function exportWeb(at: Place, { say = console.log, scene = "", out = "" } = {}): Promise<{ ok: boolean; folder?: string; build?: string }> {
  const open = await openProject(at);
  const { F, G, gen, name } = await writeGame(at, open, scene);
  const folder = builds(F, at, open.slug, out);
  takes(folder, at);

  const { said, done } = check(at);
  say(`checking (${said})...`);
  const checked = await done;
  if (checked.code !== 0) {
    say(`${checked.out}${checked.err}`.trim().split("\n").slice(-40).join("\n"));
    say(F.reasons_text(F.unchecked()).trimEnd());
    return { ok: false };
  }

  await Bun.write(join(gen, "entry.js"), F.entry_js(G));
  await Bun.write(join(gen, "index.html"), F.index_html(G));
  const wanted = new Set(list(F.shaders(G)));
  const { assets, diagnostics } = projectShaders(at);
  await Bun.write(join(gen, "shaders.json"), JSON.stringify({
    assets: assets.filter((a: any) => wanted.has(a.id)),
    diagnostics: diagnostics.filter((d: any) => wanted.has(d.id)),
  }, null, 2));

  // Bundle into a stage folder.
  mkdirSync(folder, { recursive: true });
  for (const n of readdirSync(folder)) if (n.startsWith(".stage-")) rmSync(join(folder, n), { recursive: true });
  const stage = join(folder, `.stage-${process.pid}`);
  const site = join(stage, "site");
  say("bundling...");
  try {
    await Bun.build({
      entrypoints: [join(gen, "index.html")],
      outdir: site,
      target: "browser",
      minify: true,
      naming: { entry: "[name].[ext]", chunk: F.code_naming(), asset: F.asset_naming() },
      // Asset URLs are used by fetch and <img>, which resolve them against the page, not the
      // chunk in _/: without this they come out as "../a/…" and break when the game is served
      // below the root of its host.
      publicPath: F.public_path(),
      plugins: [await bend()],
      throw: true,
    });
  } catch (e) {
    rmSync(stage, { recursive: true, force: true });
    say(`bundling failed:\n${e instanceof AggregateError ? e.errors.join("\n") : e}`);
    return { ok: false };
  }
  await Bun.write(join(site, "credits.html"), F.credits_html(G));

  // Measure every file, then let Bend decide.
  let entries = F.entries_none();
  for (const path of walk(site).reverse()) {
    const bytes = new Uint8Array(await Bun.file(join(site, path)).arrayBuffer());
    entries = F.entry(path, bytes.length, Bun.gzipSync(bytes, { level: 9 }).length, sha256(bytes), entries);
  }
  // What the build reaches from its page, and the generated game's own imports: LAYERS.bend,
  // through files.bend, refuses a file that may not ship or an import a game may not make.
  const reached = closure([`${name}index.html`], at);
  let reachedList = F.paths_none(), froms = F.paths_none(), tos = F.paths_none();
  for (const p of [...reached].reverse()) reachedList = F.path(p, reachedList);
  for (const f of reached.filter((p) => p.startsWith(name) && /\.(bend|js|html)$/.test(p)))
    for (const t of imports(f, at)) { froms = F.path(f, froms); tos = F.path(t, tos); }
  const outcome = F.release(true, G, entries, existsSync(join(site, "credits.html")), toolchain(F), reachedList, froms, tos);
  if (!F.shipped(outcome)) {
    rmSync(stage, { recursive: true, force: true });
    say(F.reasons_text(outcome).trimEnd());
    return { ok: false };
  }

  const build = sha256(F.id_text(outcome)).slice(0, 12);
  await Bun.write(join(stage, "game.json"), F.json(outcome, build));
  rmSync(join(folder, "game.json"), { force: true });
  rmSync(join(folder, "site"), { recursive: true, force: true });
  renameSync(site, join(folder, "site"));
  renameSync(join(stage, "game.json"), join(folder, "game.json"));
  rmSync(stage, { recursive: true });
  const m = await Bun.file(join(folder, "game.json")).json();
  say(`${shown(folder)}  build ${build}`);
  say(`  code ${m.load.code} bytes, assets ${m.load.assets} bytes on the wire; ${m.entries.length} files`);
  say(`  credits: ${m.credits.map((c: any) => c.title).join(", ") || "none"}`);
  return { ok: true, folder, build };
}

// The built folder on localhost, with the headers Bend gives each file. Files Bend says travel
// gzipped are sent gzipped to a browser that accepts it.
export async function serve(at: Place | null, out = "", port = 3200, say = console.log) {
  const F = await files();
  const slug = out ? "" : isSample(at!) ? at!.name : (await openProject(at!)).slug;
  const folder = builds(F, at!, slug, out);
  const site = join(folder, "site");
  if (!existsSync(join(folder, "game.json"))) {
    say(`no build in ${shown(folder)} yet: run bun run export web`);
    return null;
  }
  const server = Bun.serve({
    port,
    async fetch(req) {
      const url = new URL(req.url);
      const path = url.pathname === "/" ? "index.html" : decodeURIComponent(url.pathname.slice(1));
      const file = Bun.file(join(site, path));
      if (path.includes("..") || !(await file.exists())) return new Response("not found", { status: 404 });
      const headers: Record<string, string> = { "Content-Type": F.content_type(path), "Cache-Control": F.cache_control(path) };
      const body = new Uint8Array(await file.arrayBuffer());
      if (F.compresses(path) && (req.headers.get("accept-encoding") ?? "").includes("gzip")) {
        headers["Content-Encoding"] = "gzip";
        return new Response(Bun.gzipSync(body), { headers });
      }
      return new Response(body, { headers });
    },
  });
  say(`serving ${shown(site)} at http://localhost:${server.port}/`);
  return server;
}
