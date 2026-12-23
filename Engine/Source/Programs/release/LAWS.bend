# The laws of a release (Engine/Source/Programs/release/RELEASE.bend). `bend Engine/Source/Programs/release/PROOF.bend` must print
# ALL PROOFS CHECK.

import Base
import ./RELEASE.bend as R

# ---------- Versions ----------

# LAW: a version is three numbers.
law three_numbers_are_a_version:
  {R.version_ok("0.4.2") == True{} : Bool}

law zero_is_a_number:
  {R.version_ok("0.0.0") == True{} : Bool}

law many_digits_are_a_number:
  {R.version_ok("1.20.300") == True{} : Bool}

# LAW: two numbers are not a version.
law two_numbers_are_refused:
  {R.version_ok("0.4") == False{} : Bool}

# LAW: four numbers are not a version (the package's fourth is the release's, always 0).
law four_numbers_are_refused:
  {R.version_ok("0.4.2.0") == False{} : Bool}

# LAW: a leading zero is refused, so one version is written one way.
law a_leading_zero_is_refused:
  {R.version_ok("01.2.3") == False{} : Bool}

law a_leading_zero_in_the_patch_is_refused:
  {R.version_ok("0.4.02") == False{} : Bool}

# LAW: a pre-release suffix is refused.
law a_suffix_is_refused:
  {R.version_ok("0.4.2-rc.1") == False{} : Bool}

# LAW: a version has no v before it.
law a_v_is_refused:
  {R.version_ok("v0.4.2") == False{} : Bool}

law an_empty_number_is_refused:
  {R.version_ok("0..2") == False{} : Bool}

law nothing_is_refused:
  {R.version_ok("") == False{} : Bool}

# ---------- Names ----------

# LAW: the package is lizard-engine@A.B.C.0.
law the_package_name:
  {R.package("0.4.2") == "lizard-engine@0.4.2.0" : String}

law the_name_file:
  {R.name_path("0.4.2") == "names/lizard-engine@0.4.2.0" : String}

law the_folder_and_its_archive:
  {R.archive("0.4.2") == "lizard-engine-0.4.2.tar.gz" : String}

# LAW: BendHub's package hash: 0x and the first 32 hex of the manifest's sha256.
law the_package_hash:
  {R.package_hash("e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855") == "0xe3b0c44298fc1c149afbf4c8996fb924" : String}

law a_name_file_holds_the_hash:
  {R.name_text("0xe3b0c44298fc1c149afbf4c8996fb924") == "0xe3b0c44298fc1c149afbf4c8996fb924\n" : String}

# ---------- Texts ----------

# LAW: a manifest line is BendHub's: the sum, one space, the path, a newline.
law a_manifest_line:
  {R.manifest_line("ab12", "engine/scene/scene.bend") == "ab12 engine/scene/scene.bend\n" : String}

# LAW: a SHA256SUMS line is `shasum -a 256`'s: the sum, two spaces, the file, a newline.
law a_sums_line:
  {R.sums_line("ab12", "RELEASE.json") == "ab12  RELEASE.json\n" : String}

law the_sums:
  {R.sums("aa", "bb", "0.4.2") == "aa  RELEASE.json\nbb  lizard-engine-0.4.2.tar.gz\n" : String}

# LAW: files are 644, executables 755.
law a_file_is_644:
  {R.mode(False{}) == 420 : U32}

law an_executable_is_755:
  {R.mode(True{}) == 493 : U32}

# LAW: RELEASE.json says what was built, from what and with what; its tag is null.
law the_release_json:
  {R.release_json("0.0.1", "c0ffee", 7, "0x12", "ff", ["a.bend"]) == "{\"format\":1,\"version\":\"0.0.1\",\"tag\":null,\"commit\":\"c0ffee\",\"source_date_epoch\":7,\"package\":\"lizard-engine@0.0.1.0\",\"hash\":\"0x12\",\"manifest_sha256\":\"ff\",\"bend\":{\"version\":\"2.0.41\",\"commit\":\"4196f030447ad669a56a6fefa061203d8d0c1d5b\"},\"bun\":\"1.4.5\",\"generated\":[\"a.bend\"],\"shader_tools\":{\"dxc\":false,\"spirv_cross\":false}}\n" : String}
