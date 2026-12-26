import { readFileSync } from "node:fs";
import mainnetWeek from "../../public/mainnet-week.json";
import { providers, datasetCredit } from "../../lib/providers";
import { CompareSlots } from "./CompareSlots";
import s from "./Providers.module.css";

type Service = (typeof providers)[number]["services"][number];
const fmt = (n: number) => n.toLocaleString("en-US");

function coverage(service: Service) {
  if (!/^\/[a-z0-9_-]+\.json$/.test(service.dataset))
    throw Error("Invalid dataset path");
  const sample = JSON.parse(readFileSync("public" + service.dataset, "utf8"));
  if (
    sample.source !== service.source ||
    sample.cluster !== "mainnet-beta" ||
    sample.commitment !== "finalized" ||
    sample.schemaVersion !== 1
  )
    throw Error("Unexpected data source for " + service.id);
  if (service.coverage === "mainnetWeek") {
    return {
      range: sample.start + " through " + sample.days.at(-1).date + " UTC",
      total:
        fmt(sample.blocks) +
        " finalized blocks · " +
        fmt(sample.groups.all.measured) +
        " modeled transactions",
    };
  }
  if (service.coverage !== "laserStreamDay")
    throw Error("Unsupported coverage");
  const { day } = sample.windows;
  const stamp = (t: string) => t.slice(0, 16).replace("T", " ");
  return {
    range: stamp(day.firstTime) + " – " + stamp(day.lastTime) + " UTC",
    total:
      fmt(day.blocks) +
      " sampled blocks · " +
      fmt(day.measured) +
      " modeled transactions",
  };
}

export function ProviderByline({ dataset }: { dataset: string }) {
  const { provider, service } = datasetCredit(dataset);
  return (
    <p className={s.byline}>
      <a href={service.creditUrl ?? provider.url}>
        <img src={provider.logo} alt="" />
        {service.credit ?? service.name}
      </a>
      <span>{service.short}</span>
      <a className={s.details} href="#data-providers">
        Disclosure ↑
      </a>
    </p>
  );
}

export default function Providers() {
  return (
    <section
      id="data-providers"
      className={`replay-section bench-section ${s.root}`}
      aria-labelledby="providers-heading"
    >
      <div className={s.heading}>
        <div>
          <h2 id="providers-heading">Mainnet data providers</h2>
          <p className="sim-sub">
            Explore finalized blocks by source. The weekly replay and stream
            samples cover different periods.
          </p>
        </div>
      </div>
      <div className={s.providers}>
        {providers.map((provider) => {
          const current = provider.services.filter(
            (service) => !service.archived,
          );
          if (!current.length) return null;
          const common = current.every(
            (service) => service.support === current[0].support,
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
                {common && (
                  <p className={s.statement}>
                    {common.metadata.support.disclosure}
                  </p>
                )}
                <div className={s.services}>
                  {current.map((service) => {
                    const study = coverage(service);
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
                            <span>{service.metadata.support.disclosure}</span>
                          </>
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
      <CompareSlots
        baseline={mainnetWeek.source}
        url={mainnetWeek.methodology.slots}
      />
    </section>
  );
}
