import React, { useEffect, useRef, useState } from 'react';
import { Fingerprint, GraduationCap, MessageSquare } from 'lucide-react';
import {
  HERO_ORBIT_CARDS,
  ORBIT_A_TILT_DEG,
  ORBIT_B_TILT_DEG,
  OrbitCardSpec,
  advanceOrbitAngle,
  computeOrbitGeometry,
  computeTiltedEllipsePoint,
} from '../utils/heroOrbitLogic.ts';
import { toSafeMediaUrl } from '../utils/securityUtils.ts';

export const DEFAULT_HERO_LOGO_URL =
  '/assets/aistudio/WhatsApp_Image_2026-11-03_at_13.42.32_0f576b48.jpeg';

interface HeroOrbitProps {
  logoUrl?: string;
}

function renderCardIcon(iconKey: OrbitCardSpec['iconKey']) {
  switch (iconKey) {
    case 'fingerprint':
      return <Fingerprint className="w-4 h-4 min-[901px]:w-5 min-[901px]:h-5" aria-hidden="true" />;
    case 'message':
      return <MessageSquare className="w-4 h-4 min-[901px]:w-5 min-[901px]:h-5" aria-hidden="true" />;
    case 'odia':
      return (
        <span
          aria-hidden="true"
          className="text-base min-[901px]:text-lg font-extrabold leading-none select-none"
        >
          ଓ
        </span>
      );
    case 'graduation':
      return <GraduationCap className="w-4 h-4 min-[901px]:w-5 min-[901px]:h-5" aria-hidden="true" />;
  }
}

