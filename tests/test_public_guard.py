import contextlib
import io
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from scripts.check_public import LOCAL, PRIVATE, SUFFIX, check, findings


class PublicationGuard(unittest.TestCase):
    def test_prefilters_cover_every_credential_and_telemetry_spelling(self):
        for key in [
            "apikey",
            "api_key",
            "api-key",
            "x-token",
            "helius_project_id",
            "helius_api_key",
            "access_token",
            "authorization",
        ]:
            self.assertIn(
                "provider credential",
                list(findings("example.txt", (key + "=" + "a" * 20).encode())),
            )
        for key in [
            "apiKey",
            "api_key",
            "access_token",
            "clientSecret",
            "projectId",
            "dailyBlocks",
            "dailyRpcTargets",
            "grpcCredits",
            "creditsRemaining",
            "creditCycle",
            "creditsUsed",
            "reservePlanCredits",
            "bufferCredits",
            "totalCredits",
        ]:
            self.assertIn(
                "operator telemetry",
                list(findings("snapshot.json", ('{"' + key + '": 1}').encode(), True)),
            )

    def test_operator_files_and_export_fields(self):
        for path in [
            "public/snapshot.sqlite-wal",
            "tmp/budget.json",
            ".env.local",
            "replay/laserstream/out/cache.json",
            "logs/capture.har",
            "debug/key.pem",
        ]:
            self.assertIn("local artifact", list(findings(path, b"")))
        self.assertIn("source map", list(findings("bundle.js.map", b"", True)))
        self.assertIn(
            "operator telemetry",
            list(findings("snapshot.json", b'{"creditsUsed":42}', True)),
        )
        self.assertFalse(
            list(
                findings(
                    "sample.json", b'{"support":{"category":"complimentary"}}', True
                )
            )
        )

    def test_private_context_markers(self):
        for value in [
            b"op:" + b"//vault/item/field",
            b"/Users/" + b"example/work",
            b"[01/01/" + b"30 12:00] Person: message",
            b"sample" + b"@gmail.com",
            b"-----BEGIN " + b"PRIVATE KEY-----",
            b"ghp_" + b"a" * 36,
        ]:
            self.assertTrue(list(findings("notes.md", value)))

    def test_no_paths_or_values_in_errors(self):
        stream = io.StringIO()
        marker = "synthetic" * 5
        with contextlib.redirect_stderr(stream):
            code = check([(marker + ".json", ("?api-key=" + marker).encode())])
        self.assertEqual(code, 1)
        self.assertIn("provider credential", stream.getvalue())
        self.assertNotIn(marker, stream.getvalue())

    def test_index_is_authoritative(self):
        script = Path(__file__).resolve().parents[1] / "scripts/check_public.py"
        with tempfile.TemporaryDirectory() as d:
            env = {k: v for k, v in os.environ.items() if not k.startswith("GIT_")}

            def run(*cmd):
                return subprocess.run(cmd, check=False, cwd=d, capture_output=True, env=env)

            run("git", "init", "-q").check_returncode()
            p = Path(d) / "notes.txt"
            p.write_text("HELIUS_API_KEY=" + "synthetic" * 5)
            run("git", "add", "notes.txt").check_returncode()
            p.write_text("public")
            blocked = run(sys.executable, str(script))
            self.assertEqual(blocked.returncode, 1)
            self.assertNotIn(b"synthetic", blocked.stderr)
            run("git", "add", "notes.txt").check_returncode()
            run(sys.executable, str(script)).check_returncode()

    def test_scheduled_refresh_checks_artifact_and_bot_commit_before_publication(self):
        workflow = (
            Path(__file__).resolve().parents[1] / ".github/workflows/rescan.yml"
        ).read_text()
        self.assertLess(
            workflow.index('scripts/check_public.py --export "$RUNNER_TEMP/rescan"'),
            workflow.index("uses: actions/upload-artifact"),
        )
        self.assertLess(
            workflow.index('scripts/check_public.py --export "$RUNNER_TEMP/report.md"'),
            workflow.index('>> "$GITHUB_STEP_SUMMARY"'),
        )
        self.assertLess(
            workflow.index(
                "python3 scripts/check_public.py\n", workflow.index("git add --")
            ),
            workflow.index("commit --quiet"),
        )

    def test_deployment_excludes_local_file_classes(self):
        rules = (
            (Path(__file__).resolve().parents[1] / ".vercelignore")
            .read_text()
            .splitlines()
        )
        for pattern in [
            *PRIVATE,
            *("*" + ext for ext in SUFFIX),
            *(name + "/" for name in LOCAL),
            ".env*",
        ]:
            self.assertIn(pattern, rules)
            self.assertIn("**/" + pattern, rules)
