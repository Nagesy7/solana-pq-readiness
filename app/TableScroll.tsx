"use client";
import { useEffect, useRef, useState } from "react";
import Icon from "./Icon";

// These tables have no links or controls to tab to. Start with an accessible
// server fallback, then remove the stop when the rendered columns fit, even
// while the framework is still loading. React takes over on mount.
const fitBeforeHydration = `(() => {
  const script = document.currentScript;
  const box = script.previousElementSibling;
  const observer = new ResizeObserver(() => {
    if (box.scrollWidth > box.clientWidth) box.tabIndex = 0;
    else box.removeAttribute("tabindex");
  });
  observer.observe(box);
  observer.observe(box.firstElementChild);
  script.observer = observer;
})();`;

export default function TableScroll({
  children,
  earlyFocus = false,
}: {
  earlyFocus?: boolean;
  children: React.ReactNode;
}) {
  const marker = useRef<HTMLScriptElement & { observer?: ResizeObserver }>(
    null,
  );
  const box = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState<{ start: boolean; end: boolean } | null>(
    null,
  );
  useEffect(() => {
    const el = box.current!;
    marker.current?.observer?.disconnect();
    const update = () => {
      // Closed disclosures can still report overflow, which would leave a
      // hidden wrap as the first keyboard-scrollable group.
      const visible =
        !el.closest("details:not([open])") &&
        el.checkVisibility({
          checkOpacity: true,
          checkVisibilityCSS: true,
          contentVisibilityAuto: true,
        });
      const start = !visible || el.scrollLeft <= 1;
      const end =
        !visible || el.scrollLeft + el.clientWidth >= el.scrollWidth - 1;
      if (earlyFocus && (!start || !end) && el.tabIndex !== 0) el.tabIndex = 0;
      setEdges((old) =>
        old?.start === start && old.end === end ? old : { start, end },
      );
    };
    const observer = new ResizeObserver(update);
    observer.observe(el);
    if (el.firstElementChild) observer.observe(el.firstElementChild);
    el.addEventListener("scroll", update, { passive: true });
    const disclosures: HTMLDetailsElement[] = [];
    for (let node = el.parentElement; node; node = node.parentElement) {
      if (node instanceof HTMLDetailsElement) disclosures.push(node);
    }
    for (const disclosure of disclosures)
      disclosure.addEventListener("toggle", update);
    update();
    return () => {
      observer.disconnect();
      el.removeEventListener("scroll", update);
      for (const disclosure of disclosures)
        disclosure.removeEventListener("toggle", update);
    };
  }, [earlyFocus]);
  const overflow = edges !== null && (!edges.start || !edges.end);
  const focusable = edges === null ? earlyFocus : overflow;
  function shift(direction: number) {
    const el = box.current!;
    el.scrollBy({ left: direction * el.clientWidth * 0.75 });
  }
  return (
    <>
      {overflow && edges && (
        <div className="table-controls">
          <span>Scroll for more columns</span>
          <button
            type="button"
            onClick={() => shift(-1)}
            disabled={edges.start}
            aria-label="Scroll table left"
          >
            <Icon path="m15 6-6 6 6 6" />
          </button>
          <button
            type="button"
            onClick={() => shift(1)}
            disabled={edges.end}
            aria-label="Scroll table right"
          >
            <Icon path="m9 6 6 6-6 6" />
          </button>
        </div>
      )}
      <div
        className="replay-table-wrap"
        ref={box}
        suppressHydrationWarning={earlyFocus}
        tabIndex={focusable ? 0 : undefined}
        role={focusable ? "group" : undefined}
        aria-label={
          focusable ? "Scrollable table, use left and right arrows" : undefined
        }
      >
        {children}
      </div>
      {earlyFocus && (
        <script
          ref={marker}
          dangerouslySetInnerHTML={{ __html: fitBeforeHydration }}
        />
      )}
    </>
  );
}
