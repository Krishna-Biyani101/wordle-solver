"""
Wordle Solver — Entropy-based optimal guesser.

Core idea:
  For each possible guess, simulate what color pattern (Green/Yellow/Gray)
  it would produce against every remaining possible answer.
  The guess that spreads answers most evenly across patterns
  gives us the most information → highest Shannon Entropy → best guess.

Shannon Entropy: H = -Σ p(x) * log2(p(x))

Two modes:
  CONSTRAINED — guess must respect all greens/yellows (hard mode rules)
  FREE        — guess uses entirely new letters for maximum elimination power
"""

import math
import json
from collections import defaultdict
from pathlib import Path

# ── Word lists ────────────────────────────────────────────────────────────────

def load_words() -> list[str]:
    """All valid 5-letter words — used for guess validation."""
    path = Path(__file__).parent / "words.txt"
    with open(path) as f:
        return [w.strip().lower() for w in f if len(w.strip()) == 5 and w.strip().isalpha()]

def load_common_words() -> list[str]:
    """Frequency-sorted common English words — real Wordle-quality words."""
    path = Path(__file__).parent / "common_words.txt"
    with open(path) as f:
        return [w.strip().lower() for w in f if len(w.strip()) == 5 and w.strip().isalpha()]

ALL_WORDS: list[str] = load_words()

# WORD_POOL: common words first (better suggestions), then all remaining words
_common = load_common_words()
_common_set = set(_common)
WORD_POOL: list[str] = _common + [w for w in ALL_WORDS if w not in _common_set]

WORD_SET: set[str] = set(ALL_WORDS)

# Precomputed best opener
_opener_path = Path(__file__).parent / "best_opener.json"
BEST_OPENER: dict = json.loads(_opener_path.read_text()) if _opener_path.exists() else {}

# ── Pattern computation ───────────────────────────────────────────────────────

GRAY   = 0
YELLOW = 1
GREEN  = 2

def compute_pattern(guess: str, answer: str) -> tuple[int, ...]:
    """
    Return the 5-tile color pattern when `guess` is played against `answer`.
    Handles duplicate letters correctly (same rules as real Wordle).
    """
    pattern = [GRAY] * 5
    answer_chars = list(answer)

    # First pass: greens
    for i in range(5):
        if guess[i] == answer[i]:
            pattern[i] = GREEN
            answer_chars[i] = None

    # Second pass: yellows
    for i in range(5):
        if pattern[i] == GREEN:
            continue
        if guess[i] in answer_chars:
            pattern[i] = YELLOW
            answer_chars[answer_chars.index(guess[i])] = None

    return tuple(pattern)


def pattern_to_str(pattern: tuple[int, ...]) -> str:
    emoji = {GRAY: "⬛", YELLOW: "🟨", GREEN: "🟩"}
    return "".join(emoji[p] for p in pattern)


def pattern_to_code(pattern: tuple[int, ...]) -> int:
    code = 0
    for p in pattern:
        code = code * 3 + p
    return code

# ── Entropy ───────────────────────────────────────────────────────────────────

def compute_entropy(guess: str, candidates: list[str]) -> float:
    if not candidates:
        return 0.0
    counts: dict[int, int] = defaultdict(int)
    for answer in candidates:
        counts[pattern_to_code(compute_pattern(guess, answer))] += 1
    total = len(candidates)
    return -sum((c / total) * math.log2(c / total) for c in counts.values())

# ── Constraints ───────────────────────────────────────────────────────────────

def extract_hard_constraints(history: list[dict]) -> dict:
    """Extract green positions and required letters from history."""
    green_positions = {}
    required_letters = set()
    for entry in history:
        for i, (ch, p) in enumerate(zip(entry["guess"], entry["pattern"])):
            if p == GREEN:
                green_positions[i] = ch
            elif p == YELLOW:
                required_letters.add(ch)
    return {"green_positions": green_positions, "required_letters": required_letters}


def word_satisfies_constraints(word: str, constraints: dict) -> bool:
    for idx, ch in constraints["green_positions"].items():
        if word[idx] != ch:
            return False
    for ch in constraints["required_letters"]:
        if ch not in word:
            return False
    return True


