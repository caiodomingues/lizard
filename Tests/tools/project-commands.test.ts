// A game in a folder of its own, checked and exported by a release of the engine with no network, as
// on any machine that holds the release and not this repository. The release is laid out here as
// Engine/Source/Programs/release/ lays it out (names from RELEASE.bend), from this checkout's files.
// LIZARD_RELEASE=<folder> runs the same tests against a folder `bun run release build` made.
//
// Limits now:
// - The network is denied by the system on macOS only (sandbox-exec). Elsewhere the package hub's
//   address answers nothing, and nothing else is denied.
// - The exported page is not opened: the game module it was built from is run, without a browser.

import { afterAll, expect, test } from "bun:test";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import plugin from "../../../bend/bend2/main.ts";
import { ROOT } from "../../Engine/Source/Programs/layers";

Bun.plugin(plugin);
const R = (await import("../../Engine/Source/Programs/release/RELEASE.bend")).default;

const top = realpathSync(mkdtempSync(join(tmpdir(), "project-commands-")));
afterAll(() => rmSync(top, { recursive: true, force: true }));

function release(version: string): string {
  const lib = join(top, R.folder(version)), hash = R.package_hash("0".repeat(64));
  const left = new Set([".git", ".export", ".cache", "dist", "node_modules", "refs"]);
  mkdirSync(join(lib, hash), { recursive: true });
  for (const n of readdirSync(ROOT).filter((n) => !left.has(n))) cpSync(join(ROOT, n), join(lib, hash, n), { recursive: true });
  cpSync(join(ROOT, "node_modules", "bend-ui"), join(lib, hash, "node_modules", "bend-ui"), { recursive: true, dereference: true });
  for (const n of ["bend2", "guide"]) cpSync(join(ROOT, "..", "bend", n), join(lib, "bend", n), { recursive: true });
  mkdirSync(join(lib, "names"));
  writeFileSync(join(lib, R.name_path(version)), R.name_text(hash));
  return lib;
}

const listed = (dir: string) => (readdirSync(dir, { recursive: true }) as string[]).sort();
const lib = process.env.LIZARD_RELEASE ? realpathSync(process.env.LIZARD_RELEASE) : release("0.4.2");
const laid = listed(lib);
const pack = readdirSync(join(lib, "names"))[0]!;
const version = pack.slice(pack.indexOf("@") + 1).replace(/\.0$/, "");
const engine = join(lib, readFileSync(join(lib, "names", pack), "utf8").trim());
const RUNTIME = `${pack}/Engine/Source/Runtime`;
const game = join(top, "my.game 2026");

const write = (path: string, text: string) => { mkdirSync(dirname(join(game, path)), { recursive: true }); writeFileSync(join(game, path), text); };

write(".lizard-version", `${version}\n`);
write("GAME.bend", `import Base
import ${RUNTIME}/Engine/Scene/camera.bend as Cam

def name() -> String: "My Game"

def main() -> String: "Yard"

def camera() -> Cam.Cam: Cam.start()
`);
const scene = (imports: string, actors: string) => `import Base
import ${RUNTIME}/Engine/Scene/scene.bend as S
import ${RUNTIME}/Core/transform.bend as Tr
import ${RUNTIME}/Scripting/rule.bend as R
${imports}
def start() -> S.Scene:
  S.scene([${actors}])

def rules() -> List<&2, R.Rule>:
  []
`;
write("scenes/Yard.bend", scene(`import ${RUNTIME}/Renderer/mesh.bend as M
import ${RUNTIME}/Renderer/material.bend as Mat
import ${RUNTIME}/Renderer/shader/node.bend as N
import ${RUNTIME}/Scripting/attach.bend as At
import ${RUNTIME}/Scripting/value.bend as Val
`, `S.with_scripts(S.actor("Cart", Tr.identity(), S.Shown{M.plane(1.0, 1), Mat.Material{N.Rgb{0.5, 0.5, 0.5}, []}}), [At.of("Roll", Val.Value.Rec{[], []})])`));
write("scenes/Person.bend", scene(`import ${pack}/Engine/Content/Mannequin/scene.bend as Mannequin
`, `S.actor("Person", Tr.identity(), S.Rigged{Mannequin.figure()})`));
write("scripts/Roll.bend", `import Base
import ${RUNTIME}/Scripting/game_object.bend as GameObject
import ${RUNTIME}/Scripting/script.bend as Script
import ${RUNTIME}/Core/vector.bend as V

type State is Data:
  State{speed: F32}

def initial() -> State:
  State{2.0}

def runs() -> Script.Runs:
  Script.both()

def update(+game_object: GameObject.GameObject, +script: Script.Script, +s: State, +dt: F32) -> GameObject.GameObject & Script.Script & State:
  State{+speed} = s
  (GameObject.moved(game_object, V.Vector{(speed * dt : F32), 0.0, 0.0}), script, State{speed})
`);
write("LAWS.bend", `import Base
import ./GAME.bend as Game

law the_yard_is_first:
  {Game.main() == "Yard" : String}
`);
write("PROOF.bend", `import Base
import ./LAWS.bend as Laws

def Laws.the_yard_is_first():
  {==}
`);

