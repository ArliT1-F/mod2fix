import zipfile
from pathlib import Path
from typing import Optional

import mod2fix


def _write_mods_toml_jar(target: Path, mods_toml: str) -> None:
    with zipfile.ZipFile(target, "w") as jar_file:
        jar_file.writestr("META-INF/mods.toml", mods_toml)


def test_read_forge_mod_parses_mods_toml(tmp_path: Path) -> None:
    jar_path = tmp_path / "forge-test-mod.jar"

    mods_toml = """
[[mods]]
modId = "testmod"
displayName = "Test Mod"
version = "1.2.3"

[[dependencies.testmod]]
modId = "minecraft"
mandatory = true
versionRange = "[1.20.1,)"
"""

    _write_mods_toml_jar(jar_path, mods_toml)

    checker = mod2fix.DependencyChecker()
    mod_info = checker.read_forge_mod(jar_path)

    assert mod_info is not None
    assert mod_info.mod_id == "testmod"
    assert mod_info.loader == "forge"
    assert "1.20.1" in mod_info.minecraft_version

def test_scan_mods_folder_with_loader_tie_sets_loader_unknown(
    tmp_path: Path,
    monkeypatch,
) -> None:
    fabric_file = tmp_path / "fabric.jar"
    forge_file = tmp_path / "forge.jar"
    fabric_file.write_bytes(b"")
    forge_file.write_bytes(b"")

    checker = mod2fix.DependencyChecker()

    def fake_fabric(jar_path: Path) -> Optional[mod2fix.ModInfo]:
        if jar_path.name != "fabric.jar":
            return None
        return mod2fix.ModInfo(
            mod_id="fabric_mod",
            name="Fabric Mod",
            version="1.0.0",
            loader="fabric",
            minecraft_version=["1.20.1"],
            dependencies=[],
            file_path=str(jar_path),
        )

    def fake_forge(jar_path: Path) -> Optional[mod2fix.ModInfo]:
        if jar_path.name != "forge.jar":
            return None
        return mod2fix.ModInfo(
            mod_id="forge_mod",
            name="Forge Mod",
            version="1.0.0",
            loader="forge",
            minecraft_version=["1.20.1"],
            dependencies=[],
            file_path=str(jar_path),
        )

    monkeypatch.setattr(checker, "read_fabric_mod", fake_fabric)
    monkeypatch.setattr(checker, "read_forge_mod", fake_forge)

    mods = checker.scan_mods_folder(tmp_path)

    assert len(mods) == 2
    assert checker.loader_type is None


def test_mixin_error_detected_without_failed_keyword() -> None:
    analyzer = mod2fix.ModErrorAnalyzer()
    log = (
        "ERROR [main/ERROR]: Mixin config betterend.mixins.json "
        "is missing required property compatibilityLevel"
    )

    issues = analyzer.analyze_log(log)

    assert any(issue["error_type"] == "mixin_error" for issue in issues)
