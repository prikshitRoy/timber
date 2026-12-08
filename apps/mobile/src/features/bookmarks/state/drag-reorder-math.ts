/**
 * Pure vertical pointer-drag geometry helpers for single-column mobile reorder lists.
 */

import { moveKeyInOrder } from "@timber/core";

// Height in CSS pixels at the top and bottom of the viewport that triggers drag auto-scrolling.
const AUTO_SCROLL_EDGE_PX = 84;

// Maximum vertical scroll step in CSS pixels per animation frame at the screen edge.
const MAX_AUTO_SCROLL_PX_PER_FRAME = 14;

// Minimal vertical bounding box needed to compute midpoint swap thresholds.
export interface VerticalDragItemRect {
    key: string;
    top: number;
    height: number;
}

/**
 * Compute the next vertical list order when dragging `dragKey` at pointer `clientY`.
 * Returns the original array reference when no midpoint threshold has been crossed.
 */
export function resolveVerticalDragOrder(
    order: string[],
    dragKey: string,
    clientY: number,
    rects: VerticalDragItemRect[]
): string[] {
    if (order.length < 2) return order;

    const fromIndex = order.indexOf(dragKey);
    if (fromIndex === -1) return order;

    const rectByKey = new Map(rects.map((item) => [item.key, item] as const));

    // Scan downward from the bottom so fast drags jump directly to the furthest crossed midpoint.
    for (let index = order.length - 1; index > fromIndex; index -= 1) {
        const targetKey = order[index];
        const rect = rectByKey.get(targetKey);
        if (!rect) continue;

        const midpointY = rect.top + rect.height / 2;
        if (clientY >= midpointY) {
            return moveKeyInOrder(order, dragKey, targetKey);
        }
    }

    // Scan upward from the top so fast drags jump directly to the earliest crossed midpoint.
    for (let index = 0; index < fromIndex; index += 1) {
        const targetKey = order[index];
        const rect = rectByKey.get(targetKey);
        if (!rect) continue;

        const midpointY = rect.top + rect.height / 2;
        if (clientY <= midpointY) {
            return moveKeyInOrder(order, dragKey, targetKey);
        }
    }

    return order;
}

/**
 * Return the signed vertical scroll delta per animation frame when a dragged pointer
 * enters the top or bottom edge zone of the viewport, or 0 in the safe center zone.
 */
export function computeEdgeAutoScrollDelta(
    clientY: number,
    viewportHeight: number
): number {
    if (viewportHeight <= 0) return 0;

    // Clamp the active edge zone on short screens so top and bottom zones never overlap.
    const edgeZone = Math.min(AUTO_SCROLL_EDGE_PX, viewportHeight / 3);

    if (clientY < edgeZone) {
        const intensity = Math.min(1, Math.max(0, (edgeZone - clientY) / edgeZone));
        return -Math.ceil(intensity * MAX_AUTO_SCROLL_PX_PER_FRAME);
    }

    const bottomStart = viewportHeight - edgeZone;
    if (clientY > bottomStart) {
        const intensity = Math.min(
            1,
            Math.max(0, (clientY - bottomStart) / edgeZone)
        );
        return Math.ceil(intensity * MAX_AUTO_SCROLL_PX_PER_FRAME);
    }

    return 0;
}
