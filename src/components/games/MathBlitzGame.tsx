import { useState, useEffect, useMemo, useRef } from 'react';
import { Star, RotateCcw, ArrowRight, ChevronLeft } from 'lucide-react';
import { sfx } from '../../lib/sound';
import { WireButton } from '../ui/Primitives';

interface MathConfig {
  targetCorrect: number;
  timeLimitSec: number;
  tier: string;
}

interface Question {
  prompt: string;
  answer: number;
  options: number[];
}

function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function getMathConfig(level: number): MathConfig {
  const configs: MathConfig[] = [
    { targetCorrect: 6, timeLimitSec: 45, tier: '+ / − (easy)' },
    { targetCorrect: 8, timeLimitSec: 45, tier: '+ / − (fast)' },
    { targetCorrect: 8, timeLimitSec: 42, tier: '+ / − / ×' },
    { targetCorrect: 9, timeLimitSec: 42, tier: '× tables' },
    { targetCorrect: 10, timeLimitSec: 45, tier: '× and ÷' },
    { targetCorrect: 10, timeLimitSec: 40, tier: 'mixed ops' },
    { targetCorrect: 10, timeLimitSec: 42, tier: '2-step basics' },
    { targetCorrect: 11, timeLimitSec: 40, tier: '2-step medium' },
    { targetCorrect: 12, timeLimitSec: 38, tier: '2-step blitz' },
    { targetCorrect: 12, timeLimitSec: 34, tier: 'master blitz' },
  ];
  return configs[Math.min(configs.length - 1, Math.max(0, level - 1))];
}

