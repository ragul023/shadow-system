import React, { useMemo } from 'react';
import { Lottie } from 'lottie-react';
import { useRive } from '@rive-app/react-canvas';
import { useSettings } from '../../context/SettingsContext.jsx';

/**
 * Local Lottie animation: rotating Soul Reaper spiritual-pressure core
 * Works 100% offline with zero external CDN requests.
 */
const SYSTEM_CORE_LOTTIE = {
  v: '5.7.4',
  fr: 30,
  ip: 0,
  op: 90,
  w: 100,
  h: 100,
  nm: 'SoulReaperReiatsuCore',
  ddd: 0,
  assets: [],
  layers: [
    {
      ddd: 0,
      ind: 1,
      ty: 4,
      nm: 'OuterRing',
      sr: 1,
      ks: {
        o: { a: 0, k: 90 },
        r: {
          a: 1,
          k: [
            { t: 0, s: [0], e: [360] },
            { t: 90, s: [360] },
          ],
        },
        p: { a: 0, k: [50, 50, 0] },
        a: { a: 0, k: [0, 0, 0] },
        s: { a: 0, k: [100, 100, 100] },
      },
      shapes: [
        {
          ty: 'gr',
          it: [
            {
              ty: 'sr',
              sy: 1,
              d: 1,
              pt: { a: 0, k: 6 },
              p: { a: 0, k: [0, 0] },
              r: { a: 0, k: 0 },
              ir: { a: 0, k: 28 },
              is: { a: 0, k: 0 },
              or: { a: 0, k: 38 },
              os: { a: 0, k: 0 },
            },
            {
              ty: 'st',
              c: { a: 0, k: [0.88, 0.02, 0, 1] },
              o: { a: 0, k: 100 },
              w: { a: 0, k: 3.5 },
            },
            { ty: 'tr', p: { a: 0, k: [0, 0] }, a: { a: 0, k: [0, 0] }, s: { a: 0, k: [100, 100] }, r: { a: 0, k: 0 }, o: { a: 0, k: 100 } },
          ],
        },
      ],
      ip: 0,
      op: 90,
      st: 0,
    },
    {
      ddd: 0,
      ind: 2,
      ty: 4,
      nm: 'InnerCore',
      sr: 1,
      ks: {
        o: {
          a: 1,
          k: [
            { t: 0, s: [55], e: [100] },
            { t: 45, s: [100], e: [55] },
            { t: 90, s: [55] },
          ],
        },
        r: {
          a: 1,
          k: [
            { t: 0, s: [360], e: [0] },
            { t: 90, s: [0] },
          ],
        },
        p: { a: 0, k: [50, 50, 0] },
        a: { a: 0, k: [0, 0, 0] },
        s: {
          a: 1,
          k: [
            { t: 0, s: [85, 85, 100], e: [108, 108, 100] },
            { t: 45, s: [108, 108, 100], e: [85, 85, 100] },
            { t: 90, s: [85, 85, 100] },
          ],
        },
      },
      shapes: [
        {
          ty: 'gr',
          it: [
            { ty: 'el', p: { a: 0, k: [0, 0] }, s: { a: 0, k: [26, 26] } },
            { ty: 'fl', c: { a: 0, k: [0.04, 0.04, 0.04, 1] }, o: { a: 0, k: 95 } },
            { ty: 'st', c: { a: 0, k: [1, 1, 1, 1] }, o: { a: 0, k: 100 }, w: { a: 0, k: 2 } },
            { ty: 'tr', p: { a: 0, k: [0, 0] }, a: { a: 0, k: [0, 0] }, s: { a: 0, k: [100, 100] }, r: { a: 0, k: 0 }, o: { a: 0, k: 100 } },
          ],
        },
      ],
      ip: 0,
      op: 90,
      st: 0,
    },
  ],
};

export function LottieSystemPulse({ size = 44 }) {
  const { settings } = useSettings();
  const data = useMemo(() => SYSTEM_CORE_LOTTIE, []);

  if (settings.reduced_motion || settings.low_performance_mode) {
    return (
      <div
        style={{
          width: size,
          height: size,
          borderRadius: '50%',
          border: '2px solid var(--holo-blue)',
          boxShadow: '0 0 12px rgba(225,6,0,0.45)',
        }}
      />
    );
  }

  return (
    <div style={{ width: size, height: size, flexShrink: 0 }} aria-hidden="true">
      <Lottie src={data} loop autoplay style={{ width: '100%', height: '100%' }} />
    </div>
  );
}

function RiveCanvasInner({ src, stateMachines, size }) {
  const { RiveComponent, rive } = useRive({
    src,
    stateMachines,
    autoplay: true,
  });

  if (!rive) {
    return <LottieSystemPulse size={size} />;
  }
  return (
    <div style={{ width: size, height: size, flexShrink: 0 }}>
      <RiveComponent />
    </div>
  );
}

/**
 * Rive-powered interactive badge when a `.riv` state-machine asset is supplied
 * (e.g. `/assets/rive/system_orb.riv`), gracefully falling back to LottieSystemPulse.
 */
export function RiveSystemBadge({ src = null, stateMachines = 'State Machine 1', size = 44 }) {
  if (!src) {
    return <LottieSystemPulse size={size} />;
  }
  return <RiveCanvasInner src={src} stateMachines={stateMachines} size={size} />;
}
