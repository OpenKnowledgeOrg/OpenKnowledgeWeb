"""Copies the built page out of a pull request's artifact, which nobody has checked. Run from main."""

from pathlib import Path
import re
import sys
from zipfile import ZipFile

archive, site = Path(sys.argv[1]), Path(sys.argv[2])
with ZipFile(archive) as bundle:
    files = [item for item in bundle.infolist() if not item.is_dir()]
    if len(files) > 500 or sum(item.file_size for item in files) > 50_000_000:
        raise SystemExit("The page is too large.")
    for item in files:
        # Refuses paths out of the folder, and names like _headers and _redirects, which Cloudflare obeys.
        if not re.fullmatch(r"([A-Za-z0-9][\w.-]*/)*[A-Za-z0-9][\w.-]*", item.filename, re.ASCII):
            raise SystemExit(f"Unexpected file {item.filename!r}.")
        target = site / item.filename
        target.parent.mkdir(parents=True, exist_ok=True)
        # Always a plain file: a link in the archive becomes a text file with its target.
        target.write_bytes(bundle.read(item))

(site / "_headers").write_bytes((Path(__file__).parent / "headers.txt").read_bytes())
