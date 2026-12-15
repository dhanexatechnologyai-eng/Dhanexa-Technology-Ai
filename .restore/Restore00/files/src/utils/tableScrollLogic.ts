export interface HorizontalScrollMetrics {
  scrollLeft: number;
  scrollWidth: number;
  clientWidth: number;
  threshold?: number;
}

export interface HorizontalScrollState {
  hasOverflow: boolean;
  canScrollLeft: boolean;
  canScrollRight: boolean;
}

/**
 * Pure helper computing whether a horizontally scrollable container overflows
 * and which edge fade indicators should be visible.
 */
export function computeHorizontalScrollState(
  metrics: HorizontalScrollMetrics
): HorizontalScrollState {
  const threshold = Math.max(0, metrics.threshold ?? 2);
  const clientWidth = Math.max(0, Number.isFinite(metrics.clientWidth) ? metrics.clientWidth : 0);
  const scrollWidth = Math.max(0, Number.isFinite(metrics.scrollWidth) ? metrics.scrollWidth : 0);
  const rawScrollLeft = Number.isFinite(metrics.scrollLeft) ? metrics.scrollLeft : 0;

  if (clientWidth === 0 || scrollWidth <= clientWidth + threshold) {
    return {
      hasOverflow: false,
      canScrollLeft: false,
      canScrollRight: false,
    };
  }

  const maxScrollLeft = Math.max(0, scrollWidth - clientWidth);
  const clampedScrollLeft = Math.min(Math.max(0, rawScrollLeft), maxScrollLeft);

  return {
    hasOverflow: true,
    canScrollLeft: clampedScrollLeft > threshold,
    canScrollRight: clampedScrollLeft < maxScrollLeft - threshold,
  };
}

/**
 * Returns a concise directional hint label when a table overflows horizontally,
 * or null when all columns fit inside the viewport.
 */
export function getHorizontalScrollHintLabel(state: HorizontalScrollState): string | null {
  if (!state.hasOverflow) return null;
  if (state.canScrollLeft && state.canScrollRight) {
    return 'Scroll left or right to view all columns';
  }
  if (state.canScrollRight) {
    return 'Swipe right to view more columns';
  }
  if (state.canScrollLeft) {
    return 'Scroll left to return to first columns';
  }
  return null;
}
