import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent, type MouseEvent, type RefObject, type SyntheticEvent, type ToggleEvent } from "react";

const GAP = 8;

/** The look of a panel. Display classes would show it while it is closed, so they go on its content. */
export const PANEL = "ok-float rounded-2xl p-3.5 text-left text-xs font-normal text-ink fixed inset-auto m-0 w-72 max-w-[calc(100vw-1rem)] [overflow-wrap:anywhere]";

/**
 * A panel at the button that opens it, on the browser's popover: it closes with Escape, a click outside or when
 * another one opens, and lies above everything, also above a dialog it is in. The panel is next to its button in
 * the page, so Tab goes from one to the other. With `bar`, it stays clear of that whole bar around the button.
 */
export function usePopover(bar?: RefObject<HTMLElement | null>) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    function place() {
      const { style, offsetWidth, offsetHeight } = panel.current!;
      const at = button.current!.getBoundingClientRect();
      // A wider window may have no use for the button.
      if (!at.width) return panel.current!.hidePopover();
      const width = document.documentElement.clientWidth;
      const { top, bottom } = bar?.current?.getBoundingClientRect() ?? at;
      const above = top - 2 * GAP;
      const below = window.innerHeight - bottom - 2 * GAP;
      style.maxHeight = `${Math.max(above, below)}px`;
      style.left = `${Math.max(GAP, Math.min(at.right, width - GAP) - offsetWidth)}px`;
      style.top = `${offsetHeight <= below || below >= above ? bottom + GAP : top - GAP - offsetHeight}px`;
    }
    place();
    // Called before the panel is first painted, and when its content changes.
    const size = new ResizeObserver(place);
    size.observe(panel.current!);
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => {
      size.disconnect();
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
    };
  }, [open, bar]);

  return {
    /** Closes the panel and goes back to its button. */
    close() {
      if (!panel.current?.matches(":popover-open")) return;
      panel.current.hidePopover();
      button.current?.focus({ preventScroll: true });
    },
    button: { ref: button, popoverTarget: id, "aria-expanded": open },
    panel: {
      ref: panel,
      id,
      popover: "auto" as const,
      onBeforeToggle: (event: ToggleEvent) => setOpen(event.newState === "open"),
      onToggle: (event: ToggleEvent) => {
        // A click outside may have moved the focus to something else, which keeps it.
        const active = document.activeElement;
        if (event.newState === "closed" && (!active || active === document.body || panel.current?.contains(active))) {
          button.current?.focus({ preventScroll: true });
        }
      },
    },
  };
}

function onBackdrop({ target, currentTarget, clientX: x, clientY: y }: MouseEvent<HTMLDialogElement>) {
  const box = currentTarget.getBoundingClientRect();
  return target === currentTarget && (x < box.left || x > box.right || y < box.top || y > box.bottom);
}

/**
 * Closes a modal dialog with Escape or a click outside. Pass `outside: false` while a stray click would lose something.
 * Safari has no `closedby` yet.
 */
export function useDismiss(close: () => void, outside = true) {
  const pressed = useRef(false);
  return {
    // Selecting text may end outside, and a click that closes a panel in the dialog closes only that.
    onPointerDown: (event: PointerEvent<HTMLDialogElement>) => {
      pressed.current = outside && onBackdrop(event) && !event.currentTarget.querySelector(":popover-open");
    },
    onClick: (event: MouseEvent<HTMLDialogElement>) => {
      if (pressed.current && onBackdrop(event)) close();
      pressed.current = false;
    },
    // Safari would close the dialog along with a panel in it.
    onKeyDown: (event: KeyboardEvent<HTMLDialogElement>) => {
      const panel = event.currentTarget.querySelector<HTMLElement>(":popover-open");
      if (event.key !== "Escape" || event.defaultPrevented || !panel) return;
      event.preventDefault();
      panel.hidePopover();
    },
    // A cancelled file picker in the dialog sends this event too.
    onCancel: (event: SyntheticEvent<HTMLDialogElement>) => {
      if (event.target === event.currentTarget) close();
    },
  };
}
