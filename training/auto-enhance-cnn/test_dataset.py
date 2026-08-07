"""
Correctness checks for dataset.py's stem/key handling, especially the multi-expert
encoding introduced in EVALUATION_AND_IMPROVEMENTS.md ("training data scale").

These are pure filesystem/string-logic checks - no torch, no images - so they run
in milliseconds and belong in every quick check, not just smoke_test.py.

    python test_dataset.py
"""

from __future__ import annotations

import tempfile
from pathlib import Path

from dataset import _gt_filename, _split_key, discover_stems, split_stems


def check(name: str, cond: bool, detail: str = "") -> bool:
    print(f"{'PASS' if cond else 'FAIL'}  {name}{'  ' + detail if detail else ''}")
    return cond


def touch(path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.touch()


def main() -> None:
    ok = True

    # --- _split_key / _gt_filename -------------------------------------------------
    ok &= check("_split_key on a bare stem defaults to expert C",
                _split_key("a0001-foo") == ("a0001-foo", "C"))
    ok &= check("_split_key parses the '::' expert suffix",
                _split_key("a0001-foo::A") == ("a0001-foo", "A"))
    ok &= check("_gt_filename: expert C is the plain, unsuffixed filename",
                _gt_filename("a0001-foo", "C") == "a0001-foo_gt.png")
    ok &= check("_gt_filename: any other expert is suffixed",
                _gt_filename("a0001-foo", "A") == "a0001-foo_gt_A.png")

    # --- discover_stems: single-expert cache is byte-for-byte the old behaviour ----
    with tempfile.TemporaryDirectory() as td:
        cache = Path(td)
        for stem in ("a0001-foo", "a0002-bar", "a0003-baz"):
            touch(cache / f"{stem}_in.png")
            touch(cache / f"{stem}_gt.png")
        keys = discover_stems(cache)
        ok &= check("single-expert cache: discover_stems returns bare stems only",
                    keys == sorted(["a0001-foo", "a0002-bar", "a0003-baz"]),
                    f"got {keys}")
        ok &= check("single-expert cache: no '::' in any key", not any("::" in k for k in keys))

    # --- discover_stems: multi-expert cache picks up both, correctly named --------
    with tempfile.TemporaryDirectory() as td:
        cache = Path(td)
        touch(cache / "a0001-foo_in.png")
        touch(cache / "a0001-foo_gt.png")       # primary expert (C)
        touch(cache / "a0001-foo_gt_A.png")     # additional expert
        touch(cache / "a0002-bar_in.png")
        touch(cache / "a0002-bar_gt_A.png")     # only a non-primary expert cached
        keys = set(discover_stems(cache))
        ok &= check("multi-expert cache: primary expert key is bare",
                    "a0001-foo" in keys, f"got {keys}")
        ok &= check("multi-expert cache: additional expert key uses '::'",
                    "a0001-foo::A" in keys, f"got {keys}")
        ok &= check("multi-expert cache: an image with ONLY a non-primary expert "
                    "still surfaces (no gt.png required)",
                    "a0002-bar::A" in keys and "a0002-bar" not in keys, f"got {keys}")
        ok &= check("multi-expert cache: no orphan/incomplete pairs invented",
                    keys == {"a0001-foo", "a0001-foo::A", "a0002-bar::A"}, f"got {keys}")

    # --- discover_stems: an _in.png with no matching _gt* is silently excluded -----
    with tempfile.TemporaryDirectory() as td:
        cache = Path(td)
        touch(cache / "orphan_in.png")  # no gt at all
        ok &= check("an input with no target of any kind is excluded, not crashed on",
                    discover_stems(cache) == [])

    # --- split_stems: no leakage of the same base image across train/val ----------
    stems = [f"img{i}" for i in range(20)] + [f"img{i}::A" for i in range(20)]
    tr, va = split_stems(stems, val_frac=0.3, seed=42)
    tr_bases = {_split_key(s)[0] for s in tr}
    va_bases = {_split_key(s)[0] for s in va}
    ok &= check("split_stems: train/val base-image sets are disjoint",
                tr_bases.isdisjoint(va_bases),
                f"overlap={tr_bases & va_bases}")
    ok &= check("split_stems: every base's expert variants land in the SAME split",
                all((f"{b}" in tr) == (f"{b}::A" in tr) for b in tr_bases | va_bases))
    ok &= check("split_stems: all stems accounted for", len(tr) + len(va) == len(stems))

    # --- split_stems: single-expert split is reproducible (same seed -> same split) ---
    bare = [f"img{i}" for i in range(30)]
    tr1, va1 = split_stems(bare, seed=1234)
    tr2, va2 = split_stems(bare, seed=1234)
    ok &= check("split_stems is deterministic for a fixed seed", tr1 == tr2 and va1 == va2)

    print("\n" + ("ALL CHECKS PASSED" if ok else "SOME CHECKS FAILED"))
    raise SystemExit(0 if ok else 1)


if __name__ == "__main__":
    main()
