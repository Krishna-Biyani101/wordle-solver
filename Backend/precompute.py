"""
Precompute the best opening guess and cache pattern matrix for fast lookups.
Run once: python3 precompute.py
"""
import json, time, math
from collections import defaultdict
from solver import ALL_WORDS, compute_pattern, pattern_to_code

# Use only first 3000 most-common-ish words to keep it tractable
# In real Wordle, answers are ~2309 words from a curated list
WORD_POOL = ALL_WORDS[:3000]

print(f"Building pattern matrix for {len(WORD_POOL)} words...")
start = time.time()

# Build full NxN pattern matrix
# patterns[i][j] = pattern code when WORD_POOL[i] is guessed vs WORD_POOL[j]
matrix = {}
for i, guess in enumerate(WORD_POOL):
    row = {}
    for j, answer in enumerate(WORD_POOL):
        row[j] = pattern_to_code(compute_pattern(guess, answer))
    matrix[i] = row
    if i % 500 == 0:
        print(f"  {i}/{len(WORD_POOL)} ({time.time()-start:.1f}s)")

elapsed = time.time() - start
print(f"Matrix built in {elapsed:.1f}s")

# Compute entropy for each word as first guess
print("Computing entropies...")
def entropy_from_row(row, n):
    counts = defaultdict(int)
    for code in row.values():
        counts[code] += 1
    h = 0.0
    for c in counts.values():
        p = c / n
        h -= p * math.log2(p)
    return h

scored = []
n = len(WORD_POOL)
for i, word in enumerate(WORD_POOL):
    h = entropy_from_row(matrix[i], n)
    scored.append((word, h))

scored.sort(key=lambda x: -x[1])
best = scored[:20]
print("Top 20 opening words:")
for w, h in best:
    print(f"  {w}: {h:.4f} bits")

# Save
with open("best_opener.json", "w") as f:
    json.dump({"word": best[0][0], "entropy": best[0][1], "top20": best}, f)

print(f"\nBest opener: {best[0][0]} ({best[0][1]:.4f} bits)")
print("Saved to best_opener.json")
