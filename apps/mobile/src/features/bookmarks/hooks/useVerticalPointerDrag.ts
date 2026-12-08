/**
 * Touch-friendly vertical drag-and-drop hook powered by Pointer Events,
 * live midpoint swapping, and viewport-edge auto-scrolling.
 */

import {
    useCallback,
    useEffect,
    useRef,
    useState,
    type PointerEvent as ReactPointerEvent,
} from "react";
import {
    computeEdgeAutoScrollDelta,
    resolveVerticalDragOrder,
    type VerticalDragItemRect,
} from "../state/drag-reorder-math";

interface UseVerticalPointerDragParams {
    isEnabled: boolean;
    itemKeys: string[];
    onCommitOrder: (nextOrder: string[]) => void;
}

interface ActiveDragSession {
    pointerId: number;
    dragKey: string;
    initialOrder: string[];
}

function haveSameOrder(a: string[], b: string[]): boolean {
    if (a.length !== b.length) return false;
    for (let index = 0; index < a.length; index += 1) {
        if (a[index] !== b[index]) return false;
    }
    return true;
}

/**
 * Manage live vertical pointer drag reordering for a list of keyed rows and commit once on drop.
 */
export function useVerticalPointerDrag({
    isEnabled,
    itemKeys,
    onCommitOrder,
}: UseVerticalPointerDragParams) {
    const [draggingKey, setDraggingKey] = useState<string | null>(null);
    const [draftOrder, setDraftOrder] = useState<string[] | null>(null);

    const itemElementsRef = useRef(new Map<string, HTMLDivElement>());
    const activeSessionRef = useRef<ActiveDragSession | null>(null);
    const draftOrderRef = useRef<string[] | null>(null);
    const lastClientYRef = useRef(0);
    const rafIdRef = useRef<number | null>(null);
    const cleanupListenersRef = useRef<(() => void) | null>(null);

    const onCommitOrderRef = useRef(onCommitOrder);
    onCommitOrderRef.current = onCommitOrder;

    const stopAutoScroll = useCallback(() => {
        if (rafIdRef.current !== null) {
            window.cancelAnimationFrame(rafIdRef.current);
            rafIdRef.current = null;
        }
    }, []);

    const resetDragState = useCallback(() => {
        stopAutoScroll();
        cleanupListenersRef.current?.();
        cleanupListenersRef.current = null;
        activeSessionRef.current = null;
        draftOrderRef.current = null;
        setDraggingKey(null);
        setDraftOrder(null);
    }, [stopAutoScroll]);

    // Abort any in-progress drag if reorder mode turns off or the list unmounts.
    useEffect(() => {
        if (!isEnabled) {
            resetDragState();
        }
        return resetDragState;
    }, [isEnabled, resetDragState]);

    const evaluatePointerPosition = useCallback((clientY: number) => {
        const session = activeSessionRef.current;
        const currentOrder = draftOrderRef.current;
        if (!session || !currentOrder) return;

        const rects: VerticalDragItemRect[] = [];
        for (const key of currentOrder) {
            const element = itemElementsRef.current.get(key);
            if (!element) continue;
            const box = element.getBoundingClientRect();
            rects.push({ key, top: box.top, height: box.height });
        }

        const nextOrder = resolveVerticalDragOrder(
            currentOrder,
            session.dragKey,
            clientY,
            rects
        );

        if (nextOrder !== currentOrder) {
            draftOrderRef.current = nextOrder;
            setDraftOrder(nextOrder);
        }
    }, []);

    const startAutoScrollLoop = useCallback(() => {
        const step = () => {
            if (!activeSessionRef.current) {
                rafIdRef.current = null;
                return;
            }

            const delta = computeEdgeAutoScrollDelta(
                lastClientYRef.current,
                window.innerHeight
            );
            if (delta !== 0) {
                window.scrollBy(0, delta);
                evaluatePointerPosition(lastClientYRef.current);
            }

            rafIdRef.current = window.requestAnimationFrame(step);
        };

        stopAutoScroll();
        rafIdRef.current = window.requestAnimationFrame(step);
    }, [evaluatePointerPosition, stopAutoScroll]);

    /**
     * Register a row wrapper element so its vertical bounds can be measured during drags.
     */
    const registerItemRef = useCallback((key: string) => {
        return (node: HTMLDivElement | null) => {
            if (node) {
                itemElementsRef.current.set(key, node);
            } else {
                itemElementsRef.current.delete(key);
            }
        };
    }, []);

    /**
     * Start a drag session from a row's dedicated "⋮⋮" drag handle.
     */
    const createDragStartHandler = useCallback(
        (key: string) => {
            return (event: ReactPointerEvent<HTMLButtonElement>) => {
                if (!isEnabled || itemKeys.length < 2) return;
                if (event.pointerType === "mouse" && event.button !== 0) return;

                event.preventDefault();
                event.stopPropagation();

                // Clear any stale drag session before starting a new one.
                resetDragState();

                const initialOrder = [...itemKeys];
                activeSessionRef.current = {
                    pointerId: event.pointerId,
                    dragKey: key,
                    initialOrder,
                };
                draftOrderRef.current = initialOrder;
                lastClientYRef.current = event.clientY;
                setDraggingKey(key);
                setDraftOrder(initialOrder);

                const handlePointerMove = (moveEvent: PointerEvent) => {
                    if (activeSessionRef.current?.pointerId !== moveEvent.pointerId) {
                        return;
                    }
                    lastClientYRef.current = moveEvent.clientY;
                    evaluatePointerPosition(moveEvent.clientY);
                };

                const finishDrag = (endEvent: PointerEvent, shouldCommit: boolean) => {
                    const session = activeSessionRef.current;
                    if (!session || session.pointerId !== endEvent.pointerId) return;

                    const finalOrder = draftOrderRef.current ?? session.initialOrder;
                    const didMove = !haveSameOrder(session.initialOrder, finalOrder);
                    resetDragState();

                    if (shouldCommit && didMove) {
                        onCommitOrderRef.current(finalOrder);
                    }
                };

                const handlePointerUp = (upEvent: PointerEvent) =>
                    finishDrag(upEvent, true);
                const handlePointerCancel = (cancelEvent: PointerEvent) =>
                    finishDrag(cancelEvent, false);

                window.addEventListener("pointermove", handlePointerMove);
                window.addEventListener("pointerup", handlePointerUp);
                window.addEventListener("pointercancel", handlePointerCancel);

                cleanupListenersRef.current = () => {
                    window.removeEventListener("pointermove", handlePointerMove);
                    window.removeEventListener("pointerup", handlePointerUp);
                    window.removeEventListener("pointercancel", handlePointerCancel);
                };

                startAutoScrollLoop();
            };
        },
        [
            isEnabled,
            itemKeys,
            resetDragState,
            evaluatePointerPosition,
            startAutoScrollLoop,
        ]
    );

    return {
        orderedKeys: draftOrder ?? itemKeys,
        draggingKey,
        registerItemRef,
        createDragStartHandler,
    };
}
