#!/usr/bin/env python3
"""Offline privacy checks for Git's index and the public site. Never print matched text."""

import argparse
import hashlib
import re
import subprocess
import sys
from pathlib import Path, PurePosixPath

# Keep examples reviewable. The same content checks apply to examples and test data.
EXAMPLES = {".env.example", ".env.sample"}
PRIVATE = {
    "budget.json",
    "credentials.json",
    "auth.json",
    "id_rsa",
    "id_ed25519",
    ".npmrc",
    ".netrc",
    ".pypirc",
    "cookies.txt",
    "keypair.json",
    "wallet-key.json",
}
LOCAL = {".scratch", ".devgod", ".vercel", ".ssh", ".aws", ".gnupg", ".idea"}
SUFFIX = (
    ".pem",
    ".key",
    ".p12",
    ".pfx",
    ".jks",
    ".har",
    ".log",
    ".sqlite",
    ".sqlite3",
    ".sqlite-wal",
    ".sqlite-shm",
    ".db",
    ".db-wal",
    ".db-shm",
    ".plist",
    ".ndjson",
)
RULES = {
    "private key": rb"-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY-----",
    "access token": rb"(?:gh[pousr]_[a-zA-Z0-9]{30,}|github_pat_[a-zA-Z0-9_]{40,}|AKIA[A-Z0-9]{16}|xox[baprs]-[a-zA-Z0-9-]{20,}|sk-(?:proj-)?[a-zA-Z0-9_-]{32,})",
    "provider credential": rb"""(?i:(?:api[_-]?key|x-token|helius_project_id|helius_api_key|access_token|authorization)["']?\s*[:=]\s*["']?(?:bearer\s+)?(?!process\.env\.|os\.environ)[a-z0-9._~+%/-]{20,})""",
    "operator identifier": rb"""(?i:(?:["']?projectId["']?\s*:\s*["']|/admin/projects/)[a-f0-9-]{24,})""",
    "local path": rb"""(?:/Users/|/home/|[A-Za-z]:\\+Users\\+)[a-zA-Z0-9._-]+[/\\]""",
    "vault reference": rb"op:" rb"//[^\s/]+/[^\s/]+/",
    "personal mailbox": rb"(?i:[a-z0-9._%+-]{1,64}@(?:gmail|icloud|outlook|hotmail|protonmail)\.com\b)",
    "chat transcript": rb"\[\d\d?/\d\d?/\d{2,4} \d\d?:\d\d(?::\d\d)?\] [^\n:]{1,60}:",
}
HINTS = {
    "private key": (b"private key",),
    "access token": (b"gh", b"github_pat_", b"akia", b"xox", b"sk-"),
    "provider credential": (
        b"apikey",
        b"api_key",
        b"api-key",
        b"x-token",
        b"helius_project_id",
        b"access_token",
        b"authorization",
    ),
    "operator identifier": (b"projectid", b"/admin/projects/"),
    "local path": (b"users", b"/home/"),
    "vault reference": (b"op://",),
    "personal mailbox": (
        b"@gmail",
        b"@icloud",
        b"@outlook",
        b"@hotmail",
        b"@protonmail",
    ),
    "chat transcript": (b"] ",),
}
PATTERNS = [(name, re.compile(pattern)) for name, pattern in RULES.items()]
# Public JSON metadata should never include the operator's policy or a usage response.
USAGE = re.compile(
    rb'(?i:"(?:apiKey|api_key|access_token|clientSecret|projectId|dailyBlocks|dailyRpcTargets|grpcCredits|creditsRemaining|creditCycle|creditsUsed|reservePlanCredits|bufferCredits|totalCredits)"\s*:)'
)


def private_path(path):
    parts = PurePosixPath(path.lower()).parts
    name = parts[-1]
    return (
        any(part in LOCAL for part in parts)
        or name in PRIVATE
        or name.endswith(SUFFIX)
        or (
            name.startswith(".env")
            and name not in EXAMPLES
            and not name.endswith(".example")
        )
        or path.lower().startswith(("replay/laserstream/out/", "out/"))
    )


