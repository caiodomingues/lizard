// Checks a script's text with Bend's own checker, and says where the first error is.
//
// A project has two kinds of script (Engine/Source/Programs/project/registry.js):
//   scripts/<Name>.bend   a script attached to actors (Engine/Source/Runtime/Scripting/game_object.bend): its State, initial(),
//                         runs(), and the functions of its lifecycle that it defines, as
//                         start(game_object, script, s) and update(game_object, script, s, dt)
//   systems/<Name>.bend   a system over the whole scene: start(s) and update(s, dt)
//
// A script is checked as the engine will use it. Its text goes to a draft beside a probe, and the
// probe is checked: the probe imports the draft and calls it the way the project's registry does,
// with the very code the registry writes (Engine/Source/Programs/script/shape.js). So a script that type-checks
// but does not keep its shape fails here, before the registry would fail to compile. The checker is
// Bend's (../bend/bend2/bend.ts: book_load, then book_valid, as `bend <file> --check-only` does). It
// is called in this process, not run as a command, because its error keeps the exact span
// (Err.spn: the file's text, its namespace, and the offsets where the error begins and ends), which
// the command only prints as text with no file name.
//
// The draft and the probe go in a unique .checking-*/ folder of the project at the depth
// of scripts/. Every relative import of the script (../../../Engine/Source/Runtime/..., ../messages.bend,
// ../messages_generated.bend) resolves there as it does from scripts/. A name starting with "." is
// not the project's: the registry, the Project window's list, the dev server's watcher and git leave
// it out, as Unity ignores hidden files and folders.
//
//   checkScript(project, name, text, kind)  the first problem, or null when the text checks;
//                                           project is a folder of Projects/, or a project anywhere
//                                           (Engine/Source/Programs/project/place.js); kind is
//                                           "scripts" (attached, the default) or "systems"
//   checkSaved(project, name, kind)         the same, for the file on disk
//
// A problem is { kind, line, col, len, text, where }:
//   kind    what sort of error it is, from where Bend stopped (Engine/Source/Runtime/Scripting/problem.bend names
//           each): "syntax" (reading the text), "import" (an import line, or the file it names),
//           "type" (checking the code), "shape" (a def the engine calls is missing, or is not what
//           it calls, or a field is of a kind it cannot keep), "unfinished" (a ? hole left)
//   line, col   counted from 1 (0: no place); len is how many characters to mark on that line (at
//           least 1, never past its end, as Bend's own underline does)
//   text    what is wrong, in one line: Bend's "expected ..., found ..." with the script's own
//           names (S.Scene, not the module's path), without the list of the names in scope
//   where   "" when the error is in the script, or the path of the module it is in: in the
//           repository, in the project, or in its package
//
// Limits now:
// - Bend stops at its first error, so there is one problem at a time (Godot lists them all).
// - A column counts UTF-16 units, as JavaScript strings do: on a line with a character past
//   U+FFFF before the error, the mark is one place off per such character.
// - A script that imports another script of its folder (./Other.bend) cannot be checked: the
//   draft's folder has no other scripts.
// - Each thread runs one check at a time. The editor and the build worker use separate drafts.

