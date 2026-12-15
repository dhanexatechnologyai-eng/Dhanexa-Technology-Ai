import React, { useCallback, useEffect, useRef, useState } from 'react';
import { MoveHorizontal } from 'lucide-react';
import {
  HorizontalScrollState,
  computeHorizontalScrollState,
  getHorizontalScrollHintLabel,
} from '../utils/tableScrollLogic.ts';

interface ResponsiveTableWrapperProps {
  children: React.ReactNode;
  ariaLabel?: string;
  /** Optional header slot rendered outside the horizontal scroll container so titles stay fixed */
  header?: React.ReactNode;
  /** Optional classes applied to the outer wrapper card/container */
  className?: string;
  /** Optional classes applied to the inner horizontal scroll viewport (e.g. max-h-[600px] overflow-y-auto) */
  scrollClassName?: string;
  /** Shows a subtle scroll cue strip whenever columns overflow the available viewport width */
  showScrollHint?: boolean;
  testId?: string;
}

const INITIAL_SCROLL_STATE: HorizontalScrollState = {
  hasOverflow: false,
  canScrollLeft: false,
  canScrollRight: false,
};

export const ResponsiveTableWrapper: React.FC<ResponsiveTableWrapperProps> = ({
  children,
  ariaLabel = 'Scrollable data table',
  header,
  className = '',
  scrollClassName = '',
  showScrollHint = true,
  testId,
}) => {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [scrollState, setScrollState] = useState<HorizontalScrollState>(INITIAL_SCROLL_STATE);

  const updateScrollState = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const next = computeHorizontalScrollState({
      scrollLeft: el.scrollLeft,
      scrollWidth: el.scrollWidth,
      clientWidth: el.clientWidth,
    });
    setScrollState((prev) =>
      prev.hasOverflow === next.hasOverflow &&
      prev.canScrollLeft === next.canScrollLeft &&
      prev.canScrollRight === next.canScrollRight
        ? prev
        : next
    );
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;

    updateScrollState();

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => {
        updateScrollState();
      });
      ro.observe(el);
      if (el.firstElementChild) {
        ro.observe(el.firstElementChild);
      }
    }

    window.addEventListener('resize', updateScrollState, { passive: true });
    return () => {
      window.removeEventListener('resize', updateScrollState);
      if (ro) ro.disconnect();
    };
  }, [updateScrollState, children]);

  const hintLabel = showScrollHint ? getHorizontalScrollHintLabel(scrollState) : null;

  return (
    <div
      data-testid={testId || 'responsive-table-wrapper'}
      data-has-overflow={scrollState.hasOverflow ? 'true' : 'false'}
      className={`w-full max-w-full min-w-0 ${className}`}
    >
      {header}

      {hintLabel && (
        <div
          aria-hidden="true"
          className="portal-table-hint flex items-center justify-end gap-1.5 px-3 py-1.5 text-[11px] font-medium border-b border-slate-800/80 bg-slate-950/50 text-slate-400"
        >
          <MoveHorizontal className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          <span>{hintLabel}</span>
        </div>
      )}

      <div className="relative w-full max-w-full min-w-0">
        {scrollState.canScrollLeft && (
          <div
            aria-hidden="true"
            className="portal-table-fade-left pointer-events-none absolute inset-y-0 left-0 w-6 z-20 transition-opacity duration-150"
          />
        )}

        <div
          ref={scrollRef}
          onScroll={updateScrollState}
          role="region"
          aria-label={ariaLabel}
          tabIndex={scrollState.hasOverflow ? 0 : undefined}
          className={`portal-table-scroll w-full max-w-full overflow-x-auto overscroll-x-contain focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50 focus-visible:ring-inset ${scrollClassName}`}
        >
          {children}
        </div>

        {scrollState.canScrollRight && (
          <div
            aria-hidden="true"
            className="portal-table-fade-right pointer-events-none absolute inset-y-0 right-0 w-7 z-20 transition-opacity duration-150"
          />
        )}
      </div>
    </div>
  );
};
