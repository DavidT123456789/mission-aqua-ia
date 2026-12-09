import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import type { InventoryItemKind } from '../types';

export interface FlyingCollectible {
  flightKey: number;
  itemId: string;
  spriteUrl: string;
  kind: InventoryItemKind;
  startX: number;
  startY: number;
  midX: number;
  midY: number;
  endX: number;
  endY: number;
}

interface FlyingCollectibleOverlayProps {
  flights: FlyingCollectible[];
  onLand: (flightKey: number, itemId: string) => void;
}

export default function FlyingCollectibleOverlay({
  flights,
  onLand,
}: FlyingCollectibleOverlayProps) {
  if (typeof document === 'undefined' || flights.length === 0) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[115] pointer-events-none overflow-hidden"
      aria-hidden="true"
    >
      <AnimatePresence>
        {flights.map((flight) => {
          const isKey = flight.kind === 'key';
          const haloClass = isKey
            ? 'bg-[radial-gradient(circle,rgba(251,191,36,0.48)_0%,rgba(251,191,36,0.12)_48%,transparent_72%)]'
            : 'bg-[radial-gradient(circle,rgba(34,211,238,0.48)_0%,rgba(34,211,238,0.12)_48%,transparent_72%)]';
          const ringClass = isKey
            ? 'border-amber-300/85 shadow-[0_0_24px_rgba(251,191,36,0.65)]'
            : 'border-cyan-300/85 shadow-[0_0_24px_rgba(34,211,238,0.65)]';

          return (
            <div key={flight.flightKey}>
              {/* Origin Pickup Sparkle Ring at exact room spot */}
              <motion.div
                initial={{
                  x: flight.startX - 28,
                  y: flight.startY - 28,
                  scale: 0.4,
                  opacity: 0.95,
                }}
                animate={{
                  x: flight.startX - 28,
                  y: flight.startY - 28,
                  scale: 1.9,
                  opacity: 0,
                }}
                transition={{ duration: 0.44, ease: 'easeOut' }}
                className={`fixed top-0 left-0 w-14 h-14 rounded-full border-2 ${ringClass}`}
              />

              {/* Flying Illustrated Object Sprite following curved arc into HUD slot */}
              <motion.div
                initial={{
                  x: flight.startX - 44,
                  y: flight.startY - 44,
                  scale: 0.65,
                  rotate: -8,
                  opacity: 0.92,
                }}
                animate={{
                  x: [
                    flight.startX - 44,
                    flight.startX - 44,
                    flight.midX - 44,
                    flight.endX - 44,
                  ],
                  y: [
                    flight.startY - 44,
                    flight.startY - 74,
                    flight.midY - 44,
                    flight.endY - 44,
                  ],
                  scale: [0.65, 1.32, 1.02, 0.44],
                  rotate: [-8, 7, -4, 0],
                  opacity: [0.92, 1, 1, 0.94],
                }}
                transition={{
                  duration: 0.68,
                  times: [0, 0.24, 0.62, 1],
                  ease: [0.22, 1, 0.36, 1],
                }}
                onAnimationComplete={() => onLand(flight.flightKey, flight.itemId)}
                className="fixed top-0 left-0 w-[88px] h-[88px] flex items-center justify-center will-change-transform"
              >
                <span
                  className={`absolute -inset-3 rounded-full blur-md ${haloClass}`}
                />
                <img
                  src={flight.spriteUrl}
                  alt=""
                  draggable={false}
                  className="relative w-full h-full object-contain drop-shadow-[0_12px_22px_rgba(0,0,0,0.75)] select-none"
                />
              </motion.div>
            </div>
          );
        })}
      </AnimatePresence>
    </div>,
    document.body
  );
}
