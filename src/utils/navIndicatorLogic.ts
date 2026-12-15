export interface NavIndicatorMetrics {
  left: number;
  width: number;
  visible: boolean;
}

export interface RectLike {
  left: number;
  width: number;
}

/**
 * Pure calculation for the gliding active pill inside the desktop primary nav rail.
 * Returns a hidden state when the nav is not visible (e.g. mobile/tablet widths)
 * or when either element has zero width.
 */
export function computeNavIndicatorMetrics(
  containerRect: RectLike | null | undefined,
  activeItemRect: RectLike | null | undefined,
  containerBorderLeft = 0
): NavIndicatorMetrics {
  if (!containerRect || !activeItemRect) {
    return { left: 0, width: 0, visible: false };
  }

  const containerWidth = Number(containerRect.width);
  const itemWidth = Number(activeItemRect.width);
  const containerLeft = Number(containerRect.left);
  const itemLeft = Number(activeItemRect.left);
  const borderOffset = Number.isFinite(containerBorderLeft) ? Math.max(0, containerBorderLeft) : 0;

  if (
    !Number.isFinite(containerWidth) ||
    !Number.isFinite(itemWidth) ||
    !Number.isFinite(containerLeft) ||
    !Number.isFinite(itemLeft) ||
    containerWidth <= 0 ||
    itemWidth <= 0
  ) {
    return { left: 0, width: 0, visible: false };
  }

  const rawLeft = itemLeft - containerLeft - borderOffset;
  const clampedLeft = Math.max(0, Math.min(rawLeft, containerWidth));
  const maxAvailableWidth = Math.max(0, containerWidth - clampedLeft);
  const clampedWidth = Math.min(itemWidth, maxAvailableWidth);

  if (clampedWidth <= 0) {
    return { left: 0, width: 0, visible: false };
  }

  return {
    left: Math.round(clampedLeft * 100) / 100,
    width: Math.round(clampedWidth * 100) / 100,
    visible: true,
  };
}

/**
 * Determines whether the page has scrolled past the navbar highlight threshold.
 */
export function isNavbarScrolled(scrollY: number, threshold = 16): boolean {
  if (!Number.isFinite(scrollY)) return false;
  const safeThreshold = Number.isFinite(threshold) && threshold >= 0 ? threshold : 16;
  return scrollY > safeThreshold;
}