function buildOptions(answer: number): number[] {
  const set = new Set<number>([answer]);
  const spread = Math.max(4, Math.round(Math.abs(answer) * 0.25));
  let attempts = 0;
  while (set.size < 4 && attempts < 40) {
    attempts += 1;
    const offset = randInt(1, Math.max(5, spread)) * (Math.random() < 0.5 ? -1 : 1);
    const candidate = answer + offset;
    if (candidate >= 0) set.add(candidate);
  }
  while (set.size < 4) {
    set.add(answer + set.size * 2);
  }
  const arr = Array.from(set);
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function makeQuestion(level: number): Question {
  let prompt = '';
  let answer = 0;

  if (level <= 2) {
    const max = level === 1 ? 15 : 30;
    const a = randInt(2, max);
    const b = randInt(2, max);
    if (Math.random() < 0.5) {
      prompt = `${a} + ${b}`;
      answer = a + b;
    } else {
      const hi = Math.max(a, b);
      const lo = Math.min(a, b);
      prompt = `${hi} − ${lo}`;
      answer = hi - lo;
    }
  } else if (level <= 4) {
    const r = Math.random();
    if (r < 0.55) {
      const a = randInt(2, level === 3 ? 9 : 12);
      const b = randInt(2, level === 3 ? 9 : 12);
      prompt = `${a} × ${b}`;
      answer = a * b;
    } else {
      const a = randInt(12, 55);
      const b = randInt(5, 35);
      prompt = r < 0.78 ? `${a} + ${b}` : `${Math.max(a, b)} − ${Math.min(a, b)}`;
      answer = r < 0.78 ? a + b : Math.abs(a - b);
    }
  } else if (level <= 6) {
    const r = Math.random();
    if (r < 0.45) {
      const d = randInt(2, 12);
      const q = randInt(2, level === 5 ? 10 : 12);
      prompt = `${d * q} ÷ ${d}`;
      answer = q;
    } else if (r < 0.85) {
      const a = randInt(4, 14);
      const b = randInt(3, 12);
      prompt = `${a} × ${b}`;
      answer = a * b;
    } else {
      const a = randInt(25, 90);
      const b = randInt(12, 45);
      prompt = `${a} + ${b}`;
      answer = a + b;
    }
  } else {
    const r = Math.random();
    if (r < 0.4) {
      const a = randInt(2, 9);
      const b = randInt(2, 9);
      const c = randInt(2, level >= 9 ? 8 : 6);
      prompt = `(${a} + ${b}) × ${c}`;
      answer = (a + b) * c;
    } else if (r < 0.75) {
      const a = randInt(3, 12);
      const b = randInt(3, 10);
      const c = randInt(2, Math.min(20, a * b - 1));
      prompt = `${a} × ${b} − ${c}`;
      answer = a * b - c;
    } else {
      const d = randInt(2, 9);
      const q = randInt(3, 11);
      const c = randInt(4, 18);
      prompt = `${d * q} ÷ ${d} + ${c}`;
      answer = q + c;
    }
  }

  return { prompt, answer, options: buildOptions(answer) };
}

export function MathBlitzGame({
  level,
  hasNextLevel,
  onComplete,
  onNextLevel,
  onExit,
}: {
  level: number;
  hasNextLevel: boolean;
  onComplete: (stars: 1 | 2 | 3, score: number, timeMs: number) => void;
  onNextLevel: () => void;
  onExit: () => void;
}) {
  const config = useMemo(() => getMathConfig(level), [level]);
  const [question, setQuestion] = useState<Question>(() => makeQuestion(level));
  const [correct, setCorrect] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const [timeLeft, setTimeLeft] = useState(config.timeLimitSec);
  const [outcome, setOutcome] = useState<'playing' | 'won' | 'lost'>('playing');
  const [earnedStars, setEarnedStars] = useState<1 | 2 | 3>(1);
  const [score, setScore] = useState(0);
  const [feedback, setFeedback] = useState<'none' | 'ok' | 'bad'>('none');
  const lastTickSecRef = useRef<number>(-1);
  const startTimeRef = useRef<number>(Date.now());

  const resetRound = () => {
    setQuestion(makeQuestion(level));
    setCorrect(0);
    setMistakes(0);
    setTimeLeft(config.timeLimitSec);
    setOutcome('playing');
    setScore(0);
    setFeedback('none');
    lastTickSecRef.current = -1;
    startTimeRef.current = Date.now();
  };

  useEffect(() => {
    resetRound();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [level]);

  useEffect(() => {
    if (outcome !== 'playing') return;
    const id = window.setInterval(() => {
      setTimeLeft((prev) => {
        const next = prev - 1;
        if (next <= 5 && next > 0 && lastTickSecRef.current !== next) {
          lastTickSecRef.current = next;
          sfx.tick(next <= 2);
        }
        if (next <= 0) {
          sfx.wrong();
          setOutcome('lost');
          return 0;
        }
        return next;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [outcome]);

  const handleAnswer = (value: number) => {
    if (outcome !== 'playing') return;
    if (value === question.answer) {
      sfx.match();
      const nextCorrect = correct + 1;
      setCorrect(nextCorrect);
      setFeedback('ok');
      window.setTimeout(() => setFeedback('none'), 160);

      if (nextCorrect >= config.targetCorrect) {
        const elapsedMs = Math.max(500, Date.now() - startTimeRef.current);
        const computedScore = Math.max(100, nextCorrect * 100 + timeLeft * 15 - mistakes * 35);
        const stars: 1 | 2 | 3 =
          mistakes === 0 && timeLeft >= Math.round(config.timeLimitSec * 0.35)
            ? 3
            : mistakes <= 2
            ? 2
            : 1;
        setScore(computedScore);
        setEarnedStars(stars);
        setOutcome('won');
        sfx.levelUp();
        onComplete(stars, computedScore, elapsedMs);
        return;
      }
      setQuestion(makeQuestion(level));
    } else {
      sfx.wrong();
      setMistakes((m) => m + 1);
      setFeedback('bad');
      window.setTimeout(() => setFeedback('none'), 220);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2 border-b border-ink/25 pb-2.5">
        <button
          type="button"
          onClick={onExit}
          className="h-9 px-2.5 border border-ink/35 text-xs font-mono flex items-center gap-1 tap-press"
        >
          <ChevronLeft className="w-3.5 h-3.5" /> Levels
        </button>
        <div className="text-xs font-mono uppercase tracking-widest">
          Math • L{level}
        </div>
        <button
          type="button"
          onClick={resetRound}
          aria-label="Restart level"
          className="h-9 w-9 border border-ink/35 flex items-center justify-center tap-press"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 border border-ink/30 divide-x divide-ink/20 text-center font-mono">
        <div className="py-2">
          <div className="text-[10px] text-ink/50">SOLVED</div>
          <div className="text-sm tabular-nums">
            {correct}/{config.targetCorrect}
          </div>
        </div>
        <div className={`py-2 ${timeLeft <= 5 && outcome === 'playing' ? 'bg-ink text-base font-bold' : ''}`}>
          <div className={`text-[10px] ${timeLeft <= 5 && outcome === 'playing' ? 'text-base/75' : 'text-ink/50'}`}>
            TIMER
          </div>
          <div className="text-sm tabular-nums">{timeLeft}s</div>
        </div>
        <div className="py-2">
          <div className="text-[10px] text-ink/50">MISS</div>
          <div className="text-sm tabular-nums">{mistakes}</div>
        </div>
      </div>

      {/* Question display */}
      <div
        className={`border py-10 px-4 text-center transition-colors ${
          feedback === 'ok'
            ? 'border-ink bg-ink text-base'
            : feedback === 'bad'
            ? 'border-ink/40 bg-base text-ink/45'
            : 'border-ink/50 bg-base text-ink'
        }`}
      >
        <div className="text-[10px] font-mono uppercase tracking-[0.2em] opacity-60 mb-2">
          {config.tier}
        </div>
        <div className="text-4xl font-mono font-semibold tabular-nums tracking-wide">
          {question.prompt} = ?
        </div>
      </div>

      {/* Options */}
      <div className="grid grid-cols-2 gap-3">
        {question.options.map((opt) => (
          <button
            key={`${question.prompt}-${opt}`}
            type="button"
            disabled={outcome !== 'playing'}
            onClick={() => handleAnswer(opt)}
            className="min-h-[68px] border border-ink/60 bg-base text-ink text-2xl font-mono font-semibold tabular-nums tap-press hover:border-ink disabled:opacity-30"
          >
            {opt}
          </button>
        ))}
      </div>

      {outcome === 'won' ? (
        <div className="border border-ink p-4 space-y-3 text-center">
          <div className="text-xs font-mono uppercase tracking-[0.2em]">Level {level} Cleared</div>
          <div className="flex items-center justify-center gap-2">
            {[1, 2, 3].map((s) => (
              <Star
                key={s}
                className={`w-6 h-6 ${s <= earnedStars ? 'fill-ink text-ink' : 'text-ink/25'}`}
                strokeWidth={1.6}
              />
            ))}
          </div>
          <div className="text-xs font-mono text-ink/65 tabular-nums">
            Score {score} • {timeLeft}s left • {mistakes} miss
          </div>
          <div className="grid grid-cols-2 gap-2 pt-1">
            <WireButton onClick={resetRound} className="text-xs">
              <RotateCcw className="w-3.5 h-3.5" /> Replay
            </WireButton>
            {hasNextLevel ? (
              <WireButton variant="solid" onClick={onNextLevel} className="text-xs">
                Next Level <ArrowRight className="w-3.5 h-3.5" />
              </WireButton>
            ) : (
              <WireButton variant="solid" onClick={onExit} className="text-xs">
                All Levels
              </WireButton>
            )}
          </div>
        </div>
      ) : null}

      {outcome === 'lost' ? (
        <div className="border border-ink p-4 space-y-3 text-center">
          <div className="text-xs font-mono uppercase tracking-[0.2em]">Time Up</div>
          <p className="text-xs text-ink/60">
            Solved {correct}/{config.targetCorrect}. Quick breathing reset and try again.
          </p>
          <div className="grid grid-cols-2 gap-2">
            <WireButton onClick={onExit} className="text-xs">
              Levels
            </WireButton>
            <WireButton variant="solid" onClick={resetRound} className="text-xs">
              <RotateCcw className="w-3.5 h-3.5" /> Retry Level
            </WireButton>
          </div>
        </div>
      ) : null}
    </div>
  );
}
