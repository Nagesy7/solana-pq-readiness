"use client";
import { useCallback, useRef } from "react";
import Icon from "./Icon";
import styles from "./SiteHeader.module.css";

export default function SectionMenu({
  children,
}: {
  children: React.ReactNode;
}) {
  const trigger = useRef<HTMLButtonElement>(null);
  const activeSection = useRef<string | null>(null);

  const captureActiveSection = useCallback(() => {
    activeSection.current =
      document
        .querySelector('.report-rail a[aria-current="location"]')
        ?.getAttribute("href") ?? location.hash;
  }, []);

  const menu = useCallback(
    (directory: HTMLElement | null) => {
      if (!directory) return;
      const captureIfNeeded = (event: ToggleEvent) => {
        if (event.newState === "closed") {
          activeSection.current = null;
          return;
        }
        if (activeSection.current == null) captureActiveSection();
      };
      // Capture before later bubble listeners, including tests that mutate the rail.
      directory.addEventListener("beforetoggle", captureIfNeeded, true);
      directory.dataset.sectionReady = "";
      return () => {
        delete directory.dataset.sectionReady;
        directory.removeEventListener("beforetoggle", captureIfNeeded, true);
      };
    },
    [captureActiveSection],
  );

  return (
    <>
      <button
        ref={trigger}
        type="button"
        className={styles.trigger}
        aria-controls="sections"
        popoverTarget="sections"
        aria-label="Sections"
        aria-description="Explore all pages, local sections and shortcuts"
        onPointerDown={captureActiveSection}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ")
            captureActiveSection();
        }}
      >
        <Icon path="M3 5h18M3 12h18M3 19h18" />
        <span>Sections</span>
      </button>
      <nav
        ref={menu}
        id="sections"
        aria-label="Explore SolPQ"
        popover="auto"
        className={styles.menu}
        onToggle={(e) => {
          if (!e.currentTarget.matches(":popover-open")) return;
          e.currentTarget.scrollTop = 0;
          const here = activeSection.current ?? location.hash;
          activeSection.current = null;
          for (const link of e.currentTarget.querySelectorAll('a[href^="#"]')) {
            if (here && link.getAttribute("href") === here)
              link.setAttribute("aria-current", "location");
            else link.removeAttribute("aria-current");
          }
        }}
        onBlur={(e) => {
          if (
            e.relatedTarget &&
            !e.currentTarget.contains(e.relatedTarget) &&
            e.relatedTarget !== trigger.current
          )
            e.currentTarget.hidePopover();
        }}
        onClick={(event) => {
          if (event.target instanceof Element && event.target.closest("a"))
            event.currentTarget.hidePopover();
        }}
      >
        <div className={styles.menuTop}>
          <span>Explore SolPQ</span>
          <button
            type="button"
            popoverTarget="sections"
            popoverTargetAction="hide"
            aria-label="Close sections"
          >
            <Icon path="M6 6l12 12M6 18 18 6" size={18} />
          </button>
        </div>
        {children}
      </nav>
    </>
  );
}
