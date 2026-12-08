/**
 * Unit tests for vertical pointer-drag midpoint resolution and edge auto-scroll math.
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
    computeEdgeAutoScrollDelta,
    resolveVerticalDragOrder,
    type VerticalDragItemRect,
} from "./drag-reorder-math.ts";

describe("resolveVerticalDragOrder", () => {
    const uniformRects: VerticalDragItemRect[] = [
        { key: "a", top: 0, height: 60 },
        { key: "b", top: 70, height: 60 },
        { key: "c", top: 140, height: 60 },
    ];

    it("keeps the original array reference when pointer has not crossed a neighbor midpoint", () => {
        // Arrange
        const order = ["a", "b", "c"];

        // Act — midpoint of "b" is 100, pointer at 95 stays in place
        const result = resolveVerticalDragOrder(order, "a", 95, uniformRects);

        // Assert
        assert.equal(result, order);
    });

    it("moves an item down once the pointer crosses the next item midpoint", () => {
        // Arrange
        const order = ["a", "b", "c"];

        // Act — midpoint of "b" is 100
        const result = resolveVerticalDragOrder(order, "a", 100, uniformRects);

        // Assert
        assert.deepEqual(result, ["b", "a", "c"]);
    });

    it("jumps directly to the bottom item on a fast downward drag past multiple midpoints", () => {
        // Arrange
        const order = ["a", "b", "c"];

        // Act — pointer past "c" midpoint (170)
        const result = resolveVerticalDragOrder(order, "a", 250, uniformRects);

        // Assert
        assert.deepEqual(result, ["b", "c", "a"]);
    });

    it("moves an item up once the pointer crosses an earlier item midpoint", () => {
        // Arrange
        const order = ["a", "b", "c"];

        // Act — midpoint of "a" is 30
        const result = resolveVerticalDragOrder(order, "c", 25, uniformRects);

        // Assert
        assert.deepEqual(result, ["c", "a", "b"]);
    });

    it("does not oscillate when dragging a short row past a tall expanded folder row", () => {
        // Arrange — short "a" (60px) above tall "b" (180px, midpoint 150)
        const beforeSwapOrder = ["a", "b"];
        const beforeSwapRects: VerticalDragItemRect[] = [
            { key: "a", top: 0, height: 60 },
            { key: "b", top: 60, height: 180 },
        ];

        // Act — cross tall row midpoint at y = 155, then re-evaluate at the same y after layout shifts
        const afterSwapOrder = resolveVerticalDragOrder(
            beforeSwapOrder,
            "a",
            155,
            beforeSwapRects
        );
        const afterSwapRects: VerticalDragItemRect[] = [
            { key: "b", top: 0, height: 180 },
            { key: "a", top: 180, height: 60 },
        ];
        const stabilizedOrder = resolveVerticalDragOrder(
            afterSwapOrder,
            "a",
            155,
            afterSwapRects
        );

        // Assert
        assert.deepEqual(afterSwapOrder, ["b", "a"]);
        assert.equal(stabilizedOrder, afterSwapOrder);
    });

    it("returns the original order when dragKey is missing or fewer than 2 items exist", () => {
        // Arrange
        const single = ["a"];
        const pair = ["a", "b"];

        // Act / Assert
        assert.equal(resolveVerticalDragOrder(single, "a", 100, uniformRects), single);
        assert.equal(resolveVerticalDragOrder(pair, "missing", 100, uniformRects), pair);
    });
});

describe("computeEdgeAutoScrollDelta", () => {
    it("returns 0 inside the center safe zone", () => {
        // Arrange / Act / Assert
        assert.equal(computeEdgeAutoScrollDelta(400, 800), 0);
    });

    it("returns a negative delta near the top edge and positive delta near the bottom edge", () => {
        // Arrange / Act
        const topDelta = computeEdgeAutoScrollDelta(10, 800);
        const bottomDelta = computeEdgeAutoScrollDelta(790, 800);

        // Assert
        assert.ok(topDelta < 0);
        assert.ok(bottomDelta > 0);
    });

    it("returns 0 when viewportHeight is zero or negative", () => {
        // Arrange / Act / Assert
        assert.equal(computeEdgeAutoScrollDelta(10, 0), 0);
        assert.equal(computeEdgeAutoScrollDelta(10, -100), 0);
    });
});
