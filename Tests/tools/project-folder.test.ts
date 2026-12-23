// A project outside the engine: the script checker and the generators, given its folder and the
// import prefix of an engine package. The package is a copy, in a Bend library of the test's own, of
// the engine's files the project reaches. The tools run as commands, because Bend reads BEND_LIB
// once, when it loads.

import { afterAll, expect, test } from "bun:test";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { closure, codeFiles, ROOT } from "../../Engine/Source/Programs/layers";

const PREFIX = "lizard-engine@0.0.0.0/";
const HASH = `0x${"0".repeat(32)}`;
const RUNTIME = "Engine/Source/Runtime/";
const top = realpathSync(mkdtempSync(join(tmpdir(), "project-folder-")));
const lib = join(top, "lib");
const game = join(top, "my.game 2026");
afterAll(() => rmSync(top, { recursive: true, force: true }));

const reached = [...codeFiles(join(ROOT, RUNTIME, "Scripting")), ...codeFiles(join(ROOT, RUNTIME, "Engine", "Lifecycle")), "Projects/prefabs.bend"]
  .filter((f) => !/(LAWS|PROOF)\.bend$/.test(f));
for (const f of closure(reached)) cpSync(join(ROOT, f), join(lib, HASH, f));
mkdirSync(join(lib, "names"));
writeFileSync(join(lib, "names", PREFIX.slice(0, -1)), `${HASH}\n`);

// The sample's own files, with the engine's paths written from the package.
const outside = (text: string) => text.replace(/^import (?:\.\.\/)+Engine\//gm, `import ${PREFIX}Engine/`);
for (const f of ["messages.bend", "scripts/Beacon.bend", "scripts/Target.bend"]) {
  mkdirSync(dirname(join(game, f)), { recursive: true });
  writeFileSync(join(game, f), outside(readFileSync(join(ROOT, "Projects", "arena", f), "utf8")));
}
cpSync(join(ROOT, "Projects", "water", "shaders"), join(game, "shaders"), { recursive: true });

const env = { ...process.env, BEND_LIB: lib, BEND_HUB: "http://127.0.0.1:9", BEND_NO_TELEMETRY: "1" };
function run(...cmd: string[]) {
  const p = Bun.spawnSync(["bun", ...cmd], { cwd: ROOT, env });
  return { code: p.exitCode, out: p.stdout.toString(), err: p.stderr.toString() };
}
const tool = (path: string, ...args: string[]) => run(`Engine/Source/Programs/${path}`, ...args, "--project", game, "--engine", PREFIX);
const compiles = (file: string) => run(join(ROOT, "..", "bend", "bend2", "main.ts"), join(game, file), "--check-only");

test("the registry and the messages are written in the project, import the package and compile", () => {
  expect(tool("project/registry.js")).toMatchObject({ code: 0, err: "" });
  const registry = readFileSync(join(game, "project_generated.bend"), "utf8");
  expect(registry).toContain(`import ${PREFIX}Projects/prefabs.bend as Pre\n`);
  expect(registry).toContain("import ./scripts/Beacon.bend as Script0\n");
  expect(registry).not.toContain("import ../");
  expect(readFileSync(join(game, "messages_generated.bend"), "utf8")).not.toContain("import ../");
  expect(compiles("project_generated.bend").code).toBe(0);
}, 60000);

test("a script of the project checks, and leaves no draft", () => {
  expect(tool("script/check.ts", "Beacon")).toMatchObject({ code: 0, out: "null\n" });
  expect(readdirSync(game).some((f) => f.startsWith(".checking"))).toBe(false);
}, 60000);

test("a script that does not compile is a problem at its place, and fails the registry by its path", () => {
  const file = join(game, "systems", "Broken.bend");
  mkdirSync(dirname(file));
  writeFileSync(file, `import Base\nimport ${PREFIX}${RUNTIME}Engine/Scene/scene.bend as S\n\ndef start(+s: S.Scene) -> S.Scene:\n  s\n\ndef update(+s: S.Scene, +dt: F32) -> S.Scene:\n  dt\n`);
  try {
    const r = tool("script/check.ts", "Broken", "systems");
    expect(r.code).toBe(1);
    expect(JSON.parse(r.out)).toEqual({ kind: "type", line: 8, col: 3, len: 2, text: "expected S.Scene, found F32", where: "" });
    const all = tool("project/registry.js");
    expect(all.code).toBe(1);
    expect(all.err).toContain("my.game 2026/systems/Broken.bend — Type error");
  } finally {
    rmSync(dirname(file), { recursive: true });
  }
}, 60000);

test("the file list and the shader catalog are written in the project, the same on a second run", () => {
  const generated = ["files_generated.bend", "catalog_generated.bend", "catalog.generated.json"];
  const write = () => {
    expect(tool("project/files.js").code).toBe(0);
    expect(tool("shaders/catalog.js").code).toBe(0);
    return generated.map((f) => readFileSync(join(game, f), "utf8"));
  };
  const first = write();
  expect(write()).toEqual(first);
  expect(first[0]).toContain('"scripts/Beacon.bend"');
  expect(first[1]).toContain(`import ${PREFIX}${RUNTIME}Renderer/shader/asset.bend as A\n`);
  expect(Object.keys(JSON.parse(first[2]!))).toEqual(["my.game 2026"]);
}, 60000);

test("the command line refuses a prefix with no project, a prefix with no slash and a folder that is not there", () => {
  const files = "Engine/Source/Programs/project/files.js";
  expect(run(files, "--engine", PREFIX).err).toContain("--engine goes with --project");
  expect(run(files, "--project", game, "--engine", "lizard-engine@0.0.0.0").err).toContain('it ends in "/"');
  expect(run(files, "--project", join(top, "none")).err).toContain("no such folder");
  expect(existsSync(join(top, "none"))).toBe(false);
});