def get_tested_letters(history: list[dict]) -> set[str]:
    """All letters we've already received information about."""
    tested = set()
    for entry in history:
        for ch in entry["guess"]:
            tested.add(ch)
    return tested

# ── Candidate filtering ────────────────────────────────────────────────────────

def filter_candidates(candidates: list[str], guess: str, pattern: tuple[int, ...]) -> list[str]:
    return [w for w in candidates if compute_pattern(guess, w) == pattern]

# ── Ranking ───────────────────────────────────────────────────────────────────

def rank_guesses(candidates: list[str], top_n: int = 8, history: list[dict] = None) -> dict:
    """
    Return two ranked lists:
      'constrained' — guesses that respect all green/yellow constraints (safe plays)
      'free'        — guesses using entirely untested letters (elimination plays)

    When candidates <= 2, just return them directly.
    When 3-5 candidates remain, constrained = free (just guess from candidates).
    """
    history = history or []

    if len(candidates) <= 2:
        guesses = [{"word": w, "entropy": 0.0, "is_possible_answer": True,
                    "candidates_remaining": len(candidates), "entropy_label": "—",
                    "mode": "constrained"} for w in candidates]
        return {"constrained": guesses, "free": []}

    constraints = extract_hard_constraints(history)
    tested = get_tested_letters(history)
    candidate_set = set(candidates)

    # Score every common word
    common = _common  # use common words only for suggestions (readable words)
    scored = []
    for word in common:
        h = compute_entropy(word, candidates)
        is_candidate = word in candidate_set
        new_letters = len(set(word) - tested)
        satisfies = word_satisfies_constraints(word, constraints)
        scored.append({
            "word": word,
            "entropy": round(h, 4),
            "is_possible_answer": is_candidate,
            "candidates_remaining": len(candidates),
            "entropy_label": _entropy_label(h),
            "new_letters": new_letters,
            "satisfies_constraints": satisfies,
        })

    # CONSTRAINED list: must satisfy hard-mode constraints
    constrained = [s for s in scored if s["satisfies_constraints"]]
    constrained.sort(key=lambda x: (-x["entropy"], -x["is_possible_answer"]))

    # FREE list: uses ALL 5 untested letters (maximum new info)
    # Only offer this when there are many candidates (≥ 10) — otherwise just guess
    free = []
    if len(candidates) >= 10:
        free = [s for s in scored if s["new_letters"] == 5]
        free.sort(key=lambda x: -x["entropy"])
        free = free[:3]
        for f in free:
            f["mode"] = "free"

    for c in constrained:
        c["mode"] = "constrained"

    return {
        "constrained": constrained[:top_n],
        "free": free,
    }

# ── Game state ─────────────────────────────────────────────────────────────────

class SolverState:
    @staticmethod
    def compute_from_history(history: list[dict]) -> list[str]:
        candidates = WORD_POOL[:]
        for entry in history:
            guess = entry["guess"].lower()
            pattern = tuple(entry["pattern"])
            candidates = filter_candidates(candidates, guess, pattern)
        return candidates

    @staticmethod
    def get_best_guesses(history: list[dict], top_n: int = 8) -> dict:
        # First guess: precomputed instantly
        if not history and BEST_OPENER:
            top = BEST_OPENER.get("top20", [])[:top_n]
            constrained = [
                {"word": w, "entropy": round(h, 4), "is_possible_answer": True,
                 "candidates_remaining": len(WORD_POOL), "entropy_label": _entropy_label(h),
                 "mode": "constrained", "new_letters": 5}
                for w, h in top
            ]
            return {
                "candidates_count": len(WORD_POOL),
                "constrained_guesses": constrained,
                "free_guesses": [],
                "sample_candidates": _common[:20],
                "is_precomputed": True,
            }

        candidates = SolverState.compute_from_history(history)
        result = rank_guesses(candidates, top_n=top_n, history=history)

        return {
            "candidates_count": len(candidates),
            "constrained_guesses": result["constrained"],
            "free_guesses": result["free"],
            "sample_candidates": candidates[:20],
            "is_precomputed": False,
        }


def _entropy_label(entropy: float) -> str:
    if entropy >= 5.0: return "Excellent"
    if entropy >= 4.0: return "Great"
    if entropy >= 3.0: return "Good"
    if entropy >= 2.0: return "Fair"
    return "Poor"