const denied = Bun.which("sandbox-exec") ? ["sandbox-exec", "-p", "(version 1)(allow default)(deny network*)"] : [];
const env = { ...process.env, BEND_LIB: lib, BEND_HUB: "http://127.0.0.1:9", BEND_NO_TELEMETRY: "1" };
function run(args: string[], cwd = game) {
  const p = Bun.spawnSync([...denied, "bun", ...args], { cwd, env });
  return { code: p.exitCode, out: p.stdout.toString(), err: p.stderr.toString() };
}
const programs = join(engine, "Engine", "Source", "Programs");
const project = ["--project", ".", "--engine", `${pack}/`];
const check = (...args: string[]) => run([join(programs, "check.ts"), ...(args.length ? args : project)]);
const web = (...args: string[]) => run([join(programs, "Export", "cli.ts"), "web", ...project, ...args]);

// The project with one file changed for the length of a test.
function changed(path: string, text: string | null, then: () => void) {
  const before = existsSync(join(game, path)) ? readFileSync(join(game, path), "utf8") : null;
  try {
    if (text === null) rmSync(join(game, path)); else write(path, text);
    then();
  } finally {
    if (before === null) rmSync(join(game, path)); else write(path, before);
  }
}
const read = (path: string) => readFileSync(join(game, path), "utf8");
const manifest = (dir: string) => JSON.parse(readFileSync(join(dir, "game.json"), "utf8"));

test.if(denied.length > 0)("the network is denied to what these tests run", () => {
  const server = Bun.serve({ port: 0, fetch: () => new Response("reached") });
  try {
    expect(run(["-e", `await fetch("http://127.0.0.1:${server.port}/").then(() => process.exit(0), () => process.exit(7))`]).code).toBe(7);
  } finally {
    server.stop(true);
  }
});

test("a game outside the engine checks: its scripts, layers, types, laws and scenes", () => {
  const r = check();
  expect(r.err).toBe("");
  expect(r.code).toBe(0);
  expect(r.out).toContain("My Game (my-game): 2 scenes, its scripts compile");
  expect(r.out).toContain("my.game 2026/PROOF.bend: ALL PROOFS CHECK");
  expect(r.out).not.toContain("Engine/Source/Runtime/");
}, 120000);

test("it exports to its own folder, and what it exports plays its script", () => {
  const r = web();
  expect(r.err).toBe("");
  expect(r.code).toBe(0);
  const dir = join(game, ".export", "web", "my-game");
  expect(readdirSync(dir).sort()).toEqual(["game.json", "site"]);
  expect(manifest(dir)).toMatchObject({ game: "my-game", title: "My Game" });
  const gen = join(game, ".export", "gen", "my-game");
  expect(readFileSync(join(gen, "game.bend"), "utf8")).not.toContain("PROJECT.bend");
  write("play.ts", `Bun.plugin((await import(${JSON.stringify(join(lib, "bend", "bend2", "main.ts"))})).default);
const G = (await import(${JSON.stringify(join(gen, "game.bend"))})).default;
let s = G.start();
for (let i = 0; i < 60; i++) s = G.looked(G.frame(s, 1 / 60, false), G.camera(), 1 / 60, false);
console.log(G.shown(s).actors.head.place.position.x);
`);
  const x = Number(run(["play.ts"]).out);
  rmSync(join(game, "play.ts"));
  expect(x).toBeGreaterThan(1.8);
  expect(x).toBeLessThan(2.1);
}, 120000);

test("--out takes a new folder, replaces a build in it with the same build, and leaves another folder alone", () => {
  const out = join(top, "build");
  expect(web("--scene", "Person", "--out", out).code).toBe(0);
  expect(readFileSync(join(game, ".export", "gen", "my-game", "game.bend"), "utf8")).toContain('Project.opened("Person")');
  const first = manifest(out);
  expect(first.credits.map((c: { title: string }) => c.title)).toContain("Sora (Kingdom Hearts Melody of Memory)");
  expect(first.entries.filter((e: { role: string }) => e.role === "asset").length).toBe(3);
  expect(web("--scene", "Person", "--out", out).code).toBe(0);
  expect(manifest(out)).toEqual(first);
  const mine = join(top, "mine");
  mkdirSync(mine);
  writeFileSync(join(mine, "notes.txt"), "keep");
  const r = web("--out", mine);
  expect(r.code).toBe(1);
  expect(r.err).toContain("is not empty and is not a build");
  expect(readdirSync(mine)).toEqual(["notes.txt"]);
}, 120000);

test("neither command writes in the release", () => {
  expect(listed(lib)).toEqual(laid);
});

