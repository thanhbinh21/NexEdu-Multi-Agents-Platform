/** Keep the trigger reachable even when a filter grows after opening. */
export function fitPopoverToAnchor(
  anchor: { top: number; bottom: number },
  contentHeight: number,
  viewportHeight: number,
  offset: number,
) {
  const below = Math.max(0, viewportHeight - anchor.bottom - offset - 8);
  const above = Math.max(0, anchor.top - offset - 8);
  const openAbove = below < 128 && above > below;
  const maxHeight = openAbove ? above : below;
  return {
    maxHeight,
    top: openAbove ? anchor.top - offset - Math.min(contentHeight, maxHeight) : anchor.bottom + offset,
  };
}
