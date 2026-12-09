import Level1 from '../../levels/Level1';
import Level2 from '../../levels/Level2';
import Level3 from '../../levels/Level3';
import PointAndClickRoom from '../components/PointAndClickRoom';
import { ROOM_CONFIGS } from '../data/roomRegistry';

interface Act1PumpingRoomProps {
  currentLevel: 1 | 2 | 3;
  act1Done: boolean;
  visitMode?: boolean;
  levelAttemptKey: number;
  collectedItems: string[];
  onCollectItem: (itemId: string) => void;
  onPuzzleScore: (points: number, water: number) => void;
  onPuzzleMistake: () => void;
  onPuzzleComplete: (solvedLevel: 1 | 2 | 3) => void;
  onExitRoomToAct2: () => void;
  onReturnToActiveMission?: () => void;
  isDevMode: boolean;
  isMuted: boolean;
  isTabHidden?: boolean;
}

export default function Act1PumpingRoom({
  currentLevel,
  act1Done,
  visitMode = false,
  levelAttemptKey,
  collectedItems,
  onCollectItem,
  onPuzzleScore,
  onPuzzleMistake,
  onPuzzleComplete,
  onExitRoomToAct2,
  onReturnToActiveMission,
  isDevMode,
  isMuted,
  isTabHidden = false,
}: Act1PumpingRoomProps) {
  return (
    <PointAndClickRoom
      room={ROOM_CONFIGS.salle1}
      currentLevel={currentLevel}
      roomDone={act1Done}
      visitMode={visitMode}
      levelAttemptKey={levelAttemptKey}
      collectedItems={collectedItems}
      onCollectItem={onCollectItem}
      onPuzzleComplete={(solved) => onPuzzleComplete(solved as 1 | 2 | 3)}
      onExitRoom={onExitRoomToAct2}
      onReturnToActiveMission={onReturnToActiveMission}
      isDevMode={isDevMode}
      isMuted={isMuted}
      isTabHidden={isTabHidden}
      renderPuzzle={({ level, onSolvedStateChange, onComplete }) => {
        if (level === 1) {
          return (
            <Level1
              key={`diegetic-l1-${levelAttemptKey}`}
              diegeticMode
              onSolvedStateChange={onSolvedStateChange}
              onComplete={onComplete}
              onScoreUpdate={onPuzzleScore}
              onMistake={onPuzzleMistake}
            />
          );
        }
        if (level === 2) {
          return (
            <Level2
              key={`diegetic-l2-${levelAttemptKey}`}
              diegeticMode
              onSolvedStateChange={onSolvedStateChange}
              onComplete={onComplete}
              onScoreUpdate={onPuzzleScore}
              onMistake={onPuzzleMistake}
            />
          );
        }
        return (
          <Level3
            key={`diegetic-l3-${levelAttemptKey}`}
            diegeticMode
            onSolvedStateChange={onSolvedStateChange}
            onComplete={onComplete}
            onScoreUpdate={onPuzzleScore}
            onMistake={onPuzzleMistake}
          />
        );
      }}
    />
  );
}