import { mkdirSync, mkdtempSync, rmSync, writeFileSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { ROOT } from "../layers";
import { engineImport, given, sample } from "../project/place.js";
import { fieldsOf, hooksOf, stateCode } from "./shape.js";

export type Kind = "syntax" | "import" | "type" | "shape" | "unfinished";
export type Problem = { kind: Kind; line: number; col: number; len: number; text: string; where: string };
export type Folder = "scripts" | "systems";
export type Place = { dir: string; prefix: string; name: string; shown: string };

const Bend = await import(join(ROOT, "..", "bend", "bend2", "bend.ts"));

// Before component scripts, Create > Script put whole-scene systems in scripts/.
// Determine the old contract from its declared return type; the compiler checks the full ABI.
export function scriptContract(dir: Folder, text: string): Folder {
  const source = text.replace(/^\s*#.*$/gm, "");
  if (dir === "systems" || /^def[ \t]+(?:start|update)\s*\([^)]*\)\s*->\s*\w+\.Scene\s*:/m.test(source)) {
    return "systems";
  }
  return "scripts";
}

// What the engine calls, def by def, as the probes call it.
const SHAPE: Record<string, string> = {
  "systems.start": "def start(+s: S.Scene) -> S.Scene",
  "systems.update": "def update(+s: S.Scene, +dt: F32) -> S.Scene",
  "scripts.awake": "def awake(+game_object: GameObject.GameObject, +script: Script.Script, +s: State) -> GameObject.GameObject & Script.Script & State",
  "scripts.on_create": "def on_create(+s: State) -> State",
  "scripts.on_enable": "def on_enable(+game_object: GameObject.GameObject, +script: Script.Script, +s: State) -> GameObject.GameObject & Script.Script & State",
  "scripts.on_disable": "def on_disable(+game_object: GameObject.GameObject, +script: Script.Script, +s: State) -> GameObject.GameObject & Script.Script & State",
  "scripts.fixed_update": "def fixed_update(+game_object: GameObject.GameObject, +script: Script.Script, +s: State, +dt: F32) -> GameObject.GameObject & Script.Script & State",
  "scripts.late_update": "def late_update(+game_object: GameObject.GameObject, +script: Script.Script, +s: State, +dt: F32) -> GameObject.GameObject & Script.Script & State",
  "scripts.ticks": "def ticks() -> List<&2, Tick.Function>",
  "scripts.on_destroy": "def on_destroy(+game_object: GameObject.GameObject, +script: Script.Script, +s: State, +why: Life.Reason) -> GameObject.GameObject & Script.Script & State",
  "scripts.on_validate": "def on_validate(+s: State, +field: String) -> State",
  "scripts.start": "def start(+game_object: GameObject.GameObject, +script: Script.Script, +s: State) -> GameObject.GameObject & Script.Script & State",
  "scripts.update": "def update(+game_object: GameObject.GameObject, +script: Script.Script, +s: State, +dt: F32) -> GameObject.GameObject & Script.Script & State",
  "scripts.initial": "def initial() -> State",
  "scripts.runs": "def runs() -> Script.Runs",
  "scripts.State": "type State is Data: with State{...} on the next line",
};

// How a file at the depth of scripts/ imports a file of the engine.
type Engine = (path: string) => string;

// The probe for a system.
function systemProbe(name: string, engine: Engine): string {
  return [
    "import Base",
    `import ${engine("Engine/Source/Runtime/Engine/Scene/scene.bend")} as S`,
    `import ./${name}.bend as Script`,
    "",
    "def Probe.start(+s: S.Scene) -> S.Scene:",
    "  Script.start(s)",
    "",
    "def Probe.update(+s: S.Scene, +dt: F32) -> S.Scene:",
    "  Script.update(s, dt)",
    "",
  ].join("\n");
}

// The probe for an attached script: the registry's own code for it (Engine/Source/Programs/script/shape.js).
function scriptProbe(name: string, engine: Engine, fields: Array<{ name: string; kind: string }>, hooks: { has: (name: string) => boolean; declares: boolean; ticks: string[] }): string {
  return [
    "import Base",
    `import ${engine("Engine/Source/Runtime/Scripting/game_object.bend")} as GameObject`,
    `import ${engine("Engine/Source/Runtime/Scripting/script.bend")} as Script`,
    `import ${engine("Engine/Source/Runtime/Scripting/value.bend")} as Val`,
    `import ${engine("Engine/Source/Runtime/Engine/Lifecycle/lifecycle.bend")} as Life`,
    `import ${engine("Engine/Source/Runtime/Engine/Lifecycle/tick_function.bend")} as Tick`,
    `import ./${name}.bend as Script0`,
    "",
    stateCode("Script0", 0, fields, hooks),
    "def Probe.runs() -> Script.Runs:",
    "  Script0.runs()",
    "",
  ].join("\n");
}

// Which def of the engine's an error in the probe is about: the probe's def the line falls in.
function defAt(probe: string, line: number, folder: Folder): string {
  const lines = probe.split("\n").slice(0, line);
  const last = [...lines].reverse().find((l) => l.startsWith("def "));
  const d = last ? /^def ([A-Za-z0-9_.]+)/.exec(last)![1]! : "";
  if (folder === "systems") return d === "Probe.update" ? "update" : "start";
  // The function of the script the probe's line calls; a line that calls none is about the State.
  const called = /\bScript0\.([a-z_][A-Za-z0-9_]*)\(/.exec(probe.split("\n")[line - 1] ?? "");
  return called ? called[1]! : "State";
}

// Line and column (from 1) of an offset in a text, and how much of that line to mark.
function place(str: string, beg: number, end: number) {
  const start = str.lastIndexOf("\n", beg - 1) + 1;
  const stop = str.indexOf("\n", beg);
  const lineEnd = stop < 0 ? str.length : stop;
  return {
    line: str.slice(0, beg).split("\n").length,
    col: beg - start + 1,
    len: Math.max(1, Math.min(end - beg, lineEnd - beg)),
  };
}

// Where `def <name>` (or `type State`) is in the script, for a problem the probe found with it.
function defPlace(text: string, def: string) {
  const re = def === "State" ? /^type\s+(State)\b/m : new RegExp(`^def\\s+(${def})\\b`, "m");
  const m = re.exec(text);
  if (!m) return { line: 0, col: 0, len: 0 };
  return place(text, m.index + m[0].length - def.length, m.index + m[0].length);
}

// The paths on this machine in a message, as repository paths, or as paths of the project.
const local = (s: string, at: Place) => s.split(ROOT.replaceAll("\\", "/") + "/").join("").split(at.dir + "/").join(at.shown + "/");

// The path of a module an error is in, from its namespace: the path from the draft's folder, or
// 0x<hash>/<path> for a file of a package.
function moduleAt(ns: string, draft: string, at: Place): string {
  if (/^0x[0-9a-f]+\//.test(ns)) return ns.slice(ns.indexOf("/") + 1) + ".bend";
  const file = resolve(draft, ns + ".bend"), inside = relative(at.dir, file);
  return inside.startsWith("..") ? relative(ROOT, file) : join(at.shown, inside);
}

// What is wrong, in one line: Bend's expected and found (err_show's, without the names in scope
// and the place), written with the names of the file the error is in (its import aliases), and
// Bend's hint for a do-block when it has one. Bend's other notes (Err.nte) are left out: today the
// one there is tells the history of a change in Bend, not what is wrong in the script.
function message(e: any, at: Place): string {
  const file = e.spn?.file, bnd = Bend.ctx_scope(e.ctx);
  const show = (x: any) => Bend.expr_show(e.bok, x, bnd, file);
  const said = e.obs === undefined ? show(e.exp) : `expected ${show(e.exp)}, found ${show(e.obs)}`;
  const note = e.spn ? Bend.err_lost_type(e) ?? "" : "";
  return local([said, note].filter((x) => x).join(". ").replace(/\s*\n\s*/g, " "), at);
}

// The kind of an error Bend threw while reading the files (book_load): an import line, or the
// file one names, or else the text itself.
function readKind(e: any): Kind {
  const exp = typeof e?.exp === "string" ? e.exp : "";
  return /^(an import|no such file|a fresh alias)/.test(exp) ? "import" : "syntax";
}

function problemOf(e: any, kind: Kind, name: string, text: string, project: Place, draft: string, kindOf: Folder, probe: string): Problem {
  if (!e || e.$ !== "Err") return { kind, line: 0, col: 0, len: 0, text: local(String(e?.message ?? e).replace(/^Error:\s*/, ""), project), where: "" };
  if (!e.spn) return { kind, line: 0, col: 0, len: 0, text: message(e, project), where: "" };
  const f = e.spn.file;
  const at = place(f.str, e.spn.beg, e.spn.end);
  if (f.ns === name) return { kind, ...at, text: message(e, project), where: "" };
  // The probe (the root, namespace ""): the script does not keep the shape the engine calls.
  if (f.ns === "") {
    const def = defAt(probe, at.line, kindOf);
    const there = defPlace(text, def);
    // A function that is none of the engine's own is one the script's ticks() names.
    const what = SHAPE[`${kindOf}.${def}`] ?? `def ${def}(+game_object: GameObject.GameObject, +script: Script.Script, +s: State, +dt: F32) -> GameObject.GameObject & Script.Script & State`;
    const said = there.line ? `${def} must be ${what}` : `the script has no ${def}; it must have ${what}`;
    return { kind: "shape", ...there, text: `${said} (the engine calls it in Play)`, where: "" };
  }
  // A module the script imports.
  return { kind, ...at, text: message(e, project), where: moduleAt(f.ns, draft, project) };
}

let queue: Promise<unknown> = Promise.resolve();

async function checkNow(project: Place, name: string, text: string, kindOf: Folder): Promise<Problem | null> {
  let probe: string;
  const engine: Engine = (path) => engineImport(project, kindOf, path);
  if (kindOf === "scripts") {
    const r = fieldsOf(text) as { fields?: Array<{ name: string; kind: string }>; error?: string; line?: number };
    if (r.error) {
      const at = r.line ? place(text, text.split("\n").slice(0, r.line - 1).join("\n").length + (r.line > 1 ? 1 : 0), text.length) : { line: 0, col: 0, len: 0 };
      return { kind: "shape", line: at.line, col: r.line ? 1 : 0, len: r.line ? Math.max(1, (text.split("\n")[r.line - 1] ?? "").length) : 0, text: r.error, where: "" };
    }
    probe = scriptProbe(name, engine, r.fields!, hooksOf(text));
  } else {
    probe = systemProbe(name, engine);
  }
  mkdirSync(project.dir, { recursive: true });
  const dir = mkdtempSync(join(project.dir, `.checking-${process.pid}-`));
  try {
    writeFileSync(join(dir, `${name}.bend`), text);
    writeFileSync(join(dir, `${name}.probe`), probe);
    const book = Bend.book_nil();
    try {
      await Bend.book_load(book, join(dir, `${name}.probe`), "", new Map());
    } catch (e) {
      return problemOf(e, readKind(e), name, text, project, dir, kindOf, probe);
    }
    try {
      Bend.book_valid(book);
    } catch (e) {
      return problemOf(e, "type", name, text, project, dir, kindOf, probe);
    }
    if (book.hols > 0) return { kind: "unfinished", line: 0, col: 0, len: 0, text: `${book.hols} hole${book.hols === 1 ? "" : "s"} (?) left in the code`, where: "" };
    return null;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const placed = (project: string | Place): Place => typeof project === "string" ? sample(project) : project;

// Limit each thread to one Bend check at a time.
export function checkScript(project: string | Place, name: string, text: string, kindOf: Folder = "scripts"): Promise<Problem | null> {
  const run = queue.then(() => checkNow(placed(project), name, text, scriptContract(kindOf, text)));
  queue = run.catch(() => {});
  return run;
}

export function checkSaved(project: string | Place, name: string, kindOf: Folder = "scripts"): Promise<Problem | null> {
  const at = placed(project);
  return checkScript(at, name, readFileSync(join(at.dir, kindOf, `${name}.bend`), "utf8"), kindOf);
}

// Checks a saved script and prints the problem as JSON:
//   bun Engine/Source/Programs/script/check.ts <folder> <Name> [scripts|systems]
//   bun Engine/Source/Programs/script/check.ts <Name> [scripts|systems] --project <dir> [--engine <prefix>]
if (import.meta.main) {
  const { place: at, rest } = given(process.argv.slice(2));
  const [name, kindOf] = at ? rest : rest.slice(1);
  const p = await checkSaved(at ?? rest[0]!, name!, (kindOf as Folder) ?? "scripts");
  console.log(JSON.stringify(p));
  process.exit(p ? 1 : 0);
}
