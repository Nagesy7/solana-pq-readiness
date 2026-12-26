import { readFileSync } from "node:fs";
import mainnetWeek from "../../public/mainnet-week.json";
import registry from "../../public/providers.json";
import { CompareSlots } from "./CompareSlots";
import s from "./Providers.module.css";

type Service = {
  id: string;
  name: string;
  coverage: "mainnetWeek" | "laserStreamDay";
  dataset: string;
  source: string;
  href: string;
  credit?: string;
  creditUrl?: string;
};
type Provider = {
  id: string;
  name: string;
  url: string;
  logo: string;
  services: Service[];
};

const providers = registry.providers as Provider[];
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

function getProvider(providerId: string, serviceId: string) {
  const provider = providers.find((item) => item.id === providerId);
  const service = provider?.services.find((item) => item.id === serviceId);
  return provider && service ? { provider, service } : null;
}

export function ProviderByline({
  providerId,
  serviceId,
  includeServiceCredit = false,
}: {
  providerId: string;
  serviceId: string;
  includeServiceCredit?: boolean;
}) {
  const access = getProvider(providerId, serviceId);
  if (!access) return null;
  const { provider, service } = access;

  return (
    <p className={s.byline}>
      <a href={service.creditUrl ?? provider.url}>
        <img src={provider.logo} alt="" />
        {includeServiceCredit && service.credit ? service.credit : service.name}
      </a>
      <span>Analysis by SolPQ</span>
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
        {providers.map((provider) => (
          <article className={s.provider} key={provider.id}>
            <a
              className={s.brand}
              href={provider.url}
              aria-label={`${provider.name} website`}
            >
              <img src={provider.logo} alt={provider.name} />
            </a>
            <div className={s.body}>
              <p className={s.statement}>
                Data access provided by{" "}
                <a href={provider.url}>{provider.name}</a>. Analysis by SolPQ.
              </p>
              <div className={s.services}>
                {provider.services.map((service) => {
                  const study = coverage(service);
                  return (
                    <a
                      className={s.service}
                      href={service.href}
                      key={service.id}
                    >
                      <strong>{service.name}</strong>
                      <span>{study.total}</span>
                      <small>{study.range}</small>
                    </a>
                  );
                })}
              </div>
            </div>
          </article>
        ))}
      </div>
      <CompareSlots
        baseline={mainnetWeek.source}
        url={mainnetWeek.methodology.slots}
      />
    </section>
  );
}
