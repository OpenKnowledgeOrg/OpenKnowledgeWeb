"""Run from the trusted main checkout before building a PR and before publishing."""

import html
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tarfile

BASE = "/OpenKnowledgeWeb/"
REPO = "OpenKnowledgeOrg/OpenKnowledgeWeb"
QUERY = """
query($number: Int!, $selected: Boolean!) {
  repository(owner: "OpenKnowledgeOrg", name: "OpenKnowledgeWeb") {
    ref(qualifiedName: "refs/heads/main") { target { oid } }
    pullRequest(number: $number) @include(if: $selected) {
      state isDraft baseRefName headRepository { nameWithOwner } headRefOid reviewDecision
      latestOpinionatedReviews(last: 100) {
        nodes { state authorCanPushToRepository commit { oid } }
      }
    }
  }
}
"""


def authorize(number: str, sha: str, main: str) -> None:
    if (number or sha) and not (
        re.fullmatch(r"[1-9][0-9]{0,8}", number) and re.fullmatch(r"[a-f0-9]{40}", sha)
    ):
        raise SystemExit("Supply both a PR number and its full lowercase SHA, or leave both blank.")
    data = json.loads(subprocess.check_output([
        "gh", "api", "graphql", "-f", f"query={QUERY}", "-F", f"number={number or 1}",
        "-F", f"selected={'true' if number else 'false'}",
    ]))["data"]["repository"]
    if data["ref"]["target"]["oid"] != main:
        raise SystemExit("Main changed. Start a new deployment from main.")
    if not number:
        return
    pr = data["pullRequest"]
    if not (
        pr and pr["state"] == "OPEN" and not pr["isDraft"] and pr["baseRefName"] == "main"
        and pr["headRepository"] == {"nameWithOwner": REPO} and pr["headRefOid"] == sha
    ):
        raise SystemExit("Expected a current, non-draft PR head from this repository into main.")
    if pr["reviewDecision"] != "APPROVED" or not any(
        review["state"] == "APPROVED" and review["authorCanPushToRepository"]
        and review["commit"] == {"oid": sha}
        for review in pr["latestOpinionatedReviews"]["nodes"]
    ):
        raise SystemExit("A reviewer with write access must approve this exact head.")


def assemble(site: Path, archive: Path, number: str) -> None:
    # Never extract PR paths or follow links. Only accept the current Vite output shape.
    files = {}
    with tarfile.open(archive, "r:") as bundle:
        for item in bundle:
            if item.isdir() and item.name in ("dist", "dist/assets", "dist/privacy", "dist/library"):
                continue
            if not item.isfile() or not re.fullmatch(
                r"dist/(((privacy|library)/)?index\.html|favicon\.svg|assets/(index-[\w-]{8}\.(js|css)|[\w-]+\.(woff2|png)))",
                item.name, re.ASCII,
            ):
                raise SystemExit("Unexpected preview file or link.")
            name = item.name.removeprefix("dist/")
            if name in files or len(files) >= 20 or item.size > 2_000_000:
                raise SystemExit("Duplicate or oversized preview content.")
            files[name] = bundle.extractfile(item).read()

    base = f"{BASE}pr/{number}/"
    shell = (site / "index.html").read_text().replace(BASE, base)
    for ext in ("js", "css"):
        entries = [name for name in files if name.endswith("." + ext)]
        if len(entries) != 1:
            raise SystemExit(f"Expected exactly one {ext} entry.")
        shell = re.sub(r"assets/index-[\w-]+\." + ext, entries[0], shell)
    if (
        files.pop("index.html", None) != shell.encode()
        or files.pop("privacy/index.html", None) != shell.encode()
        or files.pop("library/index.html", None) != shell.encode()
        or files.get("favicon.svg") != (site / "favicon.svg").read_bytes()
    ):
        raise SystemExit("Preview must use the main HTML shell and icon with the selected base path.")

    # Only the trusted wrapper is directly addressable. PR scripts run with an opaque origin.
    url = f"https://openknowledgeorg.github.io{base}"
    assets = url + "assets/"
    policy = (f"default-src 'none'; script-src {assets}; style-src 'unsafe-inline' {assets}; "
              f"font-src {assets}; img-src {url}favicon.svg {assets} data:; connect-src 'none'; "
              "worker-src 'none'; base-uri 'none'; form-action 'none'")
    shell = shell.replace("<head>", f'<head><meta http-equiv="Content-Security-Policy" content="{policy}">')
    target = site / "pr" / number
    target.parent.mkdir()
    (target / "assets").mkdir(parents=True)
    for name, content in files.items():
        (target / name).write_bytes(content)
    (target / "index.html").write_text(f"""<!doctype html>
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>OpenKnowledge PR #{number}</title>
<link rel="icon" href="{base}favicon.svg">
<iframe title="PR #{number}" sandbox="allow-scripts" style="position:fixed;inset:0;width:100%;height:100%;border:0"
        srcdoc="{html.escape(shell)}"></iframe>
""")


if __name__ == "__main__":
    number = os.environ["PR"]
    authorize(number, os.environ["HEAD_SHA"], os.environ["GITHUB_SHA"])
    if number and "--assemble" in sys.argv:
        assemble(Path("dist"), Path(os.environ["RUNNER_TEMP"]) / "preview.tar", number)
