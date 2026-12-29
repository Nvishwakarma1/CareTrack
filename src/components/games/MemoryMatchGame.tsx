import { useState, useEffect, useMemo, useRef } from 'react';
import { Star, RotateCcw, ArrowRight, ChevronLeft } from 'lucide-react';
import { sfx } from '../../lib/sound';
import { WireButton } from '../ui/Primitives';

interface MemoryConfig {
  cols: number;
  rows: number;
  pairs: number;
  previewMs: number;
  maxMoves: number;
  star3Moves: number;
  star2Moves: number;
}

const SYMBOLS = [
  '◆', '▲', '●', '■', '✚', '★', '◇', '△', '○', '□',
  '◈', '⬟',
];

function getMemoryConfig(level: number): MemoryConfig {
  if (level === 1) return { cols: 3, rows: 2, pairs: 3, previewMs: 2400, maxMoves: 10, star3Moves: 5, star2Moves: 7 };
  if (level === 2) return { cols: 4, rows: 2, pairs: 4, previewMs: 2200, maxMoves: 14, star3Moves: 6, star2Moves: 9 };
  if (level === 3) return { cols: 4, rows: 3, pairs: 6, previewMs: 2200, maxMoves: 20, star3Moves: 10, star2Moves: 14 };
  if (level === 4) return { cols: 4, rows: 3, pairs: 6, previewMs: 1400, maxMoves: 18, star3Moves: 9, star2Moves: 13 };
  if (level === 5) return { cols: 4, rows: 4, pairs: 8, previewMs: 2200, maxMoves: 28, star3Moves: 13, star2Moves: 18 };
  if (level === 6) return { cols: 4, rows: 4, pairs: 8, previewMs: 1400, maxMoves: 24, star3Moves: 12, star2Moves: 16 };
  if (level === 7) return { cols: 4, rows: 4, pairs: 8, previewMs: 900, maxMoves: 22, star3Moves: 12, star2Moves: 16 };
  if (level === 8) return { cols: 5, rows: 4, pairs: 10, previewMs: 2400, maxMoves: 34, star3Moves: 16, star2Moves: 22 };
  if (level === 9) return { cols: 5, rows: 4, pairs: 10, previewMs: 1400, maxMoves: 30, star3Moves: 15, star2Moves: 21 };
  return { cols: 5, rows: 4, pairs: 10, previewMs: 900, maxMoves: 26, star3Moves: 14, star2Moves: 19 };
}

interface CardItem {
  id: number;
  symbol: string;
  matched: boolean;
}

function createDeck(pairs: number): CardItem[] {
  const chosen = SYMBOLS.slice(0, pairs);
  const raw = [...chosen, ...chosen];
  for (let i = raw.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [raw[i], raw[j]] = [raw[j], raw[i]];
  }
  return raw.map((symbol, id) => ({ id, symbol, matched: false }));
}

