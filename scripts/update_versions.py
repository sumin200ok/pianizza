"""Refresh local asset URLs without a build step or external dependencies."""
import argparse
import hashlib
import posixpath
import re
import subprocess
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
# Process the app first because the test page embeds its updated HTML.
PAGES = ("index.html", "tests/index.html")
ASSET = re.compile(r'((?:src|href)=")([.\w/-]+\.(?:css|js|svg|html))(?:\?v=[\w.-]+)?(")')


def git(*args, data=None):
    return subprocess.check_output(["git", *args], cwd=ROOT, input=data)


def refresh(staged):
    for page in PAGES:
        path = ROOT / page
        original = git("show", ":" + page) if staged else path.read_bytes()

        def version(match):
            prefix, url, suffix = match.groups()
            asset = posixpath.normpath(posixpath.join(posixpath.dirname(page), url))
            if asset.startswith(("/", "../")):
                return match.group()
            content = git("show", ":" + asset) if staged else (ROOT / asset).read_bytes()
            digest = hashlib.sha256(content).hexdigest()[:12]
            return f"{prefix}{url}?v={digest}{suffix}"

        updated = ASSET.sub(version, original.decode("utf-8")).encode("utf-8")
        if updated == original:
            continue
        if staged:
            # Only replace the indexed HTML. Never stage unrelated working-tree edits.
            mode = git("ls-files", "-s", "--", page).split()[0].decode()
            blob = git("hash-object", "-w", "--stdin", data=updated).strip().decode()
            git("update-index", "--cacheinfo", mode, blob, page)
        if not staged or path.read_bytes() == original:
            path.write_bytes(updated)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--staged", action="store_true", help="use only Git index contents")
    refresh(parser.parse_args().staged)
