# The laws of a project's rules (Engine/Source/Programs/project/rules.bend). `bend
# Engine/Source/Programs/project/PROOF.bend` must print ALL PROOFS CHECK.

import Base
import ./rules.bend as Rules

# LAW: a project with no version file and no import of an engine package has nothing to disagree.
law a_checkout_project_agrees:
  {Rules.version_refused("", "", []) == "" : String}

# LAW: a version file, --engine and an import that name one version agree.
law one_version_agrees:
  {Rules.version_refused("0.4.2\n", "lizard-engine@0.4.2.0", Rules.named("GAME.bend", "lizard-engine@0.4.2.0", [])) == "" : String}

# LAW: an import of another version than the file's is refused, and the message names both.
law another_import_is_refused:
  {Rules.version_refused("0.4.2\n", "lizard-engine@0.4.2.0", Rules.named("scripts/Walk.bend", "lizard-engine@0.4.1.0", []))
    == "scripts/Walk.bend names lizard-engine@0.4.1.0, but .lizard-version says 0.4.2: write one version in both" : String}

# LAW: --engine may not name another version than the file's.
law another_engine_is_refused:
  {Rules.version_refused("0.4.2", "lizard-engine@0.5.0.0", [])
    == "--engine names lizard-engine@0.5.0.0, but .lizard-version says 0.4.2: write one version in both" : String}

# LAW: with no version file, an import must name the engine that was given.
law an_import_names_the_engine_given:
  {Rules.version_refused("", "lizard-engine@0.4.2.0", Rules.named("GAME.bend", "lizard-engine@0.4.1.0", []))
    == "GAME.bend names lizard-engine@0.4.1.0, but --engine names lizard-engine@0.4.2.0: write one version in both" : String}

# LAW: a link's name in the version file is not a version, so it disagrees with none.
law a_link_agrees:
  {Rules.version_refused("dev", "lizard-engine@0.4.2.0", Rules.named("GAME.bend", "lizard-engine@0.4.2.0", [])) == "" : String}

# LAW: a game opens its main scene unless another is asked for.
law the_main_scene_opens:
  for m: String
  {Rules.scene_to_open("", m) == m : String}
