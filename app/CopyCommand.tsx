"use client";
import { useEffect, useRef, useState } from "react";
import styles from "./developers/guide.module.css";

export default function Command({
  text,
  block = false,
  label,
}: {
  text: string;
  block?: boolean;
  label?: string;
}) {
  const [state, setState] = useState("Copy");
  const code = useRef<HTMLElement>(null);
  const manual = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (state === "Copy") return;
    if (manual.current) {
      manual.current.select();
      return;
    }
    const timeout = setTimeout(() => setState("Copy"), 2500);
    return () => clearTimeout(timeout);
  }, [state]);
  return (
    <div className={styles.command} data-block={block || undefined}>
      {block && <span className={styles.commandLabel}>{label}</span>}
      {state === "Close" ? (
        // A rendered code selection can omit the workflow’s final newline.
        <textarea
          ref={manual}
          className={styles.block}
          aria-label={`Copy manually: ${label ?? "Command"}`}
          readOnly
          rows={12}
          value={text}
          onFocus={(event) => event.currentTarget.select()}
        />
      ) : (
        <code
          ref={code}
          className={block ? styles.block : undefined}
          tabIndex={block ? 0 : undefined}
          role={block ? "group" : undefined}
          aria-label={block ? label : undefined}
        >
          {text}
        </code>
      )}
      <button
        type="button"
        aria-live="polite"
        aria-label={`${state}: ${label ?? text}`}
        onClick={async () => {
          if (state === "Close") {
            setState("Copy");
            return;
          }
          try {
            await navigator.clipboard.writeText(text);
            setState("Copied");
          } catch {
            if (block) {
              setState("Close");
              return;
            }
            const selection = window.getSelection();
            if (selection && code.current) {
              selection.selectAllChildren(code.current);
              setState("Copy manually");
            } else setState("Select text");
          }
        }}
      >
        {state}
      </button>
    </div>
  );
}
