# A game as a project

A game is a folder. The engine is used by it and never holds it: Unreal keeps a `.uproject` beside
the game's content and names the engine version in it, Unity writes the editor's version in
`ProjectSettings/ProjectVersion.txt`, Godot keeps `project.godot` with the main scene. Here:

```
my-game/
  GAME.bend            its name, its main scene, where the camera starts
  .lizard-version      the engine version it is made for: 0.4.2 (optional)
  scenes/<Scene>.bend  start() gives the scene's actors, rules() what they do
  scripts/ systems/ messages.bend shaders/
  LAWS.bend PROOF.bend its own laws, in any folder of it
  project_generated.bend messages_generated.bend .export/    written by the engine's tools
```

```bend
import Base
import lizard-engine@0.4.2.0/Engine/Source/Runtime/Engine/Scene/camera.bend as Cam

def name() -> String: "My Game"

def main() -> String: "Yard"            # scenes/Yard.bend

def camera() -> Cam.Cam: Cam.start()
```

The engine's samples (`Projects/<name>/`) are the same, with relative imports. `PROJECT.bend` lists
them for the editor and asks each one's `GAME.bend`; export never reads that list.

## Commands

With a release of the engine as the Bend library (`BEND_LIB`), its tools are run from its package
folder `0x<hash>/` (`Engine/Docs/architecture/release/README.md`):

```sh
bun <package>/Engine/Source/Programs/check.ts --project . --engine lizard-engine@0.4.2.0/
bun <package>/Engine/Source/Programs/Export/cli.ts web --project . --engine lizard-engine@0.4.2.0/ --out ../build
bun <package>/Engine/Source/Programs/Export/cli.ts serve --out ../build
```

| Option | Meaning, in every command that has it |
| --- | --- |
| `--project <dir>` | the project's folder |
| `--engine <prefix>` | what the project's files write before an engine path. Left out, they reach a checkout of the engine by relative paths |
| `--out <dir>` | where the result goes. For a build: `game.json` and `site/`. A folder that is not empty and holds no build is refused. Without it, `.export/web/<slug>/` in the project |

The slug, the game's name in `game.json` and in links, is `name()` in lower case with dashes: not the
folder's name, which differs from one machine to another.

`check` covers the project: the engine version it names, its scripts, the imports it makes, its
types, its laws and its scenes. It does not prove the engine again; that was done when the release was
built. `export` runs it first and builds nothing when it fails.

## What a game may import

`LAYERS.bend` decides, whether the import is written by package or by path: `Engine/Source/Runtime/`,
`Engine/Content/Mannequin/`, the animation library's motions, and other Bend packages. Not the editor,
the tools, the samples or `PROJECT.bend`. The engine imports no game and no package.

## Limits now

- `dev` and the editor open the engine's samples only.
- A scene saved by the editor imports the engine by the samples' relative paths, so a project outside
  has no saved scenes.
- `Projects/prefabs.bend` (what the editor can create) sits beside the samples and uses the Water
  sample's material. A game reaches it only when one of its scenes has a saved file.
- Without `--engine`, the checkout the project reaches is taken as it is: nothing says it passed its
  own check.