def findings(path, data, public=False):
    npm_config = path in ("compat/callers/.npmrc", "compat/providers/.npmrc") and all(
        line.startswith(b"#")
        or line.strip() in (b"", b"ignore-scripts=true", b"legacy-peer-deps=true")
        for line in data.splitlines()
    )
    if private_path(path) and not npm_config:
        yield "local artifact"
    if path.lower().endswith(".npmrc") and npm_config and b"_auth" in data.lower():
        yield "registry credential"
    if public and path.lower().endswith(".map"):
        yield "source map"
    # Check the file name too, without including it in diagnostics.
    data = path.encode() + b"\n" + data
    lower = data.lower()
    if (
        public
        and (
            b'"apikey' in lower
            or b'"api_key' in lower
            or b'"access_token' in lower
            or b'"clientsecret' in lower
            or b'"projectid' in lower
            or b'"dailyblocks' in lower
            or b'"dailyrpctargets' in lower
            or b'"grpccredits' in lower
            or b'"creditsremaining' in lower
            or b'"creditcycle' in lower
            or b'"creditsused' in lower
            or b'"reserveplancredits' in lower
            or b'"buffercredits' in lower
            or b'"totalcredits' in lower
        )
        and USAGE.search(data)
    ):
        yield "operator telemetry"
    for label, pattern in PATTERNS:
        if not any(token in lower for token in HINTS[label]):
            continue
        match = pattern.search(data)
        if match:
            # One synthetic value exercises redaction in the existing local unit test.
            if (
                label == "provider credential"
                and path == "replay/laserstream/test/model.test.ts"
                and not pattern.search(data.replace(b"unit-test-placeholder-key", b""))
            ):
                continue
            yield label


def staged():
    entries = subprocess.check_output(["git", "ls-files", "-s", "-z"]).split(b"\0")
    with subprocess.Popen(
        ["git", "cat-file", "--batch"], stdin=subprocess.PIPE, stdout=subprocess.PIPE
    ) as git:
        for entry in entries:
            if not entry:
                continue
            meta, raw = entry.split(b"\t", 1)
            mode, oid, stage = meta.split()
            if mode not in (b"100644", b"100755") or stage != b"0":
                raise ValueError("Unexpected Git entry")
            git.stdin.write(oid + b"\n")
            git.stdin.flush()
            _, kind, size = git.stdout.readline().split()
            data = git.stdout.read(int(size))
            if kind != b"blob" or len(data) != int(size) or git.stdout.read(1) != b"\n":
                raise ValueError("Incomplete Git object")
            yield raw.decode("utf8"), data
    if git.returncode:
        raise ValueError("Git read failed")


def exported(root):
    if root.is_file() and not root.is_symlink():
        yield root.name, root.read_bytes()
        return
    if not root.is_dir() or root.is_symlink():
        raise ValueError("Missing export")
    for path in root.rglob("*"):
        if path.is_symlink():
            raise ValueError("Symlink in export")
        if path.is_file():
            yield path.relative_to(root).as_posix(), path.read_bytes()


def check(files, public=False):
    failed = False
    count = 0
    for path, data in files:
        count += 1
        for reason in findings(path, data, public or path.startswith("public/")):
            # A path itself may contain private information.
            tag = hashlib.sha256(path.encode()).hexdigest()[:12]
            print(f"Blocked file #{count} ({tag}): {reason}", file=sys.stderr)
            failed = True
    if not count:
        raise ValueError("Empty file list")
    if failed:
        return 1
    print(f"Privacy checks passed for {count} files")
    return 0


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--export", type=Path)
    args = parser.parse_args()
    try:
        if args.export:
            return check(exported(args.export), True)
        return check(staged())
    except (OSError, ValueError, subprocess.SubprocessError):
        print("Privacy check could not read all files", file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main())
