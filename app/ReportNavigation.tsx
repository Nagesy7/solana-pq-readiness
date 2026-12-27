"use client";
import { useEffect, useRef, useState } from "react";
import Icon from "./Icon";

const interruptions = [
  "pointerdown",
  "wheel",
  "keydown",
  "touchstart",
  "hashchange",
  "pagehide",
];

// Start listening as the report is parsed. Native controls are usable before
// hydration, and sticky user activation doesn't identify input on this page.
// Store only the cancellation state on this script, never the input itself.
const earlyInput = `(() => {
  if (!location.hash) return;
  const marker = document.currentScript;
  const controller = new AbortController();
  marker.stopListening = () => controller.abort();
  const stop = () => {
    marker.interrupted = true;
    controller.abort();
  };
  for (const type of ${JSON.stringify(interruptions)})
    addEventListener(type, stop, { capture: true, passive: true, signal: controller.signal });
})();`;

export default function ReportNavigation({
  sections,
}: {
  sections: Record<string, string>;
}) {
  const marker = useRef<
    HTMLScriptElement & { interrupted?: boolean; stopListening?: () => void }
  >(null);
  const links = useRef<HTMLElement>(null);
  const [active, setActive] = useState("");
  const [edges, setEdges] = useState({ start: true, end: true });
  useEffect(() => {
    const nav = links.current!;
    const bar = nav.parentElement!;
    const items = Object.keys(sections)
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => !!el);
    const measure = () => {
      const start = nav.scrollLeft <= 1;
      const end = nav.scrollLeft + nav.clientWidth >= nav.scrollWidth - 1;
      setEdges((old) =>
        old.start === start && old.end === end ? old : { start, end },
      );
    };
    let frame = 0;
    let last: string | undefined;
    const update = () => {
      frame = 0;
      const rect = bar.getBoundingClientRect();
      const first = items[0]?.getBoundingClientRect().top ?? rect.bottom;
      const start = rect.bottom - first;
      const distance =
        start + bar.parentElement!.getBoundingClientRect().bottom - innerHeight;
      bar.style.setProperty(
        "--read-progress",
        String(Math.max(0, Math.min(1, start / Math.max(1, distance)))),
      );
      const top = rect.bottom + 24;
      const bottom =
        window.scrollY + innerHeight >=
        document.documentElement.scrollHeight - 2;
      const id =
        (bottom
          ? items.at(-1)
          : items.findLast((el) => el.getBoundingClientRect().top <= top)
        )?.id ?? "";
      if (last === id) return;
      last = id;
      setActive(id);
      const link = nav.querySelector<HTMLAnchorElement>(
        'a[href="#' + id + '"]',
      );
      if (link && !nav.matches(":focus-within")) {
        const x = link.offsetLeft - nav.offsetLeft;
        if (
          x < nav.scrollLeft ||
          x + link.offsetWidth > nav.scrollLeft + nav.clientWidth
        )
          nav.scrollLeft = x - (nav.clientWidth - link.offsetWidth) / 2;
      } else if (!id) nav.scrollLeft = 0;
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    const observer = new ResizeObserver((entries) => {
      if (entries.some((entry) => entry.target === nav)) last = undefined;
      measure();
      schedule();
    });
    observer.observe(nav);
    // A reload can restore a fragment before the webfont and table controls
    // finish laying out. Leave back/forward restoration and manual scroll alone.
    const fragment = location.hash;
    const target = document.getElementById(fragment.slice(1));
    // Reload can restore scroll without reopening nested result disclosures.
    function revealFragment() {
      let disclosure = document
        .getElementById(location.hash.slice(1))
        ?.closest("details");
      while (disclosure) {
        disclosure.open = true;
        disclosure = disclosure.parentElement?.closest("details") ?? null;
      }
    }
    marker.current?.stopListening?.();
    const interrupted = marker.current?.interrupted;
    if (!interrupted) revealFragment();
    window.addEventListener("hashchange", revealFragment);
    const navigation = performance.getEntriesByType("navigation")[0] as
      PerformanceNavigationTiming | undefined;
    const cancel = new AbortController();
    if (
      target &&
      navigation?.type !== "back_forward" &&
      !interrupted &&
      !target.matches(":active")
    ) {
      const stop = () => cancel.abort();
      for (const type of interruptions) {
        window.addEventListener(type, stop, {
          capture: true,
          passive: true,
          signal: cancel.signal,
        });
      }
      // Each hydrated table can insert a row of controls above the fragment.
      // Keep the original target anchored through layout changes until input,
      // including when the user arrives before the first font measurement.
      const align = () => {
        if (cancel.signal.aborted || location.hash !== fragment) return;
        const { top, bottom, height } = target.getBoundingClientRect();
        const inset =
          parseFloat(
            getComputedStyle(document.documentElement).scrollPaddingTop,
          ) + parseFloat(getComputedStyle(target).scrollMarginTop);
        // A browser can bring a control inside a long section into view
        // before any pointerdown. Don't rewind a reader already inside it.
        // Reloads still need correction when closed disclosures reopen.
        if (
          navigation?.type === "navigate" &&
          height > innerHeight - inset &&
          top < 0 &&
          bottom > inset
        ) {
          stop();
          return;
        }
        if (Math.abs(top - inset) > 2)
          target.scrollIntoView({ block: "start", behavior: "instant" });
        schedule();
      };
      const layout = new ResizeObserver(align);
      layout.observe(document.body);
      cancel.signal.addEventListener("abort", () => layout.disconnect(), {
        once: true,
      });
      void document.fonts.ready.then(align);
    }
    observer.observe(document.body);
    nav.addEventListener("scroll", measure, { passive: true });
    window.addEventListener("scroll", schedule, { passive: true });
    update();
    measure();
    return () => {
      cancel.abort();
      window.removeEventListener("hashchange", revealFragment);
      observer.disconnect();
      cancelAnimationFrame(frame);
      nav.removeEventListener("scroll", measure);
      window.removeEventListener("scroll", schedule);
    };
  }, [sections]);
  function move(direction: number) {
    const nav = links.current!;
    nav.scrollBy({ left: direction * nav.clientWidth * 0.75 });
  }
  return (
    <div className="report-rail" data-overflow={!edges.start || !edges.end}>
      <script ref={marker} dangerouslySetInnerHTML={{ __html: earlyInput }} />
      <button
        type="button"
        aria-label="Show earlier sections"
        disabled={edges.start}
        onClick={() => move(-1)}
      >
        <Icon path="m15 6-6 6 6 6" />
      </button>
      <nav ref={links} aria-label="On this page">
        {Object.entries(sections).map(([id, label]) => (
          <a
            key={id}
            href={"#" + id}
            aria-current={active === id ? "location" : undefined}
          >
            {label}
          </a>
        ))}
      </nav>
      <button
        type="button"
        aria-label="Show later sections"
        disabled={edges.end}
        onClick={() => move(1)}
      >
        <Icon path="m9 6 6 6-6 6" />
      </button>
    </div>
  );
}