export function MemoryMatchGame({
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
  const config = useMemo(() => getMemoryConfig(level), [level]);
  const [cards, setCards] = useState<CardItem[]>(() => createDeck(config.pairs));
  const [flipped, setFlipped] = useState<number[]>([]);
  const [previewing, setPreviewing] = useState(true);
  const [moves, setMoves] = useState(0);
  const [locked, setLocked] = useState(false);
  const [outcome, setOutcome] = useState<'playing' | 'won' | 'lost'>('playing');
  const [earnedStars, setEarnedStars] = useState<1 | 2 | 3>(1);
  const [elapsedMs, setElapsedMs] = useState(0);
  const startTimeRef = useRef<number>(Date.now());
  const roundKeyRef = useRef(0);

  const resetRound = () => {
    roundKeyRef.current += 1;
    setCards(createDeck(config.pairs));
    setFlipped([]);
    setMoves(0);
    setLocked(false);
    setOutcome('playing');
    setPreviewing(true);
    setElapsedMs(0);
    startTimeRef.current = Date.now() + config.previewMs;
  };

  useEffect(() => {
    resetRound();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [level]);

  useEffect(() => {
    if (!previewing) return;
    const myRound = roundKeyRef.current;
    const timer = window.setTimeout(() => {
      if (roundKeyRef.current === myRound) {
        setPreviewing(false);
        startTimeRef.current = Date.now();
      }
    }, config.previewMs);
    return () => window.clearTimeout(timer);
  }, [previewing, config.previewMs]);

  const handleCardTap = (index: number) => {
    if (previewing || locked || outcome !== 'playing') return;
    const card = cards[index];
    if (!card || card.matched || flipped.includes(index)) return;

    sfx.flip();
    const nextFlipped = [...flipped, index];
    setFlipped(nextFlipped);

    if (nextFlipped.length < 2) return;

    const nextMoves = moves + 1;
    setMoves(nextMoves);
    setLocked(true);

    const [a, b] = nextFlipped;
    if (cards[a].symbol === cards[b].symbol) {
      window.setTimeout(() => {
        sfx.match();
        const updated = cards.map((c, idx) =>
          idx === a || idx === b ? { ...c, matched: true } : c
        );
        setCards(updated);
        setFlipped([]);
        setLocked(false);

        const allMatched = updated.every((c) => c.matched);
        if (allMatched) {
          const totalMs = Math.max(500, Date.now() - startTimeRef.current);
          const stars: 1 | 2 | 3 =
            nextMoves <= config.star3Moves ? 3 : nextMoves <= config.star2Moves ? 2 : 1;
          setElapsedMs(totalMs);
          setEarnedStars(stars);
          setOutcome('won');
          sfx.levelUp();
          onComplete(stars, nextMoves, totalMs);
        }
      }, 220);
    } else {
      window.setTimeout(() => {
        sfx.wrong();
        setFlipped([]);
        setLocked(false);
        if (nextMoves >= config.maxMoves) {
          setOutcome('lost');
        }
      }, 540);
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
          Memory • L{level} ({config.cols}×{config.rows})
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
          <div className="text-[10px] text-ink/50">MOVES</div>
          <div className="text-sm tabular-nums">
            {moves}/{config.maxMoves}
          </div>
        </div>
        <div className="py-2">
          <div className="text-[10px] text-ink/50">PAIRS</div>
          <div className="text-sm tabular-nums">
            {cards.filter((c) => c.matched).length / 2}/{config.pairs}
          </div>
        </div>
        <div className="py-2">
          <div className="text-[10px] text-ink/50">STATUS</div>
          <div className="text-xs mt-0.5">{previewing ? 'MEMORIZE' : 'PLAY'}</div>
        </div>
      </div>

      {/* Grid */}
      <div
        className="grid gap-2 mx-auto"
        style={{
          gridTemplateColumns: `repeat(${config.cols}, minmax(0, 1fr))`,
        }}
      >
        {cards.map((card, idx) => {
          const isRevealed = previewing || card.matched || flipped.includes(idx);
          return (
            <button
              key={card.id}
              type="button"
              onClick={() => handleCardTap(idx)}
              disabled={previewing || card.matched || outcome !== 'playing'}
              aria-label={isRevealed ? `Card ${card.symbol}` : 'Hidden card'}
              className={`aspect-square border text-2xl sm:text-3xl flex items-center justify-center transition-colors select-none ${
                card.matched
                  ? 'border-ink/30 bg-base text-ink/40'
                  : isRevealed
                  ? 'border-ink bg-ink text-base font-bold'
                  : 'border-ink/50 bg-base text-ink/30 tap-press hover:border-ink'
              }`}
            >
              {isRevealed ? card.symbol : '·'}
            </button>
          );
        })}
      </div>

      {outcome === 'playing' && previewing ? (
        <div className="text-center text-xs font-mono text-ink/60">
          Memorize the pairs ({(config.previewMs / 1000).toFixed(1)}s preview)...
        </div>
      ) : null}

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
            {moves} moves • {(elapsedMs / 1000).toFixed(1)}s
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
          <div className="text-xs font-mono uppercase tracking-[0.2em]">Out of Moves</div>
          <p className="text-xs text-ink/60">
            Move limit reached ({config.maxMoves}). Try once more!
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
