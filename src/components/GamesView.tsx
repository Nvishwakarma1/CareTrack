import { useState } from 'react';
import {
  Volume2,
  VolumeX,
  Lock,
  Star,
  Grid3x3,
  Calculator,
  Hash,
  ChevronLeft,
} from 'lucide-react';
import { GameId, GamesProgress } from '../types';
import { TOTAL_GAME_LEVELS } from '../lib/storage';
import { formatDurationMs } from '../lib/date';
import { sfx } from '../lib/sound';
import { WireCard } from './ui/Primitives';
import { MemoryMatchGame } from './games/MemoryMatchGame';
import { MathBlitzGame } from './games/MathBlitzGame';
import { SequenceTapGame } from './games/SequenceTapGame';

interface GameMeta {
  id: GameId;
  title: string;
  subtitle: string;
  bestLabel: (score: number, timeMs?: number) => string;
  icon: typeof Grid3x3;
}

const GAMES: GameMeta[] = [
  {
    id: 'memory',
    title: 'Memory Match',
    subtitle: '2×3 up to 4×5 • tighter moves & shorter previews',
    bestLabel: (score) => (score > 0 ? `${score} moves` : '—'),
    icon: Grid3x3,
  },
  {
    id: 'math',
    title: 'Quick Math Blitz',
    subtitle: '+/− up to two-step expressions • faster timers',
    bestLabel: (score) => (score > 0 ? `${score} pts` : '—'),
    icon: Calculator,
  },
  {
    id: 'sequence',
    title: 'Sequence Tap',
    subtitle: '1–9 up to 1–25 • reshuffles & decoy tiles',
    bestLabel: (_, timeMs) => (timeMs ? formatDurationMs(timeMs) : '—'),
    icon: Hash,
  },
];

