import { useState, useEffect, useReducer, useRef } from "react";
import "./App.css";

const SIZE = 20;
const START_DELAY = 150;
const MIN_DELAY = 70;
const BEST_KEY = "snake-best";

const MOVES = {
  UP: { x: 0, y: -1 },
  DOWN: { x: 0, y: 1 },
  LEFT: { x: -1, y: 0 },
  RIGHT: { x: 1, y: 0 },
};

const OPPOSITE = { UP: "DOWN", DOWN: "UP", LEFT: "RIGHT", RIGHT: "LEFT" };

const KEYS = {
  arrowup: "UP",
  arrowdown: "DOWN",
  arrowleft: "LEFT",
  arrowright: "RIGHT",
  w: "UP",
  s: "DOWN",
  a: "LEFT",
  d: "RIGHT",
};

const same = (a, b) => a.x === b.x && a.y === b.y;

// Sirf khali cells mein se food chunta hai. Board bhar jaye to null.
function createFood(snake) {
  const taken = new Set(snake.map((p) => p.y * SIZE + p.x));
  const free = [];

  for (let i = 0; i < SIZE * SIZE; i++) {
    if (!taken.has(i)) free.push(i);
  }

  if (free.length === 0) return null;

  const i = free[Math.floor(Math.random() * free.length)];
  return { x: i % SIZE, y: Math.floor(i / SIZE) };
}

function newGame(status = "ready") {
  return {
    snake: [
      { x: 10, y: 10 },
      { x: 9, y: 10 },
      { x: 8, y: 10 },
    ],
    food: { x: 15, y: 10 },
    direction: "RIGHT",
    queue: [], // tez key presses yahan line mein lagte hain
    score: 0,
    status, // ready | playing | paused | over | won
  };
}

function reducer(state, action) {
  switch (action.type) {
    case "START":
      return newGame("playing");

    case "TOGGLE":
      if (state.status === "playing") return { ...state, status: "paused" };
      if (state.status === "paused") return { ...state, status: "playing" };
      return state;

    case "PAUSE":
      return state.status === "playing"
        ? { ...state, status: "paused" }
        : state;

    case "TURN": {
      if (state.status !== "playing") return state;

      const last = state.queue[state.queue.length - 1] ?? state.direction;
      const next = action.direction;

      if (next === last || next === OPPOSITE[last] || state.queue.length >= 3) {
        return state;
      }

      return { ...state, queue: [...state.queue, next] };
    }

    case "TICK": {
      if (state.status !== "playing") return state;

      const [queued, ...queue] = state.queue;
      const direction = queued ?? state.direction;
      const head = {
        x: state.snake[0].x + MOVES[direction].x,
        y: state.snake[0].y + MOVES[direction].y,
      };

      const eating = same(head, state.food);
      const body = eating ? state.snake : state.snake.slice(0, -1);

      const hitWall =
        head.x < 0 || head.x >= SIZE || head.y < 0 || head.y >= SIZE;
      const hitBody = body.some((part) => same(part, head));

      if (hitWall || hitBody) return { ...state, status: "over" };

      const snake = [head, ...body];

      if (!eating) return { ...state, snake, direction, queue };

      const food = createFood(snake);

      return {
        ...state,
        snake,
        direction,
        queue,
        food,
        score: state.score + 10,
        status: food ? "playing" : "won",
      };
    }

    default:
      return state;
  }
}

function readBest() {
  try {
    return Number(localStorage.getItem(BEST_KEY)) || 0;
  } catch {
    return 0;
  }
}

