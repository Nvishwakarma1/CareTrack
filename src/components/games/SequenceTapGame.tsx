import { useState, useEffect, useMemo, useRef } from 'react';
import { Star, RotateCcw, ArrowRight, ChevronLeft } from 'lucide-react';
import { sfx } from '../../lib/sound';
import { WireButton } from '../ui/Primitives';

interface SequenceConfig {
  cols: number;
  maxNumber: number;
  timeLimitSec: number;
  shuffleEvery: number; // 0 = no reshuffle
  decoys: number;       // extra dummy tiles with ×/— markers
  star3Sec: number;
  star2Sec: number;
}

function getSequenceConfig(level: number): SequenceConfig {
  if (level === 1) return { cols: 3, maxNumber: 9, timeLimitSec: 30, shuffleEvery: 0, decoys: 0, star3Sec: 12, star2Sec: 20 };
  if (level === 2) return { cols: 4, maxNumber: 12, timeLimitSec: 32, shuffleEvery: 0, decoys: 0, star3Sec: 16, star2Sec: 24 };
  if (level === 3) return { cols: 4, maxNumber: 12, timeLimitSec: 28, shuffleEvery: 5, decoys: 0, star3Sec: 15, star2Sec: 22 };
  if (level === 4) return { cols: 4, maxNumber: 16, timeLimitSec: 40, shuffleEvery: 0, decoys: 0, star3Sec: 22, star2Sec: 32 };
  if (level === 5) return { cols: 4, maxNumber: 16, timeLimitSec: 38, shuffleEvery: 6, decoys: 0, star3Sec: 22, star2Sec: 31 };
  if (level === 6) return { cols: 5, maxNumber: 20, timeLimitSec: 48, shuffleEvery: 0, decoys: 0, star3Sec: 28, star2Sec: 39 };
  if (level === 7) return { cols: 5, maxNumber: 20, timeLimitSec: 48, shuffleEvery: 5, decoys: 0, star3Sec: 30, star2Sec: 40 };
  if (level === 8) return { cols: 5, maxNumber: 25, timeLimitSec: 60, shuffleEvery: 0, decoys: 0, star3Sec: 36, star2Sec: 49 };
  if (level === 9) return { cols: 5, maxNumber: 22, timeLimitSec: 58, shuffleEvery: 5, decoys: 3, star3Sec: 35, star2Sec: 48 };
  return { cols: 5, maxNumber: 25, timeLimitSec: 62, shuffleEvery: 4, decoys: 0, star3Sec: 38, star2Sec: 52 };
}

