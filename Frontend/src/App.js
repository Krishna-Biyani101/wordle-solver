import React, { useState, useEffect, useCallback } from "react";
import "./index.css";

const API = process.env.REACT_APP_API_URL
  ? `${process.env.REACT_APP_API_URL}/api`
  : "http://localhost:8000/api";
const MAX_GUESSES = 6;
const GRAY = 0, YELLOW = 1, GREEN = 2;

const TILE_STYLE = {
  [GRAY]:   { bg: "#1a1a2e", border: "#3a3a5a", text: "#ccc" },
  [YELLOW]: { bg: "#b59f3b", border: "#b59f3b", text: "#fff" },
  [GREEN]:  { bg: "#538d4e", border: "#538d4e", text: "#fff" },
};

// ── Tile ──────────────────────────────────────────────────────────────────────
function Tile({ letter, state, delay = 0 }) {
  return (
    <div style={{
      width: 58, height: 58,
      background: letter ? TILE_STYLE[state].bg : "#0d0d1a",
      border: `2px solid ${letter ? TILE_STYLE[state].border : "#2a2a4a"}`,
      borderRadius: 6, color: letter ? TILE_STYLE[state].text : "#2a2a4a",
      fontSize: 24, fontWeight: 700, fontFamily: "monospace",
      display: "flex", alignItems: "center", justifyContent: "center",
      userSelect: "none",
      transition: `background 0.3s ${delay}s, border-color 0.3s ${delay}s`,
    }}>
      {letter ? letter.toUpperCase() : ""}
    </div>
  );
}

// ── Keyboard ──────────────────────────────────────────────────────────────────
const KB_ROWS = [
  ["q","w","e","r","t","y","u","i","o","p"],
  ["a","s","d","f","g","h","j","k","l"],
  ["Enter","z","x","c","v","b","n","m","⌫"],
];

function Keyboard({ letterStates, onKey }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6, alignItems: "center", marginTop: 16 }}>
      {KB_ROWS.map((row, ri) => (
        <div key={ri} style={{ display: "flex", gap: 5 }}>
          {row.map(key => {
            const s = letterStates[key.toLowerCase()];
            const bg = s === GREEN ? "#538d4e" : s === YELLOW ? "#b59f3b" : s === GRAY ? "#333" : "#1e1e3a";
            const isWide = key === "Enter" || key === "⌫";
            return (
              <button key={key} onClick={() => onKey(key)} style={{
                width: isWide ? 58 : 36, height: 46, background: bg,
                border: "none", borderRadius: 5, color: "#e2e8f0",
                fontSize: isWide ? 11 : 14, fontWeight: 600,
                fontFamily: "inherit", cursor: "pointer", transition: "background 0.2s",
              }}>{key.toUpperCase()}</button>
            );
          })}
        </div>
      ))}
    </div>
  );
}

// ── Entropy bar ───────────────────────────────────────────────────────────────
function EntropyBar({ entropy, max = 7 }) {
  const pct = Math.min((entropy / max) * 100, 100);
  const color = entropy >= 5 ? "#538d4e" : entropy >= 3 ? "#b59f3b" : "#c94b4b";
  return (
    <div style={{ flex: 1, height: 5, background: "#1a1a2e", borderRadius: 3, overflow: "hidden" }}>
      <div style={{ width: `${pct}%`, height: "100%", background: color, borderRadius: 3, transition: "width 0.4s" }} />
    </div>
  );
}

// ── Suggestion card ───────────────────────────────────────────────────────────
function SuggestionCard({ guess, rank, onUse, accent }) {
  const isTop = rank === 0;
  const color = guess.entropy >= 5 ? "#538d4e" : guess.entropy >= 3 ? "#b59f3b" : "#888";
  return (
    <div onClick={() => onUse(guess.word)} title="Click to use" style={{
      display: "flex", alignItems: "center", gap: 10,
      padding: "9px 12px",
      background: isTop ? `${accent}18` : "#0d0d1a",
      border: `1px solid ${isTop ? `${accent}55` : "#1e1e3a"}`,
      borderRadius: 7, marginBottom: 5, cursor: "pointer",
    }}>
      <span style={{ color: "#333", fontSize: 11, fontFamily: "monospace", minWidth: 16 }}>{rank + 1}</span>
      <span style={{ fontSize: 15, fontWeight: 700, letterSpacing: 3, fontFamily: "monospace", color: isTop ? "#e2e8f0" : "#888", textTransform: "uppercase", minWidth: 72 }}>
        {guess.word}
      </span>
      <EntropyBar entropy={guess.entropy} />
      <span style={{ fontSize: 11, color, fontFamily: "monospace", minWidth: 35, textAlign: "right" }}>{guess.entropy.toFixed(2)}</span>
      <span style={{ fontSize: 10, color, fontWeight: 600, background: `${color}22`, borderRadius: 4, padding: "2px 5px", minWidth: 52, textAlign: "center" }}>
        {guess.entropy_label}
      </span>
      {guess.is_possible_answer && (
        <span style={{ fontSize: 10, color: "#538d4e", background: "#538d4e22", padding: "2px 5px", borderRadius: 4 }}>✓ answer</span>
      )}
    </div>
  );
}

