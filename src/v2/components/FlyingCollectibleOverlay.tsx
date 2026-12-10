import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import type { InventoryItemKind } from '../types';

export interface OriginPickupRipple {
  rippleKey: number;
  x: number;
  y: number;
  kind: InventoryItemKind;
}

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
  /** Starting scale matching the floating showcase hero sprite size */
  startScale?: number;
  /** Ending scale matching the inventory dock thumbnail size */
  endScale?: number;
}

interface FlyingCollectibleOverlayProps {
  ripples?: OriginPickupRipple[];
  flights: FlyingCollectible[];
  onRippleDone?: (rippleKey: number) => void;
  onLand: (flightKey: number, itemId: string) => void;
}

const FLIGHT_BOX_SIZE = 128;
const FLIGHT_HALF = FLIGHT_BOX_SIZE / 2;

export default function FlyingCollectibleOverlay({
  ripples = [],
  flights,
  onRippleDone,
  onLand,
}: FlyingCollectibleOverlayProps) {
  if (typeof document === 'undefined' || (flights.length === 0 && ripples.length === 0)) {
    return null;
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[115] pointer-events-none overflow-hidden"
      aria-hidden="true"
    >
      {/* Origin Pickup Sparkle Rings at exact clicked room positions */}
      <AnimatePresence>
        {ripples.map((ripple) => {
          const isKey = ripple.kind === 'key';
          const ringClass = isKey
            ? 'border-amber-300/85 shadow-[0_0_26px_rgba(251,191,36,0.7)]'
            : 'border-cyan-300/85 shadow-[0_0_26px_rgba(34,211,238,0.65)]';

          return (
            <motion.div
              key={`ripple-${ripple.rippleKey}`}
              initial={{
                x: ripple.x - 30,
                y: ripple.y - 30,
                scale: 0.35,
                opacity: 0.95,
              }}
              animate={{
                x: ripple.x - 30,
                y: ripple.y - 30,
                scale: 2.05,
                opacity: 0,
              }}
              transition={{ duration: 0.48, ease: 'easeOut' }}
              onAnimationComplete={() => onRippleDone?.(ripple.rippleKey)}
              className={`fixed top-0 left-0 w-[60px] h-[60px] rounded-full border-2 ${ringClass}`}
            />
          );
        })}
      </AnimatePresence>

      {/* Curved Stow Flights from Showcase Hero Position into Inventory Dock Slot */}
      <AnimatePresence>
        {flights.map((flight) => {
          const isKey = flight.kind === 'key';
          const haloClass = isKey
            ? 'bg-[radial-gradient(circle,rgba(251,191,36,0.44)_0%,rgba(251,191,36,0.12)_48%,transparent_72%)]'
            : 'bg-[radial-gradient(circle,rgba(34,211,238,0.44)_0%,rgba(34,211,238,0.12)_48%,transparent_72%)]';

          const startScale = flight.startScale ?? 1.15;
          const endScale = flight.endScale ?? 0.28;
          const midScale = startScale * 0.72;

          return (
            <motion.div
              key={`flight-${flight.flightKey}`}
              data-testid={`flying-collectible-${flight.itemId}`}
              initial={{
                x: flight.startX - FLIGHT_HALF,
                y: flight.startY - FLIGHT_HALF,
                scale: startScale,
                rotate: 0,
                opacity: 1,
              }}
              animate={{
                x: [
                  flight.startX - FLIGHT_HALF,
                  flight.midX - FLIGHT_HALF,
                  flight.endX - FLIGHT_HALF,
                ],
                y: [
                  flight.startY - FLIGHT_HALF,
                  flight.midY - FLIGHT_HALF,
                  flight.endY - FLIGHT_HALF,
                ],
                scale: [startScale, midScale, endScale],
                rotate: [0, 8, 0],
                opacity: [1, 1, 0.94],
              }}
              transition={{
                duration: 0.52,
                times: [0, 0.45, 1],
                ease: [0.22, 1, 0.36, 1],
              }}
              onAnimationComplete={() => onLand(flight.flightKey, flight.itemId)}
              style={{ width: FLIGHT_BOX_SIZE, height: FLIGHT_BOX_SIZE }}
              className="fixed top-0 left-0 flex items-center justify-center will-change-transform"
            >
              <span
                className={`absolute -inset-4 rounded-full blur-lg ${haloClass}`}
              />
              <img
                src={flight.spriteUrl}
                alt=""
                draggable={false}
                className="relative w-full h-full object-contain drop-shadow-[0_14px_24px_rgba(0,0,0,0.75)] select-none"
              />
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>,
    document.body
  );
}
