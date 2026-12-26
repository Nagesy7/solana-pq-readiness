type Service = {
  id: string;
  name: string;
  coverage: string;
  dataset: string;
  source: string;
  href: string;
  credit?: string;
  creditUrl?: string;
  support: string;
  archived?: boolean;
};
type Provider = {
  id: string;
  name: string;
  url: string;
  logo: string;
  services: Service[];
};

export function describeSupport(name: string, kind: string) {
  switch (kind) {
    case "complimentary":
      return {
        label: "Infrastructure support",
        heading: "Infrastructure supported by " + name,
        short: "Complimentary infrastructure access",
        statement:
          name +
          " provided complimentary infrastructure access for this research.",
      };
    case "self-funded":
      return {
        label: "Independently funded",
        heading: "Independently funded by SolPQ",
        short: "Access paid for by SolPQ",
        statement: "SolPQ paid for access to " + name + " infrastructure.",
      };
    case "sponsored":
      return {
        label: "Research sponsor",
        heading: "Research sponsored by " + name,
        short: "Research sponsored by " + name,
        statement: name + " provided funding for this research.",
      };
    case "community":
      return {
        label: "Community contributor",
        heading: "Community contribution from " + name,
        short: "Community contribution",
        statement:
          name + " contributed data or infrastructure to this research.",
      };
    default:
      throw Error("Unknown support category for " + name);
  }
}

export function registerProviders(registry: { providers: Provider[] }) {
  const datasets = new Set<string>(),
    ids = new Set<string>();
  return registry.providers.map((provider) => {
    if (
      !provider.id ||
      ids.has(provider.id) ||
      !provider.name.trim() ||
      !provider.services.length
    )
      throw Error("Invalid or duplicate provider " + provider.id);
    ids.add(provider.id);
    const services = new Set<string>();
    return {
      ...provider,
      services: provider.services.map((service) => {
        if (
          !service.id ||
          services.has(service.id) ||
          !/^\/[a-z0-9_-]+\.json$/.test(service.dataset) ||
          datasets.has(service.dataset)
        )
          throw Error(
            "Invalid or duplicate provider dataset " + service.dataset,
          );
        datasets.add(service.dataset);
        services.add(service.id);
        const description = describeSupport(provider.name, service.support);
        const disclosure =
          description.statement +
          " SolPQ independently developed the methodology, ran the benchmarks and analyzed the results.";
        const attribution =
          (service.credit || service.source) + ". " + disclosure;
        return {
          ...service,
          ...description,
          metadata: {
            attribution,
            support: {
              providerId: provider.id,
              serviceId: service.id,
              category: service.support,
              label: description.label,
              statement: description.statement,
              disclosure,
            },
          },
        };
      }),
    };
  });
}
