export interface TimelineScrollMetrics {
  scrollHeight: number;
  scrollTop: number;
  clientHeight: number;
}

export const TIMELINE_BOTTOM_THRESHOLD_PX = 120;
export const TIMELINE_SETTLED_BOTTOM_THRESHOLD_PX = 24;
export const TIMELINE_SCROLL_UP_EPSILON_PX = 2;

export function computeDistanceFromBottom(metrics: TimelineScrollMetrics): number {
  return Math.max(0, metrics.scrollHeight - metrics.scrollTop - metrics.clientHeight);
}

export function isTimelineNearBottom(
  metrics: TimelineScrollMetrics,
  thresholdPx = TIMELINE_BOTTOM_THRESHOLD_PX,
): boolean {
  return computeDistanceFromBottom(metrics) <= thresholdPx;
}

export function isTimelineOverflowing(
  metrics: TimelineScrollMetrics,
  thresholdPx = TIMELINE_BOTTOM_THRESHOLD_PX,
): boolean {
  return metrics.scrollHeight > metrics.clientHeight + thresholdPx;
}

export function shouldShowScrollToLatestButton(input: {
  isAtBottom: boolean;
  stickToBottom: boolean;
  loading: boolean;
  hasContent: boolean;
  isOverflowing: boolean;
  programmaticScrollActive: boolean;
}): boolean {
  return (
    !input.loading
    && input.hasContent
    && input.isOverflowing
    && !input.isAtBottom
    && !input.stickToBottom
    && !input.programmaticScrollActive
  );
}

export function computeScrollTopAfterPrepend(input: {
  previousScrollHeight: number;
  previousScrollTop: number;
  nextScrollHeight: number;
}): number {
  const delta = Math.max(0, input.nextScrollHeight - input.previousScrollHeight);
  return Math.max(0, input.previousScrollTop + delta);
}

/**
 * Prevents layout/card growth below the viewport from falsely detaching stickToBottom:
 * an active bottom lock only detaches when scrollTop actually decreases (manual scroll up).
 */
export function resolveNextStickToBottomState(input: {
  currentStickToBottom: boolean;
  nearBottom: boolean;
  scrollTop: number;
  previousScrollTop: number;
}): boolean {
  if (input.nearBottom) return true;
  if (!input.currentStickToBottom) return false;
  return input.scrollTop >= input.previousScrollTop - TIMELINE_SCROLL_UP_EPSILON_PX;
}
