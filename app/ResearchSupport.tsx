"use client";

import { providers } from "../lib/providers";
import { researchSupporters } from "../lib/providerSupport";
import { useSupportTime } from "./useSupportTime";
import Icon from "./Icon";
import s from "./ResearchSupport.module.css";

export default function ResearchSupport() {
  const supporters = researchSupporters(providers, useSupportTime());
  if (!supporters.length) return null;

  return (
    <aside className={s.strip} aria-label="Research support">
      <span className={s.label}>Research supported by</span>
      <ul className={s.logos}>
        {supporters.map(({ id, name, url, logo, labels }) => (
          <li key={id}>
            <a href={url}>
              <img src={logo} alt={name} width="134" height="28" />
            </a>
            <span>{labels.join(" · ")}</span>
          </li>
        ))}
      </ul>
      <a className={s.details} href="#scoring">
        Method and corrections
      </a>
      <a className={s.details} href="/research/#data-providers">
        Support details <Icon size={15} path="M4 12h16m-6-6 6 6-6 6" />
      </a>
    </aside>
  );
}
