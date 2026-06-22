# Wordle Solver — Entropy-Based Optimal Guesser

A full-stack application that finds the mathematically optimal Wordle guess at every step using **Shannon Entropy** and information theory.

## 🧠 The Algorithm (Resume Talking Point)

### Shannon Entropy
For each possible guess, we simulate what color pattern (🟩🟨⬛) it would produce against **every remaining candidate answer**. The guess that distributes candidates most evenly across patterns maximizes our information gain.

```
H = -Σ p(x) * log₂(p(x))

Where:
  x       = a possible color pattern (e.g. ⬛🟨🟩⬛⬛)
  p(x)    = fraction of candidates that produce pattern x
  H       = expected bits of information gained
```

**Why this works:** A guess with entropy = 5 bits will halve the candidates 5 times over, cutting a pool of 3000 words down to ~94 after one guess.

### Key Insight
- **Entropy ≈ 6 bits** → Excellent (e.g. TERAS, RAISE, CRANE)
- **Entropy ≈ 3 bits** → Mediocre
- **Entropy ≈ 0 bits** → Useless guess

### Performance Optimization
- **First guess**: Pre-computed offline (runs in 0ms at runtime)
- **Subsequent guesses**: Candidate pool shrinks rapidly (~80ms by guess 2)
- After 2 guesses, typically <50 candidates remain → near-instant

---

## 🏗️ Architecture

```
wordle-solver/
├── backend/
│   ├── main.py          # FastAPI REST API
│   ├── solver.py        # Core entropy engine
│   ├── precompute.py    # One-time offline precomputation
│   ├── words.txt        # 14,855 valid 5-letter words
│   ├── best_opener.json # Precomputed best opening words
│   └── requirements.txt
└── frontend/
    └── src/
        ├── App.js       # Main React UI
        └── index.css    # Styles
```

---

## 🚀 Running Locally

### Backend
```bash
cd backend
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

API docs available at: http://localhost:8000/docs

### Frontend
```bash
cd frontend
npm install
npm start
```

App runs at: http://localhost:3000

---

## 🔌 API Reference

### `POST /api/suggest`
Returns optimal guesses given your history.

**Request:**
```json
{
  "history": [
    {
      "guess": "crane",
      "pattern": [0, 2, 1, 0, 2]
    }
  ],
  "top_n": 8
}
```

**Pattern values:** `0` = ⬛ Gray, `1` = 🟨 Yellow, `2` = 🟩 Green

**Response:**
```json
{
  "candidates_count": 47,
  "top_guesses": [
    {
      "word": "stile",
      "entropy": 4.2134,
      "is_possible_answer": true,
      "entropy_label": "Great"
    }
  ],
  "sample_candidates": ["stile", "smile", ...]
}
```

### `POST /api/pattern`
Compute the color pattern for a (guess, answer) pair. Useful for testing.

```json
{ "guess": "crane", "answer": "brave" }
→ { "pattern": [0, 2, 2, 0, 2], "pattern_emoji": "⬛🟩🟩⬛🟩" }
```

---

## 💡 Interview Talking Points

1. **Why entropy?** It's the theoretically optimal metric for information gain (Claude Shannon, 1948). Any other heuristic is a special case of this.

2. **Duplicate letter handling:** Wordle's coloring rules for duplicates are tricky. The `compute_pattern()` function handles this with a two-pass greedy algorithm.

3. **Time complexity:** O(W × C) per suggestion query, where W = word pool size and C = candidate count. After 2 guesses, C < 50, making it near-instant.

4. **Precomputation tradeoff:** First guess is precomputed (O(W²) offline) to avoid a 23-second startup penalty. Classic space-time tradeoff.

5. **Stateless API design:** The server holds no session state. Clients send full history each request — scales horizontally.

---

## 🛠️ Tech Stack

| Layer | Technology |
|---|---|
| Backend | Python · FastAPI · Pydantic |
| Algorithm | Shannon Entropy · NumPy-free pure Python |
| Frontend | React 18 · CSS-in-JS |
| Hosting | Any (Render, Railway, Vercel) |