// ── Solver Panel ──────────────────────────────────────────────────────────────
function SolverPanel({ constrained, free, candidateCount, sampleCandidates, loading, gameOver, guesses, onUse }) {
  const [tab, setTab] = useState("constrained");

  // Normalize to arrays — prevents null crashes during initial load
  const constrainedList = constrained || [];
  const freeList = free || [];

  // Auto-switch to free when free guesses exist and candidates > 10
  useEffect(() => {
    if (freeList.length > 0 && candidateCount > 10) setTab("free");
    else setTab("constrained");
  }, [freeList.length, candidateCount]);

  if (gameOver) {
    return (
      <div>
        <div style={{ fontSize: 11, color: "#444", marginBottom: 12, letterSpacing: 1 }}>GAME ANALYSIS</div>
        {guesses.map((g, i) => (
          <div key={i} style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8, padding: "8px 12px", background: "#0d0d1a", border: "1px solid #1e1e3a", borderRadius: 7 }}>
            <span style={{ color: "#333", fontSize: 11, minWidth: 20 }}>#{i + 1}</span>
            <span style={{ fontFamily: "monospace", fontWeight: 700, letterSpacing: 3, textTransform: "uppercase", fontSize: 15, color: "#aaa" }}>{g.word}</span>
            <span style={{ fontSize: 18, letterSpacing: 2 }}>{g.pattern.map(p => ["⬛","🟨","🟩"][p]).join("")}</span>
          </div>
        ))}
      </div>
    );
  }

  const hasFree = freeList.length > 0 && candidateCount >= 10;
  const showList = tab === "free" ? freeList : constrainedList;
  const topGuess = showList[0] ?? null;

  // Show simple loading state during initial fetch
  if (!loading && constrainedList.length === 0 && candidateCount === null) {
    return <div style={{ color: "#444", fontSize: 13 }}>Loading suggestions...</div>;
  }

  return (
    <div>
      {/* Candidate count */}
      <div style={{ marginBottom: 14, display: "flex", alignItems: "baseline", gap: 8 }}>
        <span style={{ fontSize: 28, fontWeight: 700, color: candidateCount > 20 ? "#b59f3b" : candidateCount > 5 ? "#538d4e" : "#e2e8f0", fontFamily: "monospace" }}>
          {candidateCount ?? "—"}
        </span>
        <span style={{ fontSize: 12, color: "#444" }}>possible answers remaining</span>
      </div>

      {/* Tab switcher */}
      <div style={{ display: "flex", gap: 8, marginBottom: 14 }}>
        <button
          onClick={() => setTab("constrained")}
          style={{
            padding: "7px 14px", borderRadius: 6, border: "none", cursor: "pointer",
            fontFamily: "inherit", fontSize: 12, fontWeight: 600,
            background: tab === "constrained" ? "#538d4e" : "#1a1a2e",
            color: tab === "constrained" ? "#fff" : "#555",
            transition: "all 0.15s",
          }}
        >
          🎯 Safe Guess
        </button>
        {hasFree && (
          <button
            onClick={() => setTab("free")}
            style={{
              padding: "7px 14px", borderRadius: 6, border: "none", cursor: "pointer",
              fontFamily: "inherit", fontSize: 12, fontWeight: 600,
              background: tab === "free" ? "#b59f3b" : "#1a1a2e",
              color: tab === "free" ? "#fff" : "#555",
              transition: "all 0.15s",
            }}
          >
            ⚡ Elimination Guess
          </button>
        )}
      </div>

      {/* Explanation */}
      {tab === "constrained" && (
        <div style={{ fontSize: 12, color: "#444", marginBottom: 12, padding: "8px 12px", background: "#0a0a18", borderRadius: 6, lineHeight: 1.6 }}>
          <span style={{ color: "#538d4e", fontWeight: 600 }}>Safe:</span> These words respect all your known green/yellow letters. Could be the answer.
        </div>
      )}
      {tab === "free" && (
        <div style={{ fontSize: 12, color: "#555", marginBottom: 12, padding: "8px 12px", background: "#0f0a00", border: "1px solid #b59f3b22", borderRadius: 6, lineHeight: 1.6 }}>
          <span style={{ color: "#b59f3b", fontWeight: 600 }}>⚡ Elimination:</span> Uses 5 brand-new letters to cut candidates faster.{" "}
          <span style={{ color: "#444" }}>Sacrifices one turn but gives {freeList[0] ? `${freeList[0].entropy.toFixed(2)} bits` : "more"} of info vs {constrainedList[0] ? `${constrainedList[0].entropy.toFixed(2)} bits` : "less"} for a safe guess. Recommended when {">"}10 candidates remain.</span>
        </div>
      )}

      {/* Suggestion list */}
      {loading ? (
        <div style={{ color: "#444", fontSize: 13, display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ display: "inline-block", animation: "spin 1s linear infinite" }}>⟳</span>
          Computing entropy...
        </div>
      ) : (
        <>
          {showList.map((g, i) => (
            <SuggestionCard
              key={g.word} guess={g} rank={i} onUse={onUse}
              accent={tab === "free" ? "#b59f3b" : "#538d4e"}
            />
          ))}

          {/* Why explainer */}
          {topGuess && (
            <div style={{ marginTop: 12, padding: 14, background: "#0a0a1a", border: "1px solid #1e1e3a", borderRadius: 10 }}>
              <div style={{ fontSize: 11, color: "#333", marginBottom: 6 }}>WHY {topGuess.word.toUpperCase()}?</div>
              <div style={{ fontSize: 12, color: "#555", lineHeight: 1.7 }}>
                {tab === "free" ? (
                  <>
                    <span style={{ color: "#b59f3b", fontWeight: 600 }}>{topGuess.word.toUpperCase()}</span> uses 5 completely new letters,
                    giving <span style={{ color: "#b59f3b", fontFamily: "monospace" }}>{topGuess.entropy.toFixed(2)} bits</span> of information —
                    compared to only <span style={{ color: "#538d4e", fontFamily: "monospace" }}>{constrainedList[0]?.entropy.toFixed(2)} bits</span> from
                    the best safe guess. With <span style={{ color: "#e2e8f0" }}>{candidateCount} candidates</span> left, eliminating letters now
                    is worth sacrificing one turn.
                  </>
                ) : (
                  <>
                    <span style={{ color: "#538d4e", fontWeight: 600 }}>{topGuess.word.toUpperCase()}</span> scores{" "}
                    <span style={{ color: "#538d4e", fontFamily: "monospace" }}>{topGuess.entropy.toFixed(2)} bits</span> of entropy
                    across <span style={{ color: "#b59f3b" }}>{topGuess.candidates_remaining} candidates</span> — splitting them
                    most evenly across color patterns. Higher entropy = more information per guess.
                  </>
                )}
              </div>
            </div>
          )}

          {/* Remaining candidates */}
          {sampleCandidates && sampleCandidates.length > 0 && (
            <div style={{ marginTop: 16 }}>
              <div style={{ fontSize: 11, color: "#333", marginBottom: 8, letterSpacing: 1 }}>
                POSSIBLE ANSWERS {candidateCount > sampleCandidates.length ? `(${sampleCandidates.length} of ${candidateCount} shown)` : `(${candidateCount})`}
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>
                {sampleCandidates.map(w => (
                  <span key={w} onClick={() => onUse(w)} style={{
                    padding: "3px 7px", background: "#0f0f20", border: "1px solid #1e1e3a",
                    borderRadius: 4, fontSize: 11, fontFamily: "monospace", color: "#555",
                    textTransform: "uppercase", letterSpacing: 1, cursor: "pointer",
                  }}>{w}</span>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

// ── App ───────────────────────────────────────────────────────────────────────
export default function App() {
  const [targetWord, setTargetWord] = useState(null);
  const [puzzleDate, setPuzzleDate] = useState(null);
  const [puzzleNumber, setPuzzleNumber] = useState(null);
  const [guesses, setGuesses] = useState([]);
  const [currentInput, setCurrentInput] = useState("");
  const [gameOver, setGameOver] = useState(false);
  const [shake, setShake] = useState(false);
  const [message, setMessage] = useState("");
  const [revealRow, setRevealRow] = useState(null);

  const [constrained, setConstrained] = useState(null);
  const [free, setFree] = useState([]);
  const [candidateCount, setCandidateCount] = useState(null);
  const [sampleCandidates, setSampleCandidates] = useState([]);
  const [loadingSuggest, setLoadingSuggest] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch(`${API}/daily`);
        const data = await res.json();
        setTargetWord(data.word);
        setPuzzleDate(data.date);
        setPuzzleNumber(data.word_number);
      } catch { setMessage("Cannot reach backend on port 8000."); }
      fetchSuggestions([]);
    })();
  }, []);

  useEffect(() => {
    const handler = (e) => {
      if (gameOver) return;
      if (e.key === "Enter") handleKey("Enter");
      else if (e.key === "Backspace") handleKey("⌫");
      else if (/^[a-zA-Z]$/.test(e.key)) handleKey(e.key.toLowerCase());
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [currentInput, guesses, gameOver, targetWord]);

  const fetchSuggestions = async (history) => {
    setLoadingSuggest(true);
    try {
      const res = await fetch(`${API}/suggest`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ history, top_n: 8 }),
      });
      const data = await res.json();
      setConstrained(data.constrained_guesses || []);
      setFree(data.free_guesses || []);
      setCandidateCount(data.candidates_count);
      setSampleCandidates(data.sample_candidates || []);
    } catch {}
    finally { setLoadingSuggest(false); }
  };

  const handleKey = useCallback(async (key) => {
    if (gameOver || !targetWord) return;

    if (key === "⌫") { setCurrentInput(p => p.slice(0, -1)); setMessage(""); return; }

    if (key === "Enter") {
      if (currentInput.length < 5) { flashMessage("Not enough letters"); triggerShake(); return; }

      try {
        const vRes = await fetch(`${API}/validate`, {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ word: currentInput }),
        });
        const vData = await vRes.json();
        if (!vData.valid) { flashMessage("Not in word list"); triggerShake(); return; }
      } catch {}

      const gRes = await fetch(`${API}/guess`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ guess: currentInput, answer: targetWord }),
      });
      const gData = await gRes.json();

      const newGuess = { word: currentInput, pattern: gData.pattern };
      const newGuesses = [...guesses, newGuess];
      setGuesses(newGuesses);
      setCurrentInput("");
      setRevealRow(newGuesses.length - 1);

      const history = newGuesses.map(g => ({ guess: g.word, pattern: g.pattern }));

      if (gData.won) {
        setTimeout(() => {
          setGameOver("won");
          const msgs = ["Genius!", "Magnificent!", "Impressive!", "Splendid!", "Great!", "Phew!"];
          flashMessage(msgs[Math.min(newGuesses.length - 1, 5)], 0);
        }, 1800);
      } else if (newGuesses.length >= MAX_GUESSES) {
        setTimeout(() => { setGameOver("lost"); flashMessage(targetWord.toUpperCase(), 0); }, 1800);
      } else {
        setTimeout(() => fetchSuggestions(history), 400);
      }
      return;
    }

    if (currentInput.length < 5) { setCurrentInput(p => p + key.toLowerCase()); setMessage(""); }
  }, [currentInput, guesses, gameOver, targetWord]);

  const triggerShake = () => { setShake(true); setTimeout(() => setShake(false), 500); };
  const flashMessage = (msg, duration = 1500) => {
    setMessage(msg);
    if (duration > 0) setTimeout(() => setMessage(""), duration);
  };

  const useSuggestion = (word) => { setCurrentInput(word.toLowerCase()); setMessage(""); };

  const resetGame = async () => {
    setGuesses([]); setCurrentInput(""); setGameOver(false);
    setMessage(""); setRevealRow(null);
    setConstrained(null); setFree([]); setCandidateCount(null); setSampleCandidates([]);
    const res = await fetch(`${API}/daily`);
    const data = await res.json();
    setTargetWord(data.word);
    fetchSuggestions([]);
  };

  const letterStates = {};
  for (const g of guesses) {
    g.word.split("").forEach((ch, i) => {
      const p = g.pattern[i];
      if (letterStates[ch] === GREEN) return;
      if (letterStates[ch] === YELLOW && p !== GREEN) return;
      letterStates[ch] = p;
    });
  }

  const gridRows = [];
  for (let r = 0; r < MAX_GUESSES; r++) {
    if (r < guesses.length) {
      gridRows.push({ letters: guesses[r].word.split(""), pattern: guesses[r].pattern, revealed: true });
    } else if (r === guesses.length && !gameOver) {
      const letters = currentInput.split(""); while (letters.length < 5) letters.push("");
      gridRows.push({ letters, pattern: [0,0,0,0,0], revealed: false, active: true });
    } else {
      gridRows.push({ letters: ["","","","",""], pattern: [0,0,0,0,0], revealed: false });
    }
  }

  return (
    <div style={{ minHeight: "100vh", background: "#0d0d1a", color: "#e2e8f0", fontFamily: "'Space Grotesk', sans-serif", display: "flex", flexDirection: "column" }}>

      <header style={{ borderBottom: "1px solid #1e1e3a", padding: "14px 32px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div>
          <div style={{ fontSize: 20, fontWeight: 700, letterSpacing: 1 }}>
            WORDLE <span style={{ color: "#538d4e" }}>SOLVER</span>
          </div>
          {puzzleDate && (
            <div style={{ fontSize: 11, color: "#444", marginTop: 2 }}>
              #{puzzleNumber} · {new Date(puzzleDate + "T00:00:00").toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}
            </div>
          )}
        </div>
        <button onClick={resetGame} style={{ padding: "6px 14px", background: "transparent", border: "1px solid #2a2a4a", borderRadius: 6, color: "#555", fontSize: 12, cursor: "pointer", fontFamily: "inherit" }}>
          New Game
        </button>
      </header>

      <div style={{ flex: 1, display: "flex", maxWidth: 1000, margin: "0 auto", width: "100%", padding: "24px 32px", gap: 40 }}>

        {/* LEFT — board */}
        <div style={{ flexShrink: 0, display: "flex", flexDirection: "column", alignItems: "center" }}>

          {/* Toast */}
          <div style={{ height: 36, display: "flex", alignItems: "center", justifyContent: "center", marginBottom: 8 }}>
            {message && (
              <div style={{ padding: "6px 16px", background: "#e2e8f0", color: "#0d0d1a", borderRadius: 6, fontSize: 13, fontWeight: 700 }}>
                {message}
              </div>
            )}
          </div>

          {/* Grid */}
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            {gridRows.map((row, ri) => (
              <div key={ri} className={row.active && shake ? "row-shake" : ""} style={{ display: "flex", gap: 6 }}>
                {row.letters.map((letter, ti) => (
                  <Tile key={ti} letter={letter}
                    state={row.revealed ? row.pattern[ti] : GRAY}
                    delay={ri === revealRow ? ti * 0.3 : 0}
                  />
                ))}
              </div>
            ))}
          </div>

          <Keyboard letterStates={letterStates} onKey={handleKey} />

          {gameOver && (
            <div style={{ marginTop: 20, padding: "16px 24px", textAlign: "center", background: gameOver === "won" ? "#0f1f0f" : "#1a0a0a", border: `1px solid ${gameOver === "won" ? "#538d4e55" : "#c94b4b55"}`, borderRadius: 10 }}>
              <div style={{ fontSize: 18, fontWeight: 700, marginBottom: 4, color: gameOver === "won" ? "#538d4e" : "#c94b4b" }}>
                {gameOver === "won" ? "Solved! 🎉" : "Better luck next time"}
              </div>
              <div style={{ fontSize: 13, color: "#555" }}>
                {gameOver === "won" ? `Found in ${guesses.length} guess${guesses.length !== 1 ? "es" : ""}` : `The word was: ${targetWord?.toUpperCase()}`}
              </div>
              <button onClick={resetGame} style={{ marginTop: 12, padding: "8px 20px", background: "#538d4e", border: "none", borderRadius: 6, color: "#fff", fontSize: 13, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" }}>
                Play Again
              </button>
            </div>
          )}
        </div>

        {/* RIGHT — solver */}
        <div style={{ flex: 1, minWidth: 0 }}>
          <SolverPanel
            constrained={constrained}
            free={free}
            candidateCount={candidateCount}
            sampleCandidates={sampleCandidates}
            loading={loadingSuggest}
            gameOver={gameOver}
            guesses={guesses}
            onUse={useSuggestion}
          />
        </div>
      </div>
    </div>
  );
}