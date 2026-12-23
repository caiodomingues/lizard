// One project as `check` and `export` read it: its GAME.bend, its registry, and the engine it names.
// Engine/Source/Programs/project/rules.bend decides; this file reads the files and asks it.
//
//   bend()            Bend's loader, for Bun; loads it into this process once
//   openProject(at)   the project (place.js), its registry written again. A Refused says, for a
//                     person, why it cannot be used
//
// Limits now:
// - The tools serve the engine they belong to. A project that names another version is refused, with
//   the folder whose tools it needs.

import { existsSync, readFileSync, realpathSync } from "node:fs";
import { join } from "node:path";
import { fileOf, packageFolder, projectFiles, ROOT } from "../layers";
import type { Place } from "../script/check";
import { isSample } from "./place.js";
import { said, writeRegistry } from "./registry.js";

export class Refused extends Error {}

export const BEND = join(ROOT, "..", "bend", "bend2", "main.ts");

export async function bend() {
  const plugin = (await import(BEND)).default;
  Bun.plugin(plugin);
  return plugin;
}

export const rulesOfProjects = async () => (await bend(), (await import("./rules.bend")).default);

// Every import of the engine by its package, in the project's own .bend files.
function engineImports(at: Place, name: string) {
  const found: { file: string; pack: string }[] = [];
  for (const file of projectFiles(at).filter((f) => !f.endsWith("_generated.bend"))) {
    for (const m of readFileSync(fileOf(file, at)!, "utf8").matchAll(/^[ \t]*import[ \t]+([^\s\/]+@[^\s\/]+)\//gm)) {
      if (m[1].startsWith(`${name}@`)) found.push({ file: file.replace(/^game\//, ""), pack: m[1] });
    }
  }
  return found;
}

// The project and its engine agree on the version, and these tools are that engine's.
async function agree(at: Place) {
  const Rules = await rulesOfProjects();
  const pin = join(at.dir, ".lizard-version");
  const given = at.prefix.replace(/\/$/, "");
  let named = Rules.named_none();
  for (const { file, pack } of engineImports(at, Rules.engine_package()).reverse()) named = Rules.named(file, pack, named);
  const no: string = Rules.version_refused(existsSync(pin) ? readFileSync(pin, "utf8") : "", given, named);
  if (no) throw new Refused(no);
  if (!given) return;
  const folder = packageFolder(given);
  if (!folder) throw new Refused(`${given} is not in the Bend library: set BEND_LIB to the folder of that release`);
  if (folder !== realpathSync(ROOT)) throw new Refused(`the project uses ${given}, and these tools are another engine's: run the ones in ${join(folder, "Engine", "Source", "Programs")}`);
}

export type Open = {
  slug: string;
  sample: boolean;
  game: any;       // GAME.bend, as Bend's loader gives it
  project: any;    // project_generated.bend
  scenes: string[];
};

const text = (e: unknown) => String((e as Error)?.message ?? e).trim();

export async function openProject(at: Place): Promise<Open> {
  const Rules = await rulesOfProjects();
  const sample = isSample(at);
  const file = join(at.dir, "GAME.bend");
  if (!sample && `${at.dir}/`.startsWith(`${realpathSync(ROOT)}/`)) throw new Refused(`${at.shown} is inside the engine: its own projects are the folders of Projects/`);
  if (!existsSync(file)) throw new Refused(`${at.shown} has no GAME.bend: a game says its name(), main() and camera() there (Engine/Docs/projects.md)`);
  await agree(at);
  const { problems } = await writeRegistry(at);
  if (problems.length) throw new Refused(`a script does not compile:\n${problems.map(said).join("\n")}`);
  const load = async (path: string) => {
    try { return (await import(path)).default; } catch (e) { throw new Refused(text(e)); }
  };
  const game = await load(file);
  const project = await load(join(at.dir, "project_generated.bend"));
  for (const def of ["name", "main"]) {
    if (typeof game[def] !== "function" || typeof game[def]() !== "string") throw new Refused(`${at.shown}/GAME.bend must have def ${def}() -> String`);
  }
  if (typeof game.camera !== "function") throw new Refused(`${at.shown}/GAME.bend must have def camera() -> Cam.Cam`);
  const noSlug: string = Rules.slug_refused(game.name());
  if (noSlug) throw new Refused(noSlug);
  const scenes: string[] = [];
  for (let l = project.scenes(); l.$ === "Con"; l = l.tail) scenes.push(l.head);
  const noMain: string = Rules.scene_refused(project.scenes(), game.name(), game.main());
  if (noMain) throw new Refused(`GAME.bend's main(): ${noMain}`);
  return { slug: sample ? at.name : Rules.slug(game.name()), sample, game, project, scenes };
}