function App() {
  const [game, dispatch] = useReducer(reducer, undefined, () => newGame());
  const [best, setBest] = useState(readBest);
  const swipeStart = useRef(null);
  const { snake, food, score, status } = game;

  // Har food ke saath speed thodi badhti hai
  const delay = Math.max(MIN_DELAY, START_DELAY - (score / 10) * 4);

  useEffect(() => {
    if (status !== "playing") return;

    const timer = setInterval(() => dispatch({ type: "TICK" }), delay);
    return () => clearInterval(timer);
  }, [status, delay]);

  useEffect(() => {
    if (score <= best) return;

    setBest(score);
    try {
      localStorage.setItem(BEST_KEY, String(score));
    } catch {
      // storage band ho to bhi game chalta rahe
    }
  }, [score, best]);

  useEffect(() => {
    const handleKeyDown = (event) => {
      const key = event.key.toLowerCase();
      const direction = KEYS[key];

      if (direction) {
        event.preventDefault();
        dispatch({ type: "TURN", direction });
        return;
      }

      // Button par focus ho to Space/Enter use khud click karta hai
      if (event.target.closest?.("button") || event.repeat) return;

      if (key === " " || key === "enter" || key === "p") {
        event.preventDefault();

        if (status === "playing" || status === "paused") {
          dispatch({ type: "TOGGLE" });
        } else if (key !== "p") {
          dispatch({ type: "START" });
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [status]);

  // Tab ya app badalne par game khud pause ho jata hai
  useEffect(() => {
    const pause = () => dispatch({ type: "PAUSE" });
    const handleVisibility = () => document.hidden && pause();

    window.addEventListener("blur", pause);
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      window.removeEventListener("blur", pause);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, []);

  // Swipe controls
  const handlePointerDown = (event) => {
    swipeStart.current = { x: event.clientX, y: event.clientY };
  };

  const handlePointerMove = (event) => {
    if (!swipeStart.current) return;

    const dx = event.clientX - swipeStart.current.x;
    const dy = event.clientY - swipeStart.current.y;

    if (Math.max(Math.abs(dx), Math.abs(dy)) < 20) return;

    const horizontal = Math.abs(dx) > Math.abs(dy);
    const direction = horizontal
      ? dx > 0 ? "RIGHT" : "LEFT"
      : dy > 0 ? "DOWN" : "UP";

    dispatch({ type: "TURN", direction });
    swipeStart.current = { x: event.clientX, y: event.clientY };
  };

  const endSwipe = () => {
    swipeStart.current = null;
  };

  const snakeCells = new Set(snake.map((p) => p.y * SIZE + p.x));
  const headCell = snake[0].y * SIZE + snake[0].x;
  const foodCell = food ? food.y * SIZE + food.x : -1;

  const titles = {
    ready: "Ready?",
    paused: "Paused",
    over: "Game Over!",
    won: "You Win! 🎉",
  };

  return (
    <main className="app">
      <header className="header">
        <h1>🐍 Snake Game</h1>
        <div className="stats">
          <span>Score: <b>{score}</b></span>
          <span>Best: <b>{Math.max(best, score)}</b></span>
        </div>
      </header>

      <div
        className="board-wrap"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={endSwipe}
        onPointerCancel={endSwipe}
        onPointerLeave={endSwipe}
      >
        <div className="board">
          {Array.from({ length: SIZE * SIZE }, (_, i) => {
            let className = "cell";
            if (snakeCells.has(i)) className += " snake";
            if (i === headCell) className += " head";
            if (i === foodCell) className += " food";

            return <div key={i} className={className} />;
          })}
        </div>

        {status !== "playing" && (
          <div className="overlay">
            <h2>{titles[status]}</h2>
            {(status === "over" || status === "won") && <p>Score: {score}</p>}
            <button
              className="primary"
              onClick={() =>
                dispatch({ type: status === "paused" ? "TOGGLE" : "START" })
              }
            >
              {status === "ready" && "Start Game"}
              {status === "paused" && "Resume"}
              {(status === "over" || status === "won") && "Play Again"}
            </button>
          </div>
        )}
      </div>

      <div className="controls">
        <div className="dpad">
          {Object.entries({ UP: "▲", LEFT: "◀", DOWN: "▼", RIGHT: "▶" }).map(
            ([direction, icon]) => (
              <button
                key={direction}
                className={direction.toLowerCase()}
                aria-label={direction}
                onPointerDown={() => dispatch({ type: "TURN", direction })}
              >
                {icon}
              </button>
            )
          )}
        </div>

        <button
          className="pause"
          disabled={status !== "playing" && status !== "paused"}
          onClick={() => dispatch({ type: "TOGGLE" })}
        >
          {status === "paused" ? "▶ Resume" : "⏸ Pause"}
        </button>

        <p className="hint">Arrow keys / WASD · Space = pause · Swipe</p>
      </div>
    </main>
  );
}

export default App;
