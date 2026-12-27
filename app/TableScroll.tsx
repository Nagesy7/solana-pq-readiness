"use client";
import { useEffect, useRef, useState } from "react";
import Icon from "./Icon";

export default function TableScroll({
  children,
}: {
  children: React.ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState<{ start: boolean; end: boolean } | null>(
    null,
  );
  useEffect(() => {
    const el = box.current!;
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
  }, []);
  const overflow = edges !== null && (!edges.start || !edges.end);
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
        tabIndex={overflow ? 0 : undefined}
        role={overflow ? "group" : undefined}
        aria-label={
          overflow ? "Scrollable table, use left and right arrows" : undefined
        }
      >
        {children}
      </div>
    </>
  );
}
