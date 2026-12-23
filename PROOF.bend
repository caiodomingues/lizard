# The proofs of LAWS.bend.

import Base
import ./LAWS.bend as Laws
import ./PROJECT.bend as P
import ./LAYERS.bend as Ly





def Laws.every_project_opens_complete(p):
  match p:
    case P.Water{}:
      {==}
    case P.Character{}:
      {==}
    case P.Mannequin{}:
      {==}
    case P.Animation{}:
      {==}
    case P.Arena{}:
      {==}

def Laws.shipped_never_imports_editor(a):
  match a:
    case Ly.Layer.Engine{}:
      {==}
    case Ly.Layer.PlatWeb{}:
      {==}
    case Ly.Layer.Project{}:
      {==}
    case Ly.Layer.Catalog{}:
      {==}
    case Ly.Layer.Mannequin{}:
      {==}
    case Ly.Layer.MannequinLaws{}:
      {==}
    case Ly.Layer.MannequinSource{}:
      {==}
    case Ly.Layer.Library{}:
      {==}
    case Ly.Layer.LibraryIndex{}:
      {==}
    case Ly.Layer.LibrarySource{}:
      {==}
    case Ly.Layer.UiKit{}:
      {==}
    case Ly.Layer.GameGen{}:
      {==}
    case Ly.Layer.Editor{}:
      {==}
    case Ly.Layer.Export{}:
      {==}
    case Ly.Layer.Rules{}:
      {==}
    case Ly.Layer.Tools{}:
      {==}
    case Ly.Layer.Tests{}:
      {==}
    case Ly.Layer.Docs{}:
      {==}
    case Ly.Layer.Refs{}:
      {==}
    case Ly.Layer.Outside{}:
      {==}
    case Ly.Layer.Game{}:
      {==}
    case Ly.Layer.GameLaws{}:
      {==}
    case Ly.Layer.Package{}:
      {==}
    case Ly.Layer.Loader{}:
      {==}

def Laws.shipped_never_imports_tooling(a):
  match a:
    case Ly.Layer.Engine{}:
      {==}
    case Ly.Layer.PlatWeb{}:
      {==}
    case Ly.Layer.Project{}:
      {==}
    case Ly.Layer.Catalog{}:
      {==}
    case Ly.Layer.Mannequin{}:
      {==}
    case Ly.Layer.MannequinLaws{}:
      {==}
    case Ly.Layer.MannequinSource{}:
      {==}
    case Ly.Layer.Library{}:
      {==}
    case Ly.Layer.LibraryIndex{}:
      {==}
    case Ly.Layer.LibrarySource{}:
      {==}
    case Ly.Layer.UiKit{}:
      {==}
    case Ly.Layer.GameGen{}:
      {==}
    case Ly.Layer.Editor{}:
      {==}
    case Ly.Layer.Export{}:
      {==}
    case Ly.Layer.Rules{}:
      {==}
    case Ly.Layer.Tools{}:
      {==}
    case Ly.Layer.Tests{}:
      {==}
    case Ly.Layer.Docs{}:
      {==}
    case Ly.Layer.Refs{}:
      {==}
    case Ly.Layer.Outside{}:
      {==}
    case Ly.Layer.Game{}:
      {==}
    case Ly.Layer.GameLaws{}:
      {==}
    case Ly.Layer.Package{}:
      {==}
    case Ly.Layer.Loader{}:
      {==}

def Laws.only_refs_import_refs(a):
  match a:
    case Ly.Layer.Engine{}:
      {==}
    case Ly.Layer.PlatWeb{}:
      {==}
    case Ly.Layer.Project{}:
      {==}
    case Ly.Layer.Catalog{}:
      {==}
    case Ly.Layer.Mannequin{}:
      {==}
    case Ly.Layer.MannequinLaws{}:
      {==}
    case Ly.Layer.MannequinSource{}:
      {==}
    case Ly.Layer.Library{}:
      {==}
    case Ly.Layer.LibraryIndex{}:
      {==}
    case Ly.Layer.LibrarySource{}:
      {==}
    case Ly.Layer.UiKit{}:
      {==}
    case Ly.Layer.GameGen{}:
      {==}
    case Ly.Layer.Editor{}:
      {==}
    case Ly.Layer.Export{}:
      {==}
    case Ly.Layer.Rules{}:
      {==}
    case Ly.Layer.Tools{}:
      {==}
    case Ly.Layer.Tests{}:
      {==}
    case Ly.Layer.Docs{}:
      {==}
    case Ly.Layer.Refs{}:
      {==}
    case Ly.Layer.Outside{}:
      {==}
    case Ly.Layer.Game{}:
      {==}
    case Ly.Layer.GameLaws{}:
      {==}
    case Ly.Layer.Package{}:
      {==}
    case Ly.Layer.Loader{}:
      {==}

def Laws.the_editor_never_ships():
  {==}

def Laws.export_never_ships():
  {==}

def Laws.tools_never_ship():
  {==}

def Laws.the_library_catalog_never_ships():
  {==}

def Laws.the_mannequin_laws_never_ship():
  {==}

def Laws.the_project_list_never_ships():
  {==}

def Laws.the_engine_never_imports_a_game(a):
  match a:
    case Ly.Layer.Engine{}:
      {==}
    case Ly.Layer.PlatWeb{}:
      {==}
    case Ly.Layer.Project{}:
      {==}
    case Ly.Layer.Catalog{}:
      {==}
    case Ly.Layer.Mannequin{}:
      {==}
    case Ly.Layer.MannequinLaws{}:
      {==}
    case Ly.Layer.MannequinSource{}:
      {==}
    case Ly.Layer.Library{}:
      {==}
    case Ly.Layer.LibraryIndex{}:
      {==}
    case Ly.Layer.LibrarySource{}:
      {==}
    case Ly.Layer.UiKit{}:
      {==}
    case Ly.Layer.GameGen{}:
      {==}
    case Ly.Layer.Editor{}:
      {==}
    case Ly.Layer.Export{}:
      {==}
    case Ly.Layer.Rules{}:
      {==}
    case Ly.Layer.Tools{}:
      {==}
    case Ly.Layer.Tests{}:
      {==}
    case Ly.Layer.Docs{}:
      {==}
    case Ly.Layer.Refs{}:
      {==}
    case Ly.Layer.Outside{}:
      {==}
    case Ly.Layer.Game{}:
      {==}
    case Ly.Layer.GameLaws{}:
      {==}
    case Ly.Layer.Package{}:
      {==}
    case Ly.Layer.Loader{}:
      {==}

def Laws.a_game_never_imports_a_sample():
  {==}

def Laws.a_games_laws_stay_with_the_game():
  {==}