export function GamesView({
  games,
  soundEnabled,
  onToggleSound,
  onLevelComplete,
}: {
  games: GamesProgress;
  soundEnabled: boolean;
  onToggleSound: (next: boolean) => void;
  onLevelComplete: (
    gameId: GameId,
    level: number,
    stars: 1 | 2 | 3,
    score: number,
    timeMs: number,
    lowerIsBetter: boolean
  ) => void;
}) {
  const [selectedGame, setSelectedGame] = useState<GameId | null>(null);
  const [activeLevel, setActiveLevel] = useState<number | null>(null);

  const totalStars = GAMES.reduce(
    (sum, g) => sum + games[g.id].reduce((acc, lv) => acc + lv.stars, 0),
    0
  );
  const maxStars = GAMES.length * TOTAL_GAME_LEVELS * 3;

  const headerBar = (
    <div className="flex items-center justify-between gap-2 border-b border-ink/25 pb-2.5">
      <div className="text-[11px] font-mono uppercase tracking-[0.16em] text-ink/70 flex items-center gap-2">
        <Star className="w-3.5 h-3.5 fill-ink text-ink" />
        <span className="tabular-nums">
          {totalStars}/{maxStars} stars
        </span>
      </div>
      <button
        id="btn-games-sound-toggle"
        type="button"
        onClick={() => {
          const next = !soundEnabled;
          onToggleSound(next);
          if (next) {
            window.setTimeout(() => sfx.tap(), 30);
          }
        }}
        className={`h-9 px-3 border text-[11px] font-mono uppercase tracking-wider flex items-center gap-1.5 transition-colors ${
          soundEnabled
            ? 'border-ink bg-ink text-base font-semibold'
            : 'border-ink/40 bg-base text-ink/70'
        }`}
      >
        {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
        Sound: {soundEnabled ? 'ON' : 'OFF'}
      </button>
    </div>
  );

  // Active game play screen
  if (selectedGame && activeLevel !== null) {
    const hasNext = activeLevel < TOTAL_GAME_LEVELS;
    const handleComplete = (stars: 1 | 2 | 3, score: number, timeMs: number) => {
      onLevelComplete(
        selectedGame,
        activeLevel,
        stars,
        score,
        timeMs,
        selectedGame !== 'math'
      );
    };

    return (
      <div className="space-y-4">
        {headerBar}
        {selectedGame === 'memory' ? (
          <MemoryMatchGame
            level={activeLevel}
            hasNextLevel={hasNext}
            onComplete={handleComplete}
            onNextLevel={() => setActiveLevel((l) => (l ? Math.min(TOTAL_GAME_LEVELS, l + 1) : 1))}
            onExit={() => setActiveLevel(null)}
          />
        ) : null}
        {selectedGame === 'math' ? (
          <MathBlitzGame
            level={activeLevel}
            hasNextLevel={hasNext}
            onComplete={handleComplete}
            onNextLevel={() => setActiveLevel((l) => (l ? Math.min(TOTAL_GAME_LEVELS, l + 1) : 1))}
            onExit={() => setActiveLevel(null)}
          />
        ) : null}
        {selectedGame === 'sequence' ? (
          <SequenceTapGame
            level={activeLevel}
            hasNextLevel={hasNext}
            onComplete={handleComplete}
            onNextLevel={() => setActiveLevel((l) => (l ? Math.min(TOTAL_GAME_LEVELS, l + 1) : 1))}
            onExit={() => setActiveLevel(null)}
          />
        ) : null}
      </div>
    );
  }

  // Level selector for chosen game
  if (selectedGame) {
    const meta = GAMES.find((g) => g.id === selectedGame)!;
    const levels = games[selectedGame];
    const gameStars = levels.reduce((acc, lv) => acc + lv.stars, 0);

    return (
      <div className="space-y-4">
        {headerBar}
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              sfx.tap();
              setSelectedGame(null);
            }}
            className="h-9 px-2.5 border border-ink/35 text-xs font-mono flex items-center gap-1 tap-press"
          >
            <ChevronLeft className="w-3.5 h-3.5" /> Games
          </button>
          <span className="text-xs font-mono text-ink/60 tabular-nums">
            {gameStars}/{TOTAL_GAME_LEVELS * 3} stars
          </span>
        </div>

        <div>
          <h2 className="text-lg font-semibold tracking-tight">{meta.title}</h2>
          <p className="text-xs text-ink/55 mt-0.5">{meta.subtitle}</p>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          {levels.map((lv) => (
            <button
              key={lv.level}
              id={`game-${selectedGame}-lv-${lv.level}`}
              type="button"
              disabled={!lv.unlocked}
              onClick={() => {
                sfx.unlockAudio();
                sfx.tap();
                setActiveLevel(lv.level);
              }}
              className={`p-3.5 border text-left space-y-2 transition-colors ${
                lv.unlocked
                  ? 'border-ink/55 bg-base tap-press hover:border-ink'
                  : 'border-ink/20 bg-base text-ink/35 cursor-not-allowed'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-mono font-semibold">LEVEL {lv.level}</span>
                {!lv.unlocked ? (
                  <Lock className="w-3.5 h-3.5 text-ink/35" strokeWidth={1.6} />
                ) : (
                  <div className="flex items-center gap-0.5">
                    {[1, 2, 3].map((s) => (
                      <Star
                        key={s}
                        className={`w-3 h-3 ${
                          s <= lv.stars ? 'fill-ink text-ink' : 'text-ink/25'
                        }`}
                        strokeWidth={1.6}
                      />
                    ))}
                  </div>
                )}
              </div>
              <div className="text-[11px] font-mono text-ink/55">
                {lv.unlocked
                  ? `Best: ${meta.bestLabel(lv.bestScore, lv.bestTimeMs)}`
                  : 'Clear prev to unlock'}
              </div>
            </button>
          ))}
        </div>
      </div>
    );
  }

  // Games Hub
  return (
    <div className="space-y-4">
      {headerBar}

      <div className="space-y-3">
        {GAMES.map((game) => {
          const Icon = game.icon;
          const levels = games[game.id];
          const unlockedCount = levels.filter((l) => l.unlocked).length;
          const gameStars = levels.reduce((acc, l) => acc + l.stars, 0);

          return (
            <button
              key={game.id}
              id={`game-card-${game.id}`}
              type="button"
              onClick={() => {
                sfx.unlockAudio();
                sfx.tap();
                setSelectedGame(game.id);
              }}
              className="w-full text-left"
            >
              <WireCard className="hover:border-ink tap-press space-y-2.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 border border-ink/50 flex items-center justify-center shrink-0">
                      <Icon className="w-5 h-5" strokeWidth={1.6} />
                    </div>
                    <div>
                      <div className="text-[16px] leading-snug text-ink font-semibold tracking-tight">{game.title}</div>
                      <div className="text-xs text-ink/55 mt-0.5 leading-snug">
                        {game.subtitle}
                      </div>
                    </div>
                  </div>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-ink/20 text-[11px] font-mono text-ink/60">
                  <span>
                    Unlocked: {unlockedCount}/{TOTAL_GAME_LEVELS}
                  </span>
                  <span className="flex items-center gap-1 tabular-nums">
                    <Star className="w-3 h-3 fill-ink text-ink" />
                    {gameStars}/{TOTAL_GAME_LEVELS * 3}
                  </span>
                </div>
              </WireCard>
            </button>
          );
        })}
      </div>

      <WireCard className="py-3 text-[11px] text-ink/55 leading-relaxed">
        Tip: Toggle <strong className="text-ink/80">Sound: OFF</strong> in quiet wards. Gentle
        synthesized audio & haptics stay lightweight with zero external audio files.
      </WireCard>
    </div>
  );
}
