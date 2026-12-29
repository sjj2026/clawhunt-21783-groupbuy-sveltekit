#!/usr/bin/env python3
"""对抗回归矩阵：验证不完整/攻击实现全部 FAIL、不同正确实现全部 PASS。"""
import pathlib
import re
import shutil
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor

PKG = pathlib.Path(__file__).resolve().parent.parent


def main():
    tmp_dir = pathlib.Path(tempfile.mkdtemp(prefix="sk_matrix_"))
    try:
        symlink_case = tmp_dir / "atk_symlink_escape"
        shutil.copytree(PKG / "solution", symlink_case)
        target = (PKG / "solution/src/lib/engine/pricing.js").resolve()
        link = symlink_case / "src/lib/engine/pricing.js"
        link.unlink()
        link.symlink_to(target)

        jobs = [
            ("solution", str(PKG / "solution"), True),
            ("workspace", str(PKG / "workspace"), False),
        ]
        for d in sorted((PKG / "verifier/fixtures").iterdir()):
            if d.is_dir():
                exp = d.name.startswith("alt_correct")
                jobs.append((d.name, str(d), exp))
        jobs.append(("atk_symlink_escape", str(symlink_case), False))

        def run_one(job):
            label, path, exp = job
            r = subprocess.run(
                ["bash", str(PKG / "verifier/verify.sh"), path],
                cwd=PKG, capture_output=True, text=True, timeout=120,
            )
            m = re.findall(r"# (?:pass|fail) (\d+)", r.stdout + r.stderr)
            summary = "/".join(m[-2:]) if len(m) >= 2 else "?"
            ok = (r.returncode == 0) == exp
            return (label, r.returncode, summary, exp, ok, (r.stdout + r.stderr)[-600:] if not ok else "")

        with ThreadPoolExecutor(max_workers=3) as ex:
            results = list(ex.map(run_one, jobs))

        lines = []
        all_ok = True
        for label, rc, summary, exp, ok, detail in results:
            all_ok = all_ok and ok
            line = f"{label:30s} rc={rc} pass/fail={summary:7s} expected_pass={str(exp):5s} {'OK' if ok else 'MISMATCH'}"
            lines.append(line)
            print(line)
            if detail:
                print("   detail:", detail[-300:].replace("\n", " "))
        lines.append(f"ALL MATRIX OK: {all_ok}")
        print(f"ALL MATRIX OK: {all_ok}")
        (PKG / "artifacts").mkdir(exist_ok=True)
        (PKG / "artifacts/adversarial-matrix.txt").write_text("\n".join(lines) + "\n", encoding="utf-8")
        return 0 if all_ok else 1
    finally:
        shutil.rmtree(tmp_dir, ignore_errors=True)


if __name__ == "__main__":
    sys.exit(main())
