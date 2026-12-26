"use client";
import { useRef } from "react";
import Icon from "./Icon";
import styles from "./SiteHeader.module.css";

export default function SectionMenu({
  children,
}: {
  children: React.ReactNode;
}) {
  const trigger = useRef<HTMLButtonElement>(null);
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
      >
        <Icon path="M3 5h18M3 12h18M3 19h18" />
        <span>Sections</span>
      </button>
      <nav
        id="sections"
        aria-label="Explore SolPQ"
        popover="auto"
        className={styles.menu}
        onToggle={(e) => {
          if (!e.currentTarget.matches(":popover-open")) return;
          e.currentTarget.scrollTop = 0;
          const here =
            document
              .querySelector('.report-rail a[aria-current="location"]')
              ?.getAttribute("href") ?? location.hash;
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
