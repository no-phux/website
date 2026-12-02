#!/usr/bin/env python3
"""Check or refresh the demo's baseline Linux release pin."""

import argparse
import os
from pathlib import Path
import re
import subprocess
import sys
import tomllib

ROOT = Path(__file__).resolve().parents[2]
DOCKERFILE = ROOT / "worker/Dockerfile"
REPO = "no-phux/phux"


def command(*args: str, cwd: Path = ROOT) -> str:
    return subprocess.check_output(args, cwd=cwd, text=True).strip()


def asset_name(version: str) -> str:
    return f"phux-v{version}-x86_64-unknown-linux-gnu.tar.gz"


def release_pin(version: str) -> tuple[str, str]:
    if not re.fullmatch(r"\d+\.\d+\.\d+", version):
        raise ValueError("expected a stable phux release version")
    tag = f"refs/tags/v{version}"
    refs = dict(line.split()[::-1] for line in command(
        "git", "ls-remote", "--exit-code", f"https://github.com/{REPO}.git", tag, f"{tag}^{{}}",
    ).splitlines())
    revision = refs.get(f"{tag}^{{}}") or refs.get(tag)
    name = asset_name(version)
    digest = command(
        "gh", "api", f"repos/{REPO}/releases/tags/v{version}",
        "--jq", f'.assets[] | select(.name == "{name}" and .state == "uploaded") | .digest',
    )
    if not re.fullmatch(r"sha256:[0-9a-f]{64}", digest):
        raise ValueError(f"release v{version} has no uploaded {name} with a SHA-256 digest")
    if not re.fullmatch(r"[0-9a-f]{40}", revision or ""):
        raise ValueError(f"could not resolve release v{version} to a source revision")
    return revision, digest.removeprefix("sha256:")


def arguments(dockerfile: str) -> dict[str, str]:
    patterns = {
        "PHUX_VERSION": r"\d+\.\d+\.\d+",
        "PHUX_REVISION": r"[0-9a-f]{40}",
        "PHUX_RELEASE_SHA256": r"[0-9a-f]{64}",
    }
    pins = {}
    for name, pattern in patterns.items():
        values = set(re.findall(rf"^ARG {name}=([^\n]+)$", dockerfile, re.M))
        if len(values) != 1 or not re.fullmatch(pattern, next(iter(values))):
            raise ValueError(f"Dockerfile must pin one consistent {name}")
        pins[name] = values.pop()
    return pins


def archive_instruction(version: str, digest: str) -> str:
    return (
        f"ADD --checksum=sha256:{digest} \\\n"
        f"    https://github.com/{REPO}/releases/download/v{version}/{asset_name(version)} /tmp/phux.tar.gz"
    )


def check(dockerfile: str) -> None:
    pins = arguments(dockerfile)
    version = pins["PHUX_VERSION"]
    revision, digest = release_pin(version)
    if pins["PHUX_REVISION"] != revision:
        raise ValueError(f"PHUX_REVISION does not match the published v{version} tag")
    if pins["PHUX_RELEASE_SHA256"] != digest or archive_instruction(version, digest) not in dockerfile:
        raise ValueError(f"the Dockerfile archive does not match the published v{version} asset")


def refresh(dockerfile: str, repo: Path, ref: str) -> str:
    revision = command("git", "rev-parse", "--verify", f"{ref}^{{commit}}", cwd=repo)
    manifest = tomllib.loads(command("git", "show", f"{revision}:Cargo.toml", cwd=repo))
    version = manifest["workspace"]["package"]["version"]
    release_revision, digest = release_pin(version)
    if release_revision != revision:
        raise ValueError(f"source {revision} is not the commit tagged v{version}")
    old = arguments(dockerfile)
    old_archive = archive_instruction(old["PHUX_VERSION"], old["PHUX_RELEASE_SHA256"])
    if old_archive not in dockerfile:
        raise ValueError("the previous Dockerfile archive and ARG pins disagree")
    return (dockerfile.replace(old_archive, archive_instruction(version, digest))
            .replace(f"ARG PHUX_VERSION={old['PHUX_VERSION']}", f"ARG PHUX_VERSION={version}")
            .replace(f"ARG PHUX_REVISION={old['PHUX_REVISION']}", f"ARG PHUX_REVISION={revision}")
            .replace(f"ARG PHUX_RELEASE_SHA256={old['PHUX_RELEASE_SHA256']}", f"ARG PHUX_RELEASE_SHA256={digest}"))


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--check", action="store_true")
    mode.add_argument("--revision", help="commit of an already published stable release")
    args = parser.parse_args()
    try:
        before = DOCKERFILE.read_text()
        if args.check:
            check(before)
        else:
            repo = Path(os.environ.get("PHUX_ROOT", str(ROOT.parent / "phux")))
            after = refresh(before, repo, args.revision)
            if after != before:
                DOCKERFILE.write_text(after)
        print("native demo source and binary match the published release")
        return 0
    except (ValueError, KeyError, OSError, subprocess.CalledProcessError) as error:
        print(f"native demo release pin: {error}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
