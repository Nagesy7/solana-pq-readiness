"use client";
import { useEffect, useRef, useState } from "react";
import Icon from "./Icon";
import styles from "./DecisionDashboard.module.css";

export default function CopyReadiness({ text }: { text: string }) {
  const [state, setState] = useState<"idle" | "copied" | "manual">("idle");
  const field = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (state === "manual") field.current?.select();
    if (state !== "copied") return;
    const timer = setTimeout(() => setState("idle"), 2500);
    return () => clearTimeout(timer);
  }, [state]);
  return (
    <div className={styles.copy}>
      <button
        type="button"
        onClick={async () => {
          if (state === "manual") {
            setState("idle");
            return;
          }
          try {
            await navigator.clipboard.writeText(text);
            setState("copied");
          } catch {
            setState("manual");
          }
        }}
      >
        <Icon
          path={
            state === "copied" ? "M4 12l5 5L20 6" : "M8 8h12v13H8zM4 16V3h12"
          }
        />
        {state === "manual"
          ? "Close summary"
          : state === "copied"
            ? "Summary copied"
            : "Copy decision summary"}
      </button>
      <span role="status">
        {state === "copied"
          ? "Summary copied"
          : state === "manual"
            ? "Clipboard unavailable. Copy the selected text."
            : ""}
      </span>
      {state === "manual" && (
        <label>
          Select and copy the decision summary
          <textarea
            ref={field}
            readOnly
            rows={8}
            value={text}
            onFocus={(event) => event.currentTarget.select()}
          />
        </label>
      )}
    </div>
  );
}