interface SeqTile {
  key: string;
  value: number | null; // null = decoy
  label: string;
  done: boolean;
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function buildTiles(config: SequenceConfig): SeqTile[] {
  const tiles: SeqTile[] = Array.from({ length: config.maxNumber }, (_, i) => ({
    key: `n_${i + 1}`,
    value: i + 1,
    label: String(i + 1),
    done: false,
  }));
  const decoyLabels = ['0', '99', '—'];
  for (let i = 0; i < config.decoys; i++) {
    tiles.push({
      key: `d_${i}`,
      value: null,
      label: decoyLabels[i % decoyLabels.length],
      done: false,
    });
  }
  return shuffle(tiles);
}

export function SequenceTapGame({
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
  const config = useMemo(() => getSequenceConfig(level), [level]);
  const [tiles, setTiles] = useState<SeqTile[]>(() => buildTiles(config));
  const [nextExpected, setNextExpected] = useState(1);
  const [mistakes, setMistakes] = useState(0);
  const [timeLeft, setTimeLeft] = useState(config.timeLimitSec);
  const [outcome, setOutcome] = useState<'playing' | 'won' | 'lost'>('playing');
  const [earnedStars, setEarnedStars] = useState<1 | 2 | 3>(1);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [wrongKey, setWrongKey] = useState<string | null>(null);
  const lastTickSecRef = useRef(-1);
  const startTimeRef = useRef(Date.now());

  const resetRound = () => {
    setTiles(buildTiles(config));
    setNextExpected(1);
    setMistakes(0);
    setTimeLeft(config.timeLimitSec);
    setOutcome('playing');
    setElapsedMs(0);
    setWrongKey(null);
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

  const handleTileTap = (tile: SeqTile) => {
    if (outcome !== 'playing' || tile.done) return;
    if (tile.value === nextExpected) {
      sfx.tap();
      let updated = tiles.map((t) => (t.key === tile.key ? { ...t, done: true } : t));

      if (nextExpected >= config.maxNumber) {
        setTiles(updated);
        const totalMs = Math.max(500, Date.now() - startTimeRef.current);
        const sec = totalMs / 1000;
        const stars: 1 | 2 | 3 =
          sec <= config.star3Sec && mistakes <= 1 ? 3 : sec <= config.star2Sec ? 2 : 1;
        setElapsedMs(totalMs);
        setEarnedStars(stars);
        setOutcome('won');
        sfx.levelUp();
        onComplete(stars, Math.round(totalMs), totalMs);
        return;
      }

      if (config.shuffleEvery > 0 && nextExpected % config.shuffleEvery === 0) {
        updated = shuffle(updated);
      }

      setTiles(updated);
      setNextExpected(nextExpected + 1);
    } else {
      sfx.wrong();
      setMistakes((m) => m + 1);
      setWrongKey(tile.key);
      window.setTimeout(() => setWrongKey((k) => (k === tile.key ? null : k)), 240);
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
          Sequence • L{level} (1–{config.maxNumber})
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
          <div className="text-[10px] text-ink/50">TAP NEXT</div>
          <div className="text-lg font-bold tabular-nums leading-tight">{nextExpected}</div>
        </div>
        <div className={`py-2 ${timeLeft <= 5 && outcome === 'playing' ? 'bg-ink text-base font-bold' : ''}`}>
          <div className={`text-[10px] ${timeLeft <= 5 && outcome === 'playing' ? 'text-base/75' : 'text-ink/50'}`}>
            TIMER
          </div>
          <div className="text-sm tabular-nums mt-0.5">{timeLeft}s</div>
        </div>
        <div className="py-2">
          <div className="text-[10px] text-ink/50">MISS</div>
          <div className="text-sm tabular-nums mt-0.5">{mistakes}</div>
        </div>
      </div>

      {config.shuffleEvery > 0 || config.decoys > 0 ? (
        <div className="text-[11px] font-mono text-center text-ink/55">
          {config.shuffleEvery > 0 ? `Reshuffles every ${config.shuffleEvery} taps` : ''}
          {config.shuffleEvery > 0 && config.decoys > 0 ? ' • ' : ''}
          {config.decoys > 0 ? `${config.decoys} decoy tiles` : ''}
        </div>
      ) : null}

      {/* Tile grid */}
      <div
        className="grid gap-2 mx-auto"
        style={{ gridTemplateColumns: `repeat(${config.cols}, minmax(0, 1fr))` }}
      >
        {tiles.map((tile) => (
          <button
            key={tile.key}
            type="button"
            disabled={tile.done || outcome !== 'playing'}
            onClick={() => handleTileTap(tile)}
            className={`aspect-square border font-mono text-lg sm:text-xl font-semibold tabular-nums flex items-center justify-center transition-colors select-none ${
              tile.done
                ? 'border-ink/15 bg-base text-ink/20'
                : wrongKey === tile.key
                ? 'border-ink bg-ink text-base'
                : tile.value === null
                ? 'border-ink/35 border-dashed bg-base text-ink/55 tap-press'
                : 'border-ink/60 bg-base text-ink tap-press hover:border-ink'
            }`}
          >
            {tile.label}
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
            Time {(elapsedMs / 1000).toFixed(1)}s • {mistakes} miss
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
            Reached {nextExpected - 1}/{config.maxNumber}. Keep eyes sweeping row by row!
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
