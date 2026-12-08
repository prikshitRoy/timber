/**
 * Dedicated touch-safe "⋮⋮" drag handle rendered inside rows during Edit Layout mode.
 */

import type { PointerEvent as ReactPointerEvent } from "react";

interface DragHandleButtonProps {
  label: string;
  isDragging?: boolean;
  onPointerDown: (event: ReactPointerEvent<HTMLButtonElement>) => void;
}

/**
 * Render a touch-locked drag handle button that initiates vertical pointer reordering.
 */
export default function DragHandleButton({
  label,
  isDragging = false,
  onPointerDown,
}: DragHandleButtonProps) {
  return (
    <button
      type="button"
      aria-label={`Drag to reorder ${label}`}
      onPointerDown={onPointerDown}
      onClick={(event) => event.stopPropagation()}
      className={`flex h-11 w-10 shrink-0 cursor-grab touch-none select-none items-center justify-center rounded-lg text-base font-bold tracking-tighter transition active:cursor-grabbing ${
        isDragging
          ? "bg-teal-500/20 text-teal-600 dark:text-teal-300"
          : "text-zinc-400 active:bg-zinc-200/80 active:text-zinc-700 dark:text-zinc-500 dark:active:bg-zinc-800 dark:active:text-zinc-200"
      }`}
    >
      ⋮⋮
    </button>
  );
}
