import { lazy, Suspense } from 'react';
import type { Evaluation } from '../../constants';
import PointAndClickRoom from '../components/PointAndClickRoom';
import { ROOM_CONFIGS } from '../data/roomRegistry';
import type { PlayableLevel, RoomId } from '../types';

export const ROOM_LEVEL_LOADERS = {
  1: () => import('../../levels/Level1'),
  2: () => import('../../levels/Level2'),
  3: () => import('../../levels/Level3'),
  4: () => import('../../levels/Level4'),
  5: () => import('../../levels/Level5'),
  6: () => import('../../levels/Level6'),
  7: () => import('../../levels/Level7'),
  8: () => import('../../levels/Level8'),
  9: () => import('../../levels/Level9'),
  10: () => import('../../levels/Level10'),
  11: () => import('../../levels/Level11'),
  12: () => import('../../levels/Level12'),
  13: () => import('../../levels/Level13'),
} as const;

export function preloadRoomLevel(target: number) {
  const loader = ROOM_LEVEL_LOADERS[target as keyof typeof ROOM_LEVEL_LOADERS];
  if (loader) {
    loader().catch(() => {});
  }
}

const Level1 = lazy(ROOM_LEVEL_LOADERS[1]);
const Level2 = lazy(ROOM_LEVEL_LOADERS[2]);
const Level3 = lazy(ROOM_LEVEL_LOADERS[3]);
const Level4 = lazy(ROOM_LEVEL_LOADERS[4]);
const Level5 = lazy(ROOM_LEVEL_LOADERS[5]);
const Level6 = lazy(ROOM_LEVEL_LOADERS[6]);
const Level7 = lazy(ROOM_LEVEL_LOADERS[7]);
const Level8 = lazy(ROOM_LEVEL_LOADERS[8]);
const Level9 = lazy(ROOM_LEVEL_LOADERS[9]);
const Level10 = lazy(ROOM_LEVEL_LOADERS[10]);
const Level11 = lazy(ROOM_LEVEL_LOADERS[11]);
const Level12 = lazy(ROOM_LEVEL_LOADERS[12]);
const Level13 = lazy(ROOM_LEVEL_LOADERS[13]);

function DiegeticLoadingFallback() {
  return (
    <div className="py-12 flex flex-col items-center justify-center gap-3">
      <div className="w-7 h-7 border-2 border-cyan-500/30 border-t-cyan-400 rounded-full animate-spin" />
      <span className="font-mono text-xs uppercase tracking-widest text-slate-400">
        Initialisation du poste…
      </span>
    </div>
  );
}

interface MissionRoom25DProps {
  roomId: RoomId;
  currentLevel: PlayableLevel;
  roomDone: boolean;
  visitMode?: boolean;
  levelAttemptKey: number;
  collectedItems: string[];
  usedItemIds?: string[];
  roomScanCount?: number;
  midActHealCueKey?: number;
  onCollectItem: (itemId: string) => void;
  onUseItem?: (itemId: string) => void;
  onRoomScan?: (costPoints: number) => void;
  onPuzzleScore: (points: number, water: number) => void;
  onPuzzleMistake: () => void;
  onPuzzleComplete: (solvedLevel: PlayableLevel) => void;
  onExitRoom: () => void;
  onReturnToActiveMission?: () => void;
  isDevMode: boolean;
  isMuted: boolean;
  isTabHidden?: boolean;
  // Level 13 Innovation Lab props
  nickname: string;
  finalEvaluation: Evaluation | null;
  finalImageUrl: string | null;
  finalLabWaterMl: number | null;
  onFinalizeLab: (
    evaluation: Evaluation | null,
    imageUrl: string | null,
    labWaterMl?: number | null
  ) => void;
}

export default function MissionRoom25D({
  roomId,
  currentLevel,
  roomDone,
  visitMode = false,
  levelAttemptKey,
  collectedItems,
  usedItemIds = [],
  roomScanCount = 0,
  midActHealCueKey = 0,
  onCollectItem,
  onUseItem,
  onRoomScan,
  onPuzzleScore,
  onPuzzleMistake,
  onPuzzleComplete,
  onExitRoom,
  onReturnToActiveMission,
  isDevMode,
  isMuted,
  isTabHidden = false,
  nickname,
  finalEvaluation,
  finalImageUrl,
  finalLabWaterMl,
  onFinalizeLab,
}: MissionRoom25DProps) {
  const room = ROOM_CONFIGS[roomId];

  return (
    <PointAndClickRoom
      room={room}
      currentLevel={currentLevel}
      roomDone={roomDone}
      visitMode={visitMode}
      levelAttemptKey={levelAttemptKey}
      collectedItems={collectedItems}
      usedItemIds={usedItemIds}
      roomScanCount={roomScanCount}
      midActHealCueKey={midActHealCueKey}
      onCollectItem={onCollectItem}
      onUseItem={onUseItem}
      onRoomScan={onRoomScan}
      onPuzzleComplete={onPuzzleComplete}
      onExitRoom={onExitRoom}
      onReturnToActiveMission={onReturnToActiveMission}
      isDevMode={isDevMode}
      isMuted={isMuted}
      isTabHidden={isTabHidden}
      renderPuzzle={({ level, onSolvedStateChange, onComplete }) => {
        const commonProps = {
          diegeticMode: true,
          onSolvedStateChange,
          onComplete,
          onScoreUpdate: onPuzzleScore,
          onMistake: onPuzzleMistake,
        };

        return (
          <Suspense fallback={<DiegeticLoadingFallback />}>
            {level === 1 && <Level1 key={`diegetic-l1-${levelAttemptKey}`} {...commonProps} />}
            {level === 2 && <Level2 key={`diegetic-l2-${levelAttemptKey}`} {...commonProps} />}
            {level === 3 && <Level3 key={`diegetic-l3-${levelAttemptKey}`} {...commonProps} />}
            {level === 4 && <Level4 key={`diegetic-l4-${levelAttemptKey}`} {...commonProps} />}
            {level === 5 && <Level5 key={`diegetic-l5-${levelAttemptKey}`} {...commonProps} />}
            {level === 6 && <Level6 key={`diegetic-l6-${levelAttemptKey}`} {...commonProps} />}
            {level === 7 && <Level7 key={`diegetic-l7-${levelAttemptKey}`} {...commonProps} />}
            {level === 8 && <Level8 key={`diegetic-l8-${levelAttemptKey}`} {...commonProps} />}
            {level === 9 && <Level9 key={`diegetic-l9-${levelAttemptKey}`} {...commonProps} />}
            {level === 10 && <Level10 key={`diegetic-l10-${levelAttemptKey}`} {...commonProps} />}
            {level === 11 && <Level11 key={`diegetic-l11-${levelAttemptKey}`} {...commonProps} />}
            {level === 12 && <Level12 key={`diegetic-l12-${levelAttemptKey}`} {...commonProps} />}
            {level === 13 && (
              <Level13
                key={`diegetic-l13-${levelAttemptKey}`}
                diegeticMode
                onSolvedStateChange={onSolvedStateChange}
                onComplete={onComplete}
                onScoreUpdate={onPuzzleScore}
                nickname={nickname}
                initialEvaluation={finalEvaluation}
                initialImageUrl={finalImageUrl}
                initialLabWaterMl={finalLabWaterMl}
                onFinalize={onFinalizeLab}
                isDevMode={isDevMode}
              />
            )}
          </Suspense>
        );
      }}
    />
  );
}
