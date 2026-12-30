import json
import os
import re
import shutil
import subprocess
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DEPENDABOT_PATH = ROOT / ".github" / "dependabot.yml"
RETEST_WORKFLOW_PATH = ROOT / ".github" / "workflows" / "retest-compat.yml"
SHA_PIN_RE = re.compile(r"^[A-Za-z0-9_.-]+/[A-Za-z0-9_./-]+@[0-9a-f]{40}$")


def load_yaml(path: Path):
    raw = path.read_text(encoding="utf-8")
    try:
        import yaml
    except ImportError:
        yaml = None
    if yaml is not None:
        return yaml.safe_load(raw)
    ruby = shutil.which("ruby")
    if ruby is None:
        raise RuntimeError("Neither PyYAML nor ruby is available to parse YAML")
    done = subprocess.run(
        [
            ruby,
            "-ryaml",
            "-rjson",
            "-e",
            "puts JSON.generate(YAML.safe_load(File.read(ARGV[0])))",
            str(path),
        ],
        check=True,
        capture_output=True,
        text=True,
    )
    return json.loads(done.stdout)


class WorkflowConfigTests(unittest.TestCase):
    def test_transfer_guards_and_ci_routing(self):
        workflows = ROOT / ".github" / "workflows"
        guard = "github.repository == 'vardekxyz/solana-pq-readiness'"
        for name, jobs in {
            "rescan": ("scan", "branches"),
            "interop-retest": ("retest",),
            "downstream": ("replay",),
        }.items():
            doc = load_yaml(workflows / f"{name}.yml")
            for job in jobs:
                self.assertTrue(doc["jobs"][job]["if"].startswith(guard), (name, job))
            if name == "rescan":
                for job in doc["jobs"].values():
                    self.assertEqual(job["runs-on"], "ubuntu-24.04")
            if name == "downstream":
                self.assertEqual(
                    doc["jobs"]["replay"]["runs-on"],
                    "${{ github.event_name == 'pull_request' && github.event.pull_request.user.login != 'dependabot[bot]' && 'blacksmith-4vcpu-ubuntu-2404' || 'ubuntu-24.04' }}",
                )
        verify = load_yaml(workflows / "verify-scanners.yml")
        triggers = verify.get("on") or verify.get(True) or verify.get("true")
        for event in ("pull_request", "push"):
            self.assertIn(event, triggers)
            self.assertFalse({"paths", "paths-ignore"}.intersection(triggers[event] or {}))
        for name, job in verify["jobs"].items():
            cores = 2 if name == "payment" else 4
            self.assertEqual(
                job["runs-on"],
                "${{ github.event_name == 'pull_request' && github.event.pull_request.user.login "
                "== 'dependabot[bot]' && 'ubuntu-24.04' || 'blacksmith-%dvcpu-ubuntu-2404' }}" % cores,
            )
        for path in workflows.glob("*.yml"):
            for job in load_yaml(path)["jobs"].values():
                for step in job.get("steps", []):
                    if "uses" in step:
                        self.assertRegex(step["uses"], SHA_PIN_RE, path.name)

    def test_dependabot_yml_groups_and_ignores(self):
        doc = load_yaml(DEPENDABOT_PATH)
        self.assertEqual(doc["version"], 2)
        updates = doc["updates"]
        ecosystems = {entry["package-ecosystem"]: entry for entry in updates}
        self.assertIn("npm", ecosystems)
        self.assertIn("github-actions", ecosystems)

        npm = ecosystems["npm"]
        actions = ecosystems["github-actions"]
        for entry in (npm, actions):
            self.assertEqual(entry["schedule"]["interval"], "weekly")
        self.assertEqual(actions["groups"]["github-actions"], {"patterns": ["*"]})
        self.assertEqual(list(npm["groups"]), ["noble-crypto", "fontsource", "npm-minor-patch"])
        self.assertEqual(
            npm["groups"]["npm-minor-patch"],
            {"patterns": ["*"], "update-types": ["minor", "patch"]},
        )
        self.assertEqual(npm["groups"]["noble-crypto"]["patterns"], ["@noble/*"])
        self.assertEqual(
            npm["groups"]["fontsource"]["patterns"],
            ["@fontsource/*", "@fontsource-variable/*"],
        )
        self.assertIn(
            {
                "dependency-name": "@types/node",
                "update-types": ["version-update:semver-major"],
            },
            npm["ignore"],
        )

    def test_retest_compat_workflow_is_valid_safe_and_pinned(self):
        doc = load_yaml(RETEST_WORKFLOW_PATH)
        self.assertEqual(doc["permissions"], {})

        triggers = doc.get("on") or doc.get(True) or doc.get("true")
        self.assertIsInstance(triggers, dict)
        self.assertIn("workflow_dispatch", triggers)
        inputs = triggers["workflow_dispatch"]["inputs"]
        self.assertEqual(set(inputs), {"only", "repo", "toolchain"})
        self.assertEqual(inputs["toolchain"]["type"], "choice")
        self.assertEqual(inputs["toolchain"]["default"], "node")
        self.assertEqual(
            inputs["toolchain"]["options"],
            ["node", "rust", "go", "python", "dotnet", "jvm", "c"],
        )

        jobs = doc["jobs"]
        self.assertTrue(jobs)
        uses_count = 0
        run_steps = []
        for job_name, job in jobs.items():
            self.assertEqual(
                job.get("permissions"),
                {"contents": "read"},
                f"Job {job_name} must request minimal contents:read permission",
            )
            for idx, step in enumerate(job.get("steps", [])):
                if "uses" in step:
                    uses_count += 1
                    self.assertRegex(
                        step["uses"],
                        SHA_PIN_RE,
                        f"Job {job_name} step {idx} uses unpinned action {step['uses']!r}",
                    )
                if "run" in step:
                    run_steps.append((job_name, step))
                    self.assertNotIn(
                        "${{",
                        step["run"],
                        f"Job {job_name} step {step.get('name')!r} interpolates ${{{{ inside run:",
                    )

        self.assertGreater(uses_count, 0)
        self.assertGreater(len(run_steps), 0)

        # Verify the input validation step fails with exit code 2 when both inputs are empty.
        validate_steps = [
            step for _, step in run_steps if step.get("name") == "Validate inputs"
        ]
        self.assertEqual(len(validate_steps), 1)
        validate = validate_steps[0]
        self.assertEqual(
            validate["env"],
            {
                "INPUT_ONLY": "${{ inputs.only }}",
                "INPUT_REPO": "${{ inputs.repo }}",
                "INPUT_TOOLCHAIN": "${{ inputs.toolchain }}",
            },
        )
        for bad_only, bad_repo in (("", ""), ("   ", ""), (" , , ", "  ")):
            env = {
                **os.environ,
                "INPUT_ONLY": bad_only,
                "INPUT_REPO": bad_repo,
                "INPUT_TOOLCHAIN": "node",
            }
            done = subprocess.run(
                ["bash", "-euo", "pipefail", "-c", validate["run"]],
                env=env,
                capture_output=True,
                text=True,
                check=False,
            )
            self.assertEqual(done.returncode, 2, done.stderr)
            self.assertIn("provide at least one", done.stderr)

        ok_env = {
            **os.environ,
            "INPUT_ONLY": "callers",
            "INPUT_REPO": "",
            "INPUT_TOOLCHAIN": "node",
        }
        ok = subprocess.run(
            ["bash", "-euo", "pipefail", "-c", validate["run"]],
            env=ok_env,
            capture_output=True,
            text=True,
            check=False,
        )
        self.assertEqual(ok.returncode, 0, ok.stderr)

        # Verify argument splitting handles commas, newlines, globs, and flag-like values safely.
        probe_steps = [
            step
            for _, step in run_steps
            if step.get("name") == "Run selected compatibility probes"
        ]
        self.assertEqual(len(probe_steps), 1)
        probe_step = probe_steps[0]
        self.assertEqual(
            probe_step["env"],
            {
                "INPUT_ONLY": "${{ inputs.only }}",
                "INPUT_REPO": "${{ inputs.repo }}",
                "INPUT_TOOLCHAIN": "${{ inputs.toolchain }}",
            },
        )
        harness = 'python3() { printf "%s\\n" "$@"; }\n' + probe_step["run"]
        split_env = {
            **os.environ,
            "INPUT_ONLY": "callers, js\n*\n--check",
            "INPUT_REPO": "BitGo/BitGoJS,\ngemwalletcom/wallet --boundaries",
            "INPUT_TOOLCHAIN": "node",
        }
        split_done = subprocess.run(
            ["bash", "-euo", "pipefail", "-c", harness],
            cwd=ROOT,
            env=split_env,
            capture_output=True,
            text=True,
            check=False,
        )
        self.assertEqual(split_done.returncode, 0, split_done.stderr)
        self.assertEqual(
            split_done.stdout.splitlines(),
            [
                "compat/run.py",
                "--only=callers",
                "--only=js",
                "--only=*",
                "--only=--check",
                "--repo=BitGo/BitGoJS",
                "--repo=gemwalletcom/wallet",
                "--repo=--boundaries",
            ],
        )


if __name__ == "__main__":
    unittest.main()
