import React, { useEffect, useState } from 'react';
import {
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
  type MotionValue,
} from 'motion/react';
import type { ParallaxLayer } from '../types';
import { clamp, computeLayerOffset, computeSafeLayerScale } from '../utils/parallaxMath';

interface ParallaxPlaneProps {
  layer: ParallaxLayer;
  smoothX: MotionValue<number>;
  smoothY: MotionValue<number>;
  maxShiftX: number;
  maxShiftY: number;
  reducedMotion: boolean;
  onLayerError: () => void;
}

function ParallaxPlane({
  layer,
  smoothX,
  smoothY,
  maxShiftX,
  maxShiftY,
  reducedMotion,
  onLayerError,
}: ParallaxPlaneProps) {
  const x = useTransform(smoothX, (nx) =>
    reducedMotion ? 0 : computeLayerOffset(nx, maxShiftX, layer.depth)
  );
  const y = useTransform(smoothY, (ny) =>
    reducedMotion ? 0 : computeLayerOffset(ny, maxShiftY, layer.depth)
  );

  const safeScale = reducedMotion
    ? 1
    : computeSafeLayerScale(Math.max(maxShiftX, maxShiftY), layer.depth, 720, layer.scale);

  return (
    <motion.img
      src={layer.src}
      alt=""
      aria-hidden="true"
      draggable={false}
      onError={onLayerError}
      style={{
        x,
        y,
        scale: safeScale,
        opacity: layer.opacity ?? 1,
        willChange: reducedMotion ? undefined : 'transform',
      }}
      className={`absolute inset-0 w-full h-full object-cover object-center pointer-events-none select-none ${layer.className ?? ''}`}
    />
  );
}

export interface ParallaxBackdrop25DProps {
  layers: ParallaxLayer[];
  fallbackSrc: string;
  maxShiftX?: number;
  maxShiftY?: number;
  /** Index de calque après lequel injecter betweenLayersSlot (ex: 0 = entre fond et plan moyen) */
  betweenLayerIndex?: number;
  betweenLayersSlot?: React.ReactNode;
  onFallbackError?: () => void;
  className?: string;
  children?: React.ReactNode;
}

export default function ParallaxBackdrop25D({
  layers,
  fallbackSrc,
  maxShiftX = 18,
  maxShiftY = 10,
  betweenLayerIndex,
  betweenLayersSlot,
  onFallbackError,
  className = '',
  children,
}: ParallaxBackdrop25DProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const [hasLayerError, setHasLayerError] = useState(false);

  const pointerX = useMotionValue(0);
  const pointerY = useMotionValue(0);

  const smoothX = useSpring(pointerX, { stiffness: 110, damping: 24, mass: 0.7 });
  const smoothY = useSpring(pointerY, { stiffness: 110, damping: 24, mass: 0.7 });

  useEffect(() => {
    if (prefersReducedMotion || hasLayerError || layers.length === 0) {
      pointerX.set(0);
      pointerY.set(0);
      return;
    }

    const resetPointer = () => {
      pointerX.set(0);
      pointerY.set(0);
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      if (vw <= 0 || vh <= 0) return;
      pointerX.set(clamp(e.clientX / vw - 0.5, -0.5, 0.5));
      pointerY.set(clamp(e.clientY / vh - 0.5, -0.5, 0.5));
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    document.addEventListener('mouseleave', resetPointer);
    window.addEventListener('blur', resetPointer);

    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('mouseleave', resetPointer);
      window.removeEventListener('blur', resetPointer);
    };
  }, [prefersReducedMotion, hasLayerError, layers.length, pointerX, pointerY]);

  const useFallback = hasLayerError || layers.length === 0;

  return (
    <div className={className}>
      {useFallback ? (
        <img
          src={fallbackSrc}
          alt=""
          aria-hidden="true"
          draggable={false}
          onError={onFallbackError}
          className="w-full h-full object-cover object-center"
        />
      ) : (
        layers.map((layer, index) => (
          <React.Fragment key={layer.id}>
            <ParallaxPlane
              layer={layer}
              smoothX={smoothX}
              smoothY={smoothY}
              maxShiftX={maxShiftX}
              maxShiftY={maxShiftY}
              reducedMotion={prefersReducedMotion}
              onLayerError={() => setHasLayerError(true)}
            />
            {betweenLayersSlot && betweenLayerIndex === index && betweenLayersSlot}
          </React.Fragment>
        ))
      )}
      {children}
    </div>
  );
}
