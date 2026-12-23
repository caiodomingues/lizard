# Tests of Engine/Source/Programs/project/rules.bend: a game's name in paths, its scenes, and the
# version file's text.
#
# Limits now:
# - Chosen names and files, not every one.

import Base
import ../../Engine/Source/Programs/project/rules.bend as Rules
import ../../PROJECT.bend as P

type Check is Data:
  Check{name: String, ok: Bool}

def same(+a: String, +b: String) -> Bool: String.eq(a, b)

def folder_is_slug(+p: P.Project) -> Bool:
  same(Rules.slug(P.name(p)), P.folder(p))

def checks() -> List<&2, Check>:
  [Check{"a slug is lower case, and what is not a letter or a digit is a dash",
     (same(Rules.slug("My Game 2"), "my-game-2") && same(Rules.slug("Lago/../é"), "lago-----"))},
   Check{"a sample's folder is its name's slug, so its links do not depend on where it is built",
     (folder_is_slug(P.Water{}) && folder_is_slug(P.Character{}) && folder_is_slug(P.Mannequin{})
       && folder_is_slug(P.Animation{}) && folder_is_slug(P.Arena{}))},
   Check{"a name with a letter or a digit is taken; one with none, or empty, is refused",
     (same(Rules.slug_refused("7"), "") && same(Rules.slug_refused("Água"), "")
       && Bool.not(same(Rules.slug_refused("..."), "")) && Bool.not(same(Rules.slug_refused(""), "")))},
   Check{"a scene the project has is taken; another is refused, with the scenes it has",
     (same(Rules.scene_to_open("Transform", "Arena"), "Transform") && same(Rules.scene_refused(["Arena", "Transform"], "Arena", "Transform"), "")
       && same(Rules.scene_refused(["Arena", "Transform"], "Arena", "Lake"), "no scene named \"Lake\" in Arena: its scenes are Arena, Transform"))},
   Check{"a version file's version is its first line that is not a comment, without spaces",
     (same(Rules.written("# the engine\n\n  0.4.2 \r\n0.5.0\n"), "0.4.2") && same(Rules.written("# none\n"), "") && same(Rules.written(""), ""))},
   Check{"with no --engine, a project that imports a package says what to pass",
     same(Rules.version_refused("", "", Rules.named("GAME.bend", "lizard-engine@0.4.2.0", Rules.named_none())),
       "the project imports lizard-engine@0.4.2.0: pass --engine lizard-engine@0.4.2.0/")},
   Check{"the first import that disagrees is the one named, after others that agree",
     String.starts_with(Rules.version_refused("0.4.2", "lizard-engine@0.4.2.0",
       Rules.named("a.bend", "lizard-engine@0.4.2.0", Rules.named("b.bend", "lizard-engine@0.3.0.0", Rules.named_none()))), "b.bend names ")}]
