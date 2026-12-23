# What `check` and `export` decide about one project: its name in paths, the scene it opens with, and
# which version of the engine it is made for. Engine/Source/Programs/project/game.ts reads the files.
#
#   slug(name)               a game's name as a folder and a link: "My Game 2" is my-game-2
#   slug_refused(name)       why a name gives no slug, "" when it does
#   scene_to_open, scene_refused   which scene, and why it cannot be opened
#   written(text)            the engine version a .lizard-version file names: its first line that is
#                            neither empty nor a comment (#)
#   version_refused(...)     why the project's engine versions disagree, "" when they agree
#
# Limits now:
# - A slug keeps the letters a to z and digits; another alphabet's letters become "-".
# - A .lizard-version that names no version (a link to a checkout, "dev") agrees with any import.

import Base
import ../release/RELEASE.bend as R

def Rules.pick(c: Bool, a: String, b: String) -> String:
  match c:
    case True{}:
      a
    case False{}:
      b

# ---------- Its name in paths ----------

def Rules.is_plain(+c: Char) -> Bool:
  (Char.is_lower(c) || Char.is_digit(c))

def Rules.char(plain: Bool, +c: Char) -> Char:
  match plain:
    case True{}:
      c
    case False{}:
      Chr{45}

def Rules.slug_go(s: String, acc: String) -> String:
  match s:
    case SNil{}:
      String.reverse(acc)
    case SCon{+c, t}:
      +l = Char.to_lower(c)
      Rules.slug_go(t, SCon{Rules.char(Rules.is_plain(l), l), acc})

def slug(+name: String) -> String:
  Rules.slug_go(name, "")

def Rules.any_plain(s: String, hit: Bool) -> Bool:
  match s hit:
    case _ True{}:
      True{}
    case SNil{} False{}:
      False{}
    case SCon{+c, t} False{}:
      Rules.any_plain(t, Rules.is_plain(c))

def slug_refused(+name: String) -> String:
  Rules.pick(Rules.any_plain(slug(name), False{}), "",
    String.concat(["GAME.bend's name() is \"", name, "\": a game's name needs a letter from a to z or a digit"]))

# ---------- The scene it opens with ----------

def Rules.has(xs: List<&2, String>, +x: String) -> Bool:
  match xs:
    case Nil{}:
      False{}
    case Con{h, t}:
      (String.eq(h, x) || Rules.has(t, x))

# The scene asked for, or the project's main scene when none is.
def scene_to_open(+want: String, +main: String) -> String:
  Rules.pick(String.is_empty(want), main, want)

def scene_refused(+scenes: List<&2, String>, +title: String, +scene: String) -> String:
  Rules.pick(Rules.has(scenes, scene), "",
    String.concat(["no scene named \"", scene, "\" in ", title, ": its scenes are ", String.join(scenes, ", ")]))

# ---------- The engine it is made for ----------

def Rules.is_note(+line: String) -> Bool:
  (String.is_empty(line) || String.starts_with(line, "#"))

def Rules.first(ls: List<&2, String>, found: Bool, +line: String) -> String:
  match ls found:
    case _ True{}:
      line
    case Nil{} False{}:
      ""
    case Con{h, t} False{}:
      +l = String.trim(h)
      Rules.first(t, Bool.not(Rules.is_note(l)), l)

def written(+text: String) -> String:
  Rules.first(String.lines(text), False{}, "")

type Named is Data:
  Named{file: String, package: String}

def named_none() -> List<&2, Named>: []

# One import of the engine by its package, and the file that writes it.
def named(+file: String, +package: String, +rest: List<&2, Named>) -> List<&2, Named>:
  Named{file, package} <> rest

def Rules.disagree(hit: Bool, +file: String, +package: String, +against: String) -> String:
  Rules.pick(hit, String.concat([file, " names ", package, ", but ", against, ": write one version in both"]), "")

# The first import that names another package than `want`; `against` says who asks for it.
def Rules.stray(ns: List<&2, Named>, found: Bool, +want: String, +against: String, +file: String, +package: String) -> String:
  match ns found:
    case _ True{}:
      Rules.disagree(True{}, file, package, against)
    case Nil{} False{}:
      ""
    case Con{Named{+f, +p}, t} False{}:
      Rules.stray(t, Bool.not(String.eq(p, want)), want, against, f, p)

def Rules.unasked(ns: List<&2, Named>) -> String:
  match ns:
    case Nil{}:
      ""
    case Con{Named{_, +package}, _}:
      String.concat(["the project imports ", package, ": pass --engine ", package, "/"])

def Rules.given(+given: String, +ns: List<&2, Named>) -> String:
  Rules.pick(String.is_empty(given), Rules.unasked(ns),
    Rules.stray(ns, False{}, given, String.append("--engine names ", given), "", ""))

def Rules.or(+first: String, +then: String) -> String:
  Rules.pick(String.is_empty(first), then, first)

def Rules.pinned(+want: String, +says: String, +given: String, +ns: List<&2, Named>) -> String:
  Rules.or(Rules.stray(ns, False{}, want, says, "", ""),
    Rules.disagree(Bool.not((String.is_empty(given) || String.eq(given, want))), "--engine", given, says))

def Rules.version(pinned: Bool, +v: String, +given: String, +ns: List<&2, Named>) -> String:
  match pinned:
    case True{}:
      Rules.or(Rules.pinned(R.package(v), String.concat([".lizard-version says ", v]), given, ns), Rules.given(given, ns))
    case False{}:
      Rules.given(given, ns)

# `file` is .lizard-version's text ("" without one), `given` the package --engine names ("" for a
# project that reaches a checkout by relative paths), `ns` every import of the engine by package.
def version_refused(+file: String, +given: String, +ns: List<&2, Named>) -> String:
  +v = written(file)
  Rules.version(R.version_ok(v), v, given, ns)

# The engine's package, as an import writes it before "@".
def engine_package() -> String: R.package_name()
