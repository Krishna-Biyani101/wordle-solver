"""
Wordle Solver API — FastAPI backend
"""

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, field_validator
from typing import Optional
import time
from datetime import date
import hashlib

from solver import (
    SolverState,
    compute_pattern,
    pattern_to_str,
    ALL_WORDS,
    load_common_words,
    WORD_POOL,
)

app = FastAPI(title="Wordle Solver API", version="2.0.0")

import os

ALLOWED_ORIGINS = [
    "http://localhost:3000",
    "https://wordle-solver-frontend.onrender.com",  # update with your actual Render URL
]
# Allow all in dev, specific origins in prod
if os.getenv("RENDER"):
    origins = ALLOWED_ORIGINS
else:
    origins = ["*"]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── Schemas ───────────────────────────────────────────────────────────────────

class GuessEntry(BaseModel):
    guess: str
    pattern: list[int]

    @field_validator("guess")
    @classmethod
    def validate_guess(cls, v):
        v = v.lower().strip()
        if len(v) != 5 or not v.isalpha():
            raise ValueError("Guess must be exactly 5 letters")
        return v

    @field_validator("pattern")
    @classmethod
    def validate_pattern(cls, v):
        if len(v) != 5 or not all(x in (0, 1, 2) for x in v):
            raise ValueError("Pattern must be 5 values of 0, 1, or 2")
        return v


class SuggestRequest(BaseModel):
    history: list[GuessEntry] = []
    top_n: Optional[int] = 8


class WordRequest(BaseModel):
    word: str

    @field_validator("word")
    @classmethod
    def validate_word(cls, v):
        return v.lower().strip()


class GuessRequest(BaseModel):
    guess: str
    answer: str

    @field_validator("guess", "answer")
    @classmethod
    def validate(cls, v):
        v = v.lower().strip()
        if len(v) != 5 or not v.isalpha():
            raise ValueError("Must be 5 letters")
        return v

# ── Daily word ────────────────────────────────────────────────────────────────

DAILY_POOL = load_common_words()

def _get_daily_word(target_date: date = None) -> str:
    if target_date is None:
        target_date = date.today()
    seed = target_date.isoformat()
    digest = int(hashlib.md5(seed.encode()).hexdigest(), 16)
    return DAILY_POOL[digest % len(DAILY_POOL)]

# ── Routes ────────────────────────────────────────────────────────────────────

@app.get("/api/health")
def health():
    return {"status": "ok", "word_count": len(ALL_WORDS)}


@app.get("/api/daily")
def get_daily_word():
    today = date.today()
    word = _get_daily_word(today)
    return {
        "word": word,
        "date": today.isoformat(),
        "word_number": (today - date(2024, 1, 1)).days + 1,
    }


@app.post("/api/suggest")
def suggest(req: SuggestRequest):
    """
    Core endpoint. Returns two ranked guess lists:
    - constrained_guesses: respect all green/yellow constraints (safe plays)
    - free_guesses: use entirely new letters for maximum elimination
    """
    start = time.perf_counter()
    history = [{"guess": e.guess, "pattern": list(e.pattern)} for e in req.history]
    result = SolverState.get_best_guesses(history, top_n=req.top_n or 8)
    result["elapsed_ms"] = round((time.perf_counter() - start) * 1000, 1)
    return result


@app.post("/api/guess")
def submit_guess(req: GuessRequest):
    """Auto-compute color pattern for a guess against the target word."""
    if req.guess not in set(ALL_WORDS):
        raise HTTPException(status_code=400, detail=f"'{req.guess}' is not a valid word.")
    pattern = compute_pattern(req.guess, req.answer)
    return {
        "guess": req.guess,
        "answer": req.answer,
        "pattern": list(pattern),
        "pattern_emoji": pattern_to_str(pattern),
        "won": all(p == 2 for p in pattern),
    }


@app.post("/api/validate")
def validate_word(req: WordRequest):
    return {"word": req.word, "valid": req.word in set(ALL_WORDS)}