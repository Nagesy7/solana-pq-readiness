"use client";
import { useEffect, useState } from "react";
import { providers, datasetCredit } from "../../lib/providers";
import { featuredCredit, supportPhase } from "../../lib/providerSupport";
import s from "./Providers.module.css";
const deadlines = providers.flatMap((p) =>
  p.services.flatMap((s) =>
    [s.term?.startedOn, s.term?.endsAt].flatMap((d) =>
      d ? [Date.parse(d)] : [],
    ),
  ),
);
const utc = (iso: string) => iso.slice(0, -1).replace("T", " ") + " UTC";

// Static HTML uses date-only attribution for scheduled terms until the browser clock is available.
function useSupportTime() {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    if (!deadlines.length) return;
    let timer: number | undefined;
    function refresh() {
      window.clearTimeout(timer);
      const time = Date.now();
      setNow(time);
      const next = Math.min(...deadlines.filter((d) => d > time));
      if (Number.isFinite(next))
        timer = window.setTimeout(refresh, Math.min(next - time, 2147483647));
    }
    refresh();
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("pageshow", refresh);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("pageshow", refresh);
    };
  }, []);
  return now;
}

type Service = (typeof providers)[number]["services"][number];
function status(service: Service, now: number | null) {
  const phase = supportPhase(service.term, now);
  if (phase === "pending") return "Support has not started";
  if (phase === "undated" && !service.archived) return "Dates unavailable";
  if (phase === "dated")
    return "Support end date · " + utc(service.term!.endsAt!);
  if (phase === "ended")
    return (
      "Support ended" +
      (service.term?.endsAt ? " · " + utc(service.term.endsAt) : "")
    );
  return "Archived study";
}

export function ProviderByline({ dataset }: { dataset: string }) {
  const { provider, service } = datasetCredit(dataset);
  const now = useSupportTime();
  const current = featuredCredit(service, now);
  if (supportPhase(service.term, now) === "pending")
    return (
      <p data-study={dataset} className={s.byline}>
        {service.source}
      </p>
    );
  return (
    <p data-study={dataset} className={s.byline}>
      {current ? (
        <a href={service.creditUrl ?? provider.url}>
          <img src={provider.logo} alt="" />
          {service.credit ?? service.name}
        </a>
      ) : (
        <strong>{service.source}</strong>
      )}
      <span>
        {current
          ? service.short
          : service.metadata.support.statement + " " + status(service, now)}
      </span>
      <a
        className={s.details}
        href={
          current
            ? "#data-providers"
            : "#history-" + service.dataset.slice(1, -5)
        }
      >
        Disclosure ↑
      </a>
    </p>
  );
}

function StartDate({ date }: { date: string }) {
  const label = new Date(date).toLocaleDateString("en-US", {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  return (
    <small className={s.start}>
      Support began <time dateTime={date}>{label}</time>
    </small>
  );
}

export function ProviderList({
  studies,
}: {
  studies: Record<string, { range: string; total: string }>;
}) {
  const now = useSupportTime();
  const history = new Map<string, Service[]>();
  for (const provider of providers)
    for (const service of provider.services) {
      if (
        featuredCredit(service, now) ||
        supportPhase(service.term, now) === "pending"
      )
        continue;
      const key = JSON.stringify([
        provider.id,
        service.agreement ?? service.id,
        service.support,
      ]);
      const group = history.get(key) ?? [];
      group.push(service);
      history.set(key, group);
    }
  return (
    <>
      <div className={s.providers}>
        {providers.map((provider) => {
          const current = provider.services.filter((service) =>
            featuredCredit(service, now),
          );
          if (!current.length) return null;
          const common = current.every(
            (service) =>
              service.support === current[0].support &&
              service.agreement === current[0].agreement,
          )
            ? current[0]
            : null;
          return (
            <article className={s.provider} key={provider.id}>
              <a
                className={s.brand}
                href={provider.url}
                aria-label={`${provider.name} website`}
              >
                <img src={provider.logo} alt={provider.name} />
              </a>
              <div className={s.body}>
                <h3 className={s.title}>{common?.heading ?? provider.name}</h3>
                {common?.term?.startedOn && (
                  <StartDate date={common.term.startedOn} />
                )}
                {common && (
                  <p className={s.statement}>
                    {common.metadata.support.disclosure}
                  </p>
                )}
                <div className={s.services}>
                  {current.map((service) => {
                    const study = studies[service.dataset];
                    return (
                      <a
                        className={s.service}
                        href={service.href}
                        key={service.id}
                      >
                        <strong>
                          {service.name} <span aria-hidden="true">↗</span>
                        </strong>
                        {!common && (
                          <>
                            <b className={s.category}>{service.label}</b>
                            {service.term?.startedOn && (
                              <StartDate date={service.term.startedOn} />
                            )}
                            <span>{service.metadata.support.disclosure}</span>
                          </>
                        )}
                        {service.term?.endsAt && (
                          <small>Support ends {utc(service.term.endsAt)}</small>
                        )}
                        <span>{study.total}</span>
                        <small>{study.range}</small>
                      </a>
                    );
                  })}
                </div>
              </div>
            </article>
          );
        })}
      </div>

      <div id="provider-history" className={s.history}>
        <h3 className={s.title}>Support history</h3>
        {!history.size && (
          <p className={s.statement}>
            Past support and archived studies will appear here.
          </p>
        )}
        {[...history.entries()].map(([key, group]) => {
          const first = group[0];
          const ended = supportPhase(first.term, now) === "ended";
          const category =
            ended && first.support === "sponsored"
              ? "Past research sponsor"
              : first.label;
          return (
            <article className={s.record} key={key}>
              <div>
                <strong>
                  {
                    providers.find(
                      (p) => p.id === first.metadata.support.providerId,
                    )?.name
                  }
                </strong>
                <small>{category}</small>
                {first.term?.startedOn && (
                  <StartDate date={first.term.startedOn} />
                )}
                <small>{status(first, now)}</small>
              </div>
              <div>
                <p className={s.statement}>
                  {first.metadata.support.disclosure}
                </p>
                {group.map((service) => (
                  <div
                    key={service.dataset}
                    id={"history-" + service.dataset.slice(1, -5)}
                    className={s.study}
                  >
                    <strong>{service.name}</strong>
                    {studies[service.dataset] && (
                      <small>{studies[service.dataset].range}</small>
                    )}
                    {service.credit && (
                      <small>Original credit · {service.credit}</small>
                    )}
                    <a
                      href={service.href}
                      aria-label={"View study · " + service.name}
                    >
                      View study →
                    </a>
                    <a
                      href={service.dataset}
                      aria-label={"Dataset (JSON) · " + service.name}
                    >
                      Dataset (JSON) ↗
                    </a>
                  </div>
                ))}
              </div>
            </article>
          );
        })}
      </div>
    </>
  );
}