const forbidden: [string, string, string][] = [
  ["the editor, by its package", `${pack}/Engine/Source/Editor/viewport/keys.bend`, "Engine/Source/Editor/viewport/keys.bend: a game may not import the editor"],
  ["the engine's tools", `${pack}/Engine/Source/Programs/release/RELEASE.bend`, "Engine/Source/Programs/release/RELEASE.bend: a game may not import tools"],
  ["a sample", `${pack}/Projects/water/water.bend`, "Projects/water/water.bend: a game may not import projects"],
  ["the list of samples", `${pack}/PROJECT.bend`, "PROJECT.bend: a game may not import PROJECT.bend"],
];
for (const [what, path, said] of forbidden) {
  test(`a game that imports ${what} is refused, by check and by export`, () => {
    changed("scripts/Roll.bend", read("scripts/Roll.bend").replace("import Base\n", `import Base\n  import ${path} as Bad\n`), () => {
      const r = check();
      expect(r.code).toBe(1);
      expect(r.err).toContain(`my.game 2026/scripts/Roll.bend imports ${said}`);
      if (what !== forbidden[0]![0]) return;
      const built = join(top, "refused");
      const e = web("--out", built);
      expect(e.code).toBe(1);
      expect(e.out).toContain(said);
      expect(existsSync(join(built, "game.json"))).toBe(false);
    });
  }, 120000);
}

test("a version the project's files disagree on is one clear error, before anything is compiled", () => {
  changed(".lizard-version", "0.9.9\n", () => {
    const r = check();
    expect(r.code).toBe(1);
    expect(r.err.trim()).toBe(`GAME.bend names ${pack}, but .lizard-version says 0.9.9: write one version in both`);
  });
  changed("scripts/Roll.bend", read("scripts/Roll.bend").replaceAll(pack, "lizard-engine@0.9.9.0"), () => {
    expect(check().err.trim()).toBe(`scripts/Roll.bend names lizard-engine@0.9.9.0, but .lizard-version says ${version}: write one version in both`);
  });
});

test("the tools of another engine refuse the project, and say which to run", () => {
  const r = run([join(ROOT, "Engine", "Source", "Programs", "check.ts"), ...project]);
  expect(r.code).toBe(1);
  expect(r.err).toContain(`run the ones in ${programs}`);
});

test("a law with no proof, a main scene that is not there and a GAME.bend that is not there are refused", () => {
  changed("PROOF.bend", null, () => expect(check().err).toContain("LAWS.bend has no PROOF.bend beside it"));
  changed("GAME.bend", read("GAME.bend").replace('"Yard"', '"Lake"'), () => expect(check().err).toContain('no scene named "Lake" in My Game: its scenes are Person, Yard'));
  changed("GAME.bend", null, () => expect(check().err).toContain("my.game 2026 has no GAME.bend"));
}, 120000);

test("a link in the project is judged by where it leads", () => {
  symlinkSync(join(engine, "Engine", "Source", "Editor", "viewport", "keys.bend"), join(game, "keys.bend"));
  try {
    changed("scripts/Roll.bend", read("scripts/Roll.bend").replace("import Base\n", "import Base\nimport ../keys.bend as Bad\n"), () => {
      const r = check();
      expect(r.code).toBe(1);
      expect(r.err).toContain("a game may not import the editor");
    });
  } finally {
    rmSync(join(game, "keys.bend"));
  }
}, 120000);

test("a project beside a checkout, with relative imports, is held to the same rules", async () => {
  const { imports, projectFiles, rules } = await import("../../Engine/Source/Programs/layers");
  const L = await rules();
  const at = { dir: join(top, "beside"), prefix: "" };
  mkdirSync(at.dir);
  const to = relative(at.dir, realpathSync(ROOT));
  writeFileSync(join(at.dir, "GAME.bend"), `import Base\nimport ${to}/Engine/Source/Runtime/Core/vector.bend as V\nimport ${to}/LAYERS.bend as Ly\nimport other@1.0.0.0/kit.bend as Kit\n`);
  expect(projectFiles(at)).toEqual(["game/GAME.bend"]);
  const found = imports("game/GAME.bend", at);
  expect(found).toEqual(["Engine/Source/Runtime/Core/vector.bend", "LAYERS.bend", "package/other@1.0.0.0/kit.bend"]);
  expect(found.map((t) => L.verdict("game/GAME.bend", t))).toEqual(["", "blocked: a game may not import LAYERS.bend", ""]);
});

test("the engine may not import a game, by path or by package", async () => {
  const { rules } = await import("../../Engine/Source/Programs/layers");
  const L = await rules();
  const from = "Engine/Source/Runtime/Play/play.bend";
  expect(L.verdict(from, "game/GAME.bend")).toBe("blocked: engine may not import a game");
  expect(L.verdict(from, "package/my-game@1.0.0.0/GAME.bend")).toBe("blocked: engine may not import a package");
  expect(L.verdict(from, "../my-game/GAME.bend")).toStartWith("blocked: engine may not import no layer");
  expect(L.verdict("Engine/Source/Programs/test.ts", "../bend/bend2/main.ts")).toBe("");
});