export const HeroOrbit: React.FC<HeroOrbitProps> = ({
  logoUrl = DEFAULT_HERO_LOGO_URL,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<Array<HTMLDivElement | null>>([]);
  const anglesRef = useRef<number[]>(HERO_ORBIT_CARDS.map((card) => card.initialAngleRad));
  const hoveredIndexRef = useRef<number | null>(null);

  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [stageSize, setStageSize] = useState<{ width: number; height: number }>({
    width: 520,
    height: 480,
  });
  const stageSizeRef = useRef<{ width: number; height: number }>({
    width: 520,
    height: 480,
  });

  // Track stage size on mount & resize (ResizeObserver + window resize)
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;

    const measure = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const next = { width: rect.width, height: rect.height };
        stageSizeRef.current = next;
        setStageSize((prev) =>
          Math.abs(prev.width - next.width) < 0.5 && Math.abs(prev.height - next.height) < 0.5
            ? prev
            : next
        );
      }
    };

    measure();

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(measure);
      observer.observe(el);
    }
    window.addEventListener('resize', measure, { passive: true });

    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, []);

  const rawGeometry = computeOrbitGeometry(stageSize.width, stageSize.height);
  const effectiveRy =
    stageSize.width < 500
      ? Math.max(rawGeometry.ry, stageSize.height * 0.31)
      : rawGeometry.ry;
  const geometry = { ...rawGeometry, ry: effectiveRy };

  // Persistent mount-once RAF animation loop so resizes, Windows Battery Saver,
  // or OS animation-effects settings never freeze the solar-system orbit on any laptop.
  useEffect(() => {
    const applyCardTransforms = () => {
      const { width, height } = stageSizeRef.current;
      const baseGeo = computeOrbitGeometry(width, height);
      const geo = {
        ...baseGeo,
        ry: width < 500 ? Math.max(baseGeo.ry, height * 0.31) : baseGeo.ry,
      };

      for (let i = 0; i < HERO_ORBIT_CARDS.length; i += 1) {
        const node = cardRefs.current[i];
        if (!node) continue;
        const spec = HERO_ORBIT_CARDS[i];
        const point = computeTiltedEllipsePoint({
          cx: geo.cx,
          cy: geo.cy,
          rx: geo.rx,
          ry: geo.ry,
          angleRad: anglesRef.current[i],
          tiltDeg: spec.tiltDeg,
        });
        let renderX = point.x;
        if (width < 460) {
          const cardWidth = node.offsetWidth || Math.min(180, width * 0.46);
          const halfCard = cardWidth / 2;
          const minX = Math.max(halfCard - 4, 0);
          const maxX = Math.min(width - halfCard + 4, width);
          if (minX <= maxX) {
            renderX = Math.max(minX, Math.min(maxX, renderX));
          }
        }
        node.style.transform = `translate3d(${renderX.toFixed(2)}px, ${point.y.toFixed(2)}px, 0) translate(-50%, -50%)`;
      }
    };

    applyCardTransforms();

    let rafId = 0;
    let lastTimestamp: number | null = null;
    let cancelled = false;
    let isInViewport = true;

    const scheduleNextFrame = () => {
      if (cancelled || rafId !== 0) return;
      if (!isInViewport || document.visibilityState !== 'visible') return;
      rafId = window.requestAnimationFrame(tick);
    };

    const stopLoop = () => {
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      lastTimestamp = null;
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        lastTimestamp = null;
        scheduleNextFrame();
      } else {
        stopLoop();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    let observer: IntersectionObserver | null = null;
    const stageEl = stageRef.current;
    if (stageEl && typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(
        (entries) => {
          const visible = entries.some((entry) => entry.isIntersecting);
          isInViewport = visible;
          if (visible) {
            lastTimestamp = null;
            scheduleNextFrame();
          } else {
            stopLoop();
          }
        },
        { threshold: 0.01 }
      );
      observer.observe(stageEl);
    }

    const tick = (now: number) => {
      rafId = 0;
      if (cancelled || !isInViewport || document.visibilityState !== 'visible') return;
      const timestamp = Number.isFinite(now) ? now : Date.now();
      if (lastTimestamp === null) {
        lastTimestamp = timestamp;
      }
      const rawDelta = (timestamp - lastTimestamp) / 1000;
      const deltaSeconds = rawDelta > 0 ? Math.min(0.1, rawDelta) : 0;
      lastTimestamp = timestamp;

      // Keep smooth gentle orbit running on all laptops (slightly calmer if OS reduced-motion is set)
      const prefersReduced =
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const speedScale = prefersReduced ? 0.65 : 1;

      if (deltaSeconds > 0) {
        for (let i = 0; i < HERO_ORBIT_CARDS.length; i += 1) {
          const spec = HERO_ORBIT_CARDS[i];
          anglesRef.current[i] = advanceOrbitAngle({
            currentAngleRad: anglesRef.current[i],
            deltaSeconds: deltaSeconds * speedScale,
            periodSeconds: spec.periodSeconds,
            direction: spec.direction,
            paused: hoveredIndexRef.current === i,
          });
        }
      }

      applyCardTransforms();
      scheduleNextFrame();
    };

    scheduleNextFrame();

    return () => {
      cancelled = true;
      stopLoop();
      observer?.disconnect();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  const handleCardHoverStart = (index: number) => {
    hoveredIndexRef.current = index;
    setHoveredIndex(index);
  };

  const handleCardHoverEnd = (index: number) => {
    if (hoveredIndexRef.current === index) {
      hoveredIndexRef.current = null;
    }
    setHoveredIndex((prev) => (prev === index ? null : prev));
  };

  return (
    <div
      ref={stageRef}
      data-testid="hero-orbit-stage"
      className="hero-orbit-stage relative w-full overflow-visible select-none"
    >
      {/* Soft radial green glow behind the stage (~92% coverage) */}
      <div
        aria-hidden="true"
        className="hero-orbit-glow pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[92%] h-[92%] rounded-full z-0"
      />

      {/* Dashed Elliptical Orbits SVG Layer (X-shaped +28° / -28° with theme-adaptive palette gradients) */}
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 w-full h-full overflow-visible z-10"
        viewBox={`0 0 ${Math.max(1, stageSize.width)} ${Math.max(1, stageSize.height)}`}
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id="heroOrbitTrackAGradient" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="var(--orbit-track-a-start)" />
            <stop offset="50%" stopColor="var(--orbit-track-a-mid)" />
            <stop offset="100%" stopColor="var(--orbit-track-a-end)" />
          </linearGradient>
          <linearGradient id="heroOrbitTrackBGradient" x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="var(--orbit-track-b-start)" />
            <stop offset="50%" stopColor="var(--orbit-track-b-mid)" />
            <stop offset="100%" stopColor="var(--orbit-track-b-end)" />
          </linearGradient>
        </defs>
        <ellipse
          data-testid="hero-orbit-track-a"
          cx={geometry.cx}
          cy={geometry.cy}
          rx={geometry.rx}
          ry={geometry.ry}
          fill="none"
          stroke="url(#heroOrbitTrackAGradient)"
          strokeWidth={1.75}
          strokeDasharray="6 7"
          strokeLinecap="round"
          transform={`rotate(${ORBIT_A_TILT_DEG} ${geometry.cx} ${geometry.cy})`}
        />
        <ellipse
          data-testid="hero-orbit-track-b"
          cx={geometry.cx}
          cy={geometry.cy}
          rx={geometry.rx}
          ry={geometry.ry}
          fill="none"
          stroke="url(#heroOrbitTrackBGradient)"
          strokeWidth={1.75}
          strokeDasharray="6 7"
          strokeLinecap="round"
          transform={`rotate(${ORBIT_B_TILT_DEG} ${geometry.cx} ${geometry.cy})`}
        />
      </svg>

      {/* Four Orbiting Feature Cards (distinct Cyan, Emerald, Indigo, Amber palettes) */}
      {HERO_ORBIT_CARDS.map((card, index) => {
        const isPaused = hoveredIndex === index;
        return (
          <div
            key={card.id}
            ref={(el) => {
              cardRefs.current[index] = el;
            }}
            role="group"
            tabIndex={0}
            aria-label={card.ariaLabel}
            data-testid={`hero-orbit-card-${card.id}`}
            data-theme={card.theme}
            onMouseEnter={() => handleCardHoverStart(index)}
            onMouseLeave={() => handleCardHoverEnd(index)}
            onFocus={() => handleCardHoverStart(index)}
            onBlur={() => handleCardHoverEnd(index)}
            className={`hero-orbit-card hero-orbit-theme-${card.theme} absolute top-0 left-0 z-20 flex items-center gap-2 min-[541px]:gap-2.5 min-[901px]:gap-3 rounded-[16px] overflow-hidden transition-shadow duration-200 focus:outline-none ${
              isPaused ? 'hero-orbit-card-hovered' : ''
            }`}
          >
            {/* Precision per-card themed luminous edges & curved corner accents */}
            <span aria-hidden="true" className="hero-orbit-card-sheen" />
            <span aria-hidden="true" className="hero-orbit-edge-top" />
            <span aria-hidden="true" className="hero-orbit-edge-bottom" />
            <span aria-hidden="true" className="hero-orbit-corner hero-orbit-corner-tl" />
            <span aria-hidden="true" className="hero-orbit-corner hero-orbit-corner-tr" />
            <span aria-hidden="true" className="hero-orbit-corner hero-orbit-corner-bl" />
            <span aria-hidden="true" className="hero-orbit-corner hero-orbit-corner-br" />

            <div className="hero-orbit-icon relative z-10 w-7 h-7 min-[541px]:w-8 min-[541px]:h-8 min-[901px]:w-[38px] min-[901px]:h-[38px] rounded-full shrink-0 flex items-center justify-center">
              {renderCardIcon(card.iconKey)}
            </div>
            <div className="relative z-10 min-w-0">
              <div className="hero-orbit-title text-[13px] min-[901px]:text-[15px] font-bold leading-tight whitespace-nowrap min-[541px]:truncate">
                {card.title}
              </div>
              <div className="hero-orbit-subtitle hidden min-[901px]:block text-[12px] leading-snug mt-0.5 truncate">
                {card.subtitle}
              </div>
            </div>
          </div>
        );
      })}

      {/* Center Company Logo Circle (fixed, not draggable, above orbiting cards) */}
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center z-30">
        <div
          role="img"
          aria-label="Dhanexa Technologies official logo"
          data-testid="hero-orbit-logo"
          className="hero-orbit-logo-circle flex items-center justify-center rounded-full overflow-hidden"
        >
          <img
            src={toSafeMediaUrl(logoUrl) || DEFAULT_HERO_LOGO_URL}
            alt="Dhanexa Technologies Pvt. Ltd. Logo"
            width={180}
            height={180}
            decoding="async"
            fetchPriority="high"
            draggable={false}
            className="w-[94%] h-[94%] object-contain rounded-full select-none pointer-events-none"
          />
        </div>
      </div>
    </div>
  );
};
