// `check --project <dir>`: one project's own check. The engine it uses was proved when that version
// was made, so its laws, tests and files are not checked again.
//
// 1. The engine: the version the project's imports name, its .lizard-version and --engine agree, and
//    its scripts compile (Engine/Source/Programs/project/game.ts).
// 2. Layers: every import the project's files make is one a game may make (LAYERS.bend).
// 3. Types: the game export would build, and every .bend file it does not reach.
// 4. Laws: every PROOF.bend of the project. A LAWS.bend with no PROOF.bend beside it fails.
// 5. Scenes: every scene opens complete (each drawn actor's material has all its values).
//
// Limits now:
// - The engine's files a project reaches are type-checked with it: Bend checks a file with its imports.
// - A project has no numerical tests of its own yet: only its laws are run.

import { existsSync } from "node:fs";
import { join } from "node:path";
import { closure, fileOf, imports, projectFiles, ROOT, rules } from "../layers";
import type { Place } from "../script/check";
import { writeGame } from "../Export/web";
import { BEND, openProject, Refused } from "./game";

async function runBend(at: Place, file: string, ...flags: string[]) {
  const p = Bun.spawn(["bun", BEND, file, ...flags], { cwd: at.dir, stdout: "pipe", stderr: "pipe" });
  const [out, err] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text()]);
  return { ok: await p.exited === 0, said: `${out}${err}`.trim() };
}

export async function checkProject(at: Place, say = console.log): Promise<boolean> {
  const shown = (name: string) => name.replace(/^game\//, `${at.shown}/`);
  const step = (title: string) => say(`\n== ${title}`);
  const fail = (lines: string[]) => { console.error(lines.join("\n")); return false; };
  try {
    step("project");
    const L = await rules();
    const open = await openProject(at);
    const { name } = await writeGame(at, open, "", ".check");
    say(`${open.game.name()} (${open.slug}): ${open.scenes.length} scene${open.scenes.length === 1 ? "" : "s"}, its scripts compile`);

    step("layers");
    const own = projectFiles(at);
    const mine = (name: string) => name.startsWith(open.sample ? `${at.shown}/` : "game/");
    const reached = closure([...own, `${name}game.bend`], at);
    const blocked: string[] = [];
    let edges = 0;
    for (const from of reached.filter((f) => /\.(bend|js|mjs|ts)$/.test(f) && existsSync(fileOf(f, at) ?? ""))) {
      for (const to of imports(from, at)) {
        if (!mine(from) && !mine(to) && !from.startsWith("package/")) continue;
        edges++;
        const v: string = L.verdict(from, to);
        if (v.startsWith("blocked")) blocked.push(`${shown(from)} imports ${shown(to)}: ${v.slice("blocked: ".length)}`);
      }
    }
    if (blocked.length) return fail(blocked);
    say(`${own.length} files, ${edges} imports, every one allowed`);

    step("types");
    const built = new Set(closure([`${name}game.bend`], at));
    const alone = own.filter((f) => !built.has(f) && !/(^|\/)(LAWS|PROOF)\.bend$/.test(f));
    for (const f of [`${name}game.bend`, ...alone]) {
      const r = await runBend(at, fileOf(f, at)!, "--check-only");
      if (!r.ok) return fail([`${shown(f)} does not compile:`, r.said]);
    }
    say(`the game and ${alone.length} file${alone.length === 1 ? "" : "s"} it does not reach compile`);

    step("laws");
    const unproved = own.filter((f) => /(^|\/)LAWS\.bend$/.test(f) && !own.includes(f.replace(/LAWS\.bend$/, "PROOF.bend")));
    if (unproved.length) return fail(unproved.map((f) => `${shown(f)} has no PROOF.bend beside it: its laws are not proved`));
    for (const f of own.filter((f) => /(^|\/)PROOF\.bend$/.test(f))) {
      const r = await runBend(at, fileOf(f, at)!);
      if (!r.ok) return fail([`${shown(f)}:`, r.said]);
      say(`${shown(f)}: ALL PROOFS CHECK`);
    }

    step("scenes");
    const Scene = (await import(join(ROOT, "Engine/Source/Runtime/Engine/Scene/scene.bend"))).default;
    const incomplete = open.scenes.filter((s) => !Scene.complete(open.project.opened(s)));
    if (incomplete.length) return fail(incomplete.map((s) => `${at.shown}/scenes/${s}.bend: a drawn actor's material has no value for one of its parameters`));
    say(`${open.scenes.join(", ")}: complete`);
    say("\nTHE PROJECT'S CHECKS PASS");
    return true;
  } catch (e) {
    if (!(e instanceof Refused)) throw e;
    return fail([e.message]);
  }
}
