"""Build the Zotero extension and its GitHub Releases update manifest offline."""
import hashlib
import json
import re
import xml.etree.ElementTree as ET
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parent
RUNTIME = ("manifest.json", "bootstrap.js", "prefs.js", "preferences.xhtml",
           "style.css", "LICENSE", "CREDITS.txt")


def build():
    manifest = json.loads((ROOT / "manifest.json").read_text(encoding="utf-8"))
    app = manifest["applications"]["zotero"]
    version = manifest["version"]
    url = manifest["homepage_url"]
    if not re.fullmatch(r"[0-9]+\.[0-9]+\.[0-9]+", version):
        raise ValueError("Expected a numeric major.minor.patch version")
    if not re.fullmatch(r"https://github.com/[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+", url):
        raise ValueError("Expected a GitHub repository URL")
    if app["update_url"] != url + "/releases/latest/download/updates.json":
        raise ValueError("Update URL and release repository disagree")
    for key in ("id", "strict_min_version", "strict_max_version"):
        if not app.get(key):
            raise ValueError("Missing plugin metadata " + key)
    ET.parse(ROOT / "preferences.xhtml")
    dist = ROOT / "dist"
    dist.mkdir(exist_ok=True)
    archive = dist / f"pdf-text-style-{version}.xpi"
    with ZipFile(archive, "w") as out:
        for name in RUNTIME:
            info = ZipInfo(name, (2020, 1, 1, 0, 0, 0))
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            info.compress_type = ZIP_DEFLATED
            data = (ROOT / name).read_text(encoding="utf-8").encode("utf-8")
            out.writestr(info, data)
    with ZipFile(archive) as package:
        if package.testzip() or set(package.namelist()) != set(RUNTIME):
            raise ValueError("XPI integrity check failed")
        if json.loads(package.read("manifest.json")) != manifest:
            raise ValueError("Manifest mismatch")
    digest = hashlib.sha256(archive.read_bytes()).hexdigest()
    update = {
        "version": version,
        "update_link": f"{url}/releases/download/v{version}/{archive.name}",
        "update_hash": "sha256:" + digest,
        "applications": {"zotero": {key: app[key] for key in ("strict_min_version", "strict_max_version")}},
    }
    data = {"addons": {app["id"]: {"updates": [update]}}}
    payload = (json.dumps(data, indent=2) + "\n").encode("utf-8")
    (dist / "updates.json").write_bytes(payload)
    print(f"{digest}  {archive.relative_to(ROOT)}")
    return archive


if __name__ == "__main__":
    build()
