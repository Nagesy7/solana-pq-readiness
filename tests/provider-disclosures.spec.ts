import { test, expect } from "@playwright/test";
import {
  featuredCredit,
  researchSupporters,
  registerProviders,
  describeSupport,
  supportPhase,
} from "../lib/providerSupport";
import { providers } from "../lib/providers";
import registry from "../public/providers.json";

test("support follows the dataset across different terms and providers", () => {
  const provider = registry.providers[0],
    service = provider.services[0];
  const other = {
    ...provider,
    id: "other",
    name: "Example",
    services: ["complimentary", "self-funded", "sponsored", "community"].map(
      (support, i) => ({
        ...service,
        id: String(i),
        dataset: "/example-" + i + ".json",
        source: "Example RPC",
        support,
      }),
    ),
  };
  const registered = registerProviders({ providers: [provider, other] })[1];
  expect(registered.services.map((s) => s.label)).toEqual([
    "Infrastructure support",
    "Independently funded",
    "Research sponsor",
    "Community contributor",
  ]);
  for (const s of registered.services)
    expect(s.metadata.attribution).not.toContain("Helius");
  expect(registered.services[1].metadata.support.disclosure).toContain(
    "SolPQ paid",
  );
  expect(registered.services[2].metadata.support.disclosure).toContain(
    "provided funding",
  );
  expect(() => describeSupport("Example", "unknown")).toThrow();
  expect(() =>
    registerProviders({
      providers: [provider, { ...other, services: [service] }],
    }),
  ).toThrow(/duplicate/);
});
test("public studies, historical snapshots and mobile bylines disclose support", async ({
  page,
  request,
}) => {
  const now = Date.now();
  await page.clock.setFixedTime(new Date(now));
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("/research/#data-providers");
  const section = page.locator("#data-providers");
  for (const provider of providers) {
    const current = provider.services.filter((s) => featuredCredit(s, now));
    if (current.length) {
      const title = current.every(
        (s) =>
          s.support === current[0].support &&
          s.agreement === current[0].agreement,
      )
        ? current[0].heading
        : provider.name;
      await expect(
        section.getByRole("heading", { name: title, exact: true }).first(),
      ).toBeVisible();
    }
    for (const service of provider.services) {
      const snapshot = await (await request.get(service.dataset)).json();
      expect(snapshot.support).toEqual(service.metadata.support);
      expect(snapshot.attribution).toBe(service.metadata.attribution);
      if (service.term?.startedOn)
        await expect(
          section
            .locator('time[datetime="' + service.term.startedOn + '"]')
            .first(),
        ).toBeVisible();
      const past = !featuredCredit(service, now);
      if (past) {
        const history = section.locator("#provider-history");
        await expect(
          history.locator('a[href="' + service.dataset + '"]'),
        ).toBeVisible();
        await expect(history).toContainText(snapshot.support.disclosure);
        if (service.credit)
          await expect(history).toContainText(
            "Original credit · " + service.credit,
          );
      }
      if (service.archived) continue;
      await expect(section).toContainText(snapshot.support.disclosure);
      if (service.href.startsWith("#")) {
        const chart = page.locator(service.href);
        await expect(chart).toContainText(
          past ? service.metadata.support.statement : service.short,
        );
        await chart
          .locator('[data-study="' + service.dataset + '"]')
          .getByRole("link", { name: /Disclosure/ })
          .click();
        await expect(section).toBeInViewport();
      }
    }
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
});

test("agreements expire at the UTC boundary independently of saved attribution", () => {
  const endsAt = "2030-01-01T00:00:00Z",
    end = Date.parse(endsAt);
  const base = registry.providers[0];
  const example = {
    ...base,
    agreements: [
      { id: "initial", endsAt },
      { id: "renewal" },
      { id: "closed", ended: true },
    ],
    services: base.services.slice(0, 3).map((service, i) => ({
      ...service,
      agreement: ["initial", "renewal", "closed"][i],
    })),
  };
  const services = registerProviders({ providers: [example] })[0].services;
  const [scheduled, renewal, closed] = services;
  expect(supportPhase(scheduled.term, null)).toBe("dated");
  expect(supportPhase(scheduled.term, end - 1)).toBe("current");
  expect(supportPhase(scheduled.term, end)).toBe("ended");
  expect(supportPhase(renewal.term, end + 1)).toBe("undated");
  expect(featuredCredit(renewal, end + 1)).toBe(false);
  expect(featuredCredit(scheduled, end)).toBe(false);
  expect(supportPhase(closed.term, null)).toBe("ended");
  expect(services.map((service) => service.metadata)).toEqual(
    providers[0].services.slice(0, 3).map((service) => service.metadata),
  );
  for (const invalid of [
    { endsAt: "2030-02-31T00:00:00Z" },
    { endsAt: "2030-01-01" },
    { endsAt, ended: true },
  ]) {
    expect(() =>
      registerProviders({
        providers: [
          { ...example, agreements: [{ id: "initial", ...invalid }] },
        ],
      }),
    ).toThrow(/UTC end time/);
  }
  expect(() =>
    registerProviders({ providers: [{ ...example, agreements: [] }] }),
  ).toThrow(/Unknown agreement/);
});

test("agreement dates are separate from block dates and reject reversed intervals", () => {
  const provider = registry.providers[0];
  const register = (startedOn: string, endsAt?: string) =>
    registerProviders({
      providers: [
        {
          ...provider,
          agreements: [{ id: "sample", startedOn, endsAt }],
          services: [{ ...provider.services[0], agreement: "sample" }],
        },
      ],
    })[0].services[0];
  expect(supportPhase(register("2026-12-26").term, null)).toBe("open");
  expect(() => register("2026-02-30")).toThrow(/start date/);
  expect(() => register("2026-12-26", "2026-12-25T00:00:00Z")).toThrow(
    /end time/,
  );
  expect(register("2026-12-26").metadata).toEqual(
    providers[0].services[0].metadata,
  );
});

test("the open research page changes credit at the public support boundary", async ({
  page,
}) => {
  const service = providers
    .flatMap((p) => p.services)
    .find(
      (s) =>
        !s.archived &&
        s.term?.startedOn &&
        !s.term.ended &&
        s.href.startsWith("#"),
    );
  test.skip(!service, "No published support start available");
  if (!service) return;
  const start = Date.parse(service.term!.startedOn!);
  await page.clock.install({ time: new Date(start - 60000) });
  await page.goto("/research/#data-providers");
  const chart = page.locator(service.href);
  await expect(chart).toContainText(service.source);
  await expect(chart.getByRole("link", { name: /Disclosure/ })).toHaveCount(0);
  await page.clock.fastForward(60001);
  await expect(chart).toContainText(service.short);
  await expect(chart.getByRole("link", { name: /Disclosure/ })).toHaveCount(1);
  if (service.term?.endsAt) {
    const end = Date.parse(service.term.endsAt);
    await page.clock.pauseAt(new Date(end - 1));
    await page.clock.fastForward(1);
    await expect(chart).toContainText("Support ended");
  }
});

test("registry rejects extra private fields before publishing", () => {
  const provider = registry.providers[0];
  for (const item of [
    { ...provider, internalNotes: "example" },
    {
      ...provider,
      services: [{ ...provider.services[0], billingAccount: "example" }],
    },
    {
      ...provider,
      agreements: [{ ...provider.agreements[0], operatorEmail: "example" }],
    },
  ]) {
    expect(() => registerProviders({ providers: [item] })).toThrow(
      /Unexpected field/,
    );
  }
});

test("homepage groups active contributions and retires logos with the last eligible study", () => {
  const base = registry.providers[0];
  const service = base.services[0];
  const start = "2026-01-01";
  const end = "2026-02-01T00:00:00Z";
  const example = (id: string, support: string, archived = false) => ({
    ...base,
    id,
    name: id,
    logo: "/providers/" + id + ".svg",
    agreements: [{ id: "trial", startedOn: start, endsAt: end }],
    services: [1, 2].map((n) => ({
      ...service,
      id: id + n,
      dataset: "/" + id + n + ".json",
      agreement: "trial",
      archived,
      support,
    })),
  });
  const fixtures = registerProviders({
    providers: [
      example("one", "complimentary"),
      example("two", "sponsored"),
      example("archive", "complimentary", true),
      example("purchase", "self-funded"),
    ],
  });
  expect(researchSupporters(fixtures, null)).toEqual([]);
  expect(researchSupporters(fixtures, Date.parse(start) - 1)).toEqual([]);
  const active = researchSupporters(fixtures, Date.parse(start));
  expect(active.map((p) => p.id)).toEqual(["one", "two"]);
  expect(active[0].labels).toEqual(["Complimentary infrastructure access"]);
  expect(active[1].labels).toEqual(["Research sponsored by two"]);
  expect(researchSupporters(fixtures, Date.parse(end))).toEqual([]);
});

test("homepage names research supporters below the hero and links to disclosures", async ({
  page,
}) => {
  const now = Date.now();
  await page.clock.setFixedTime(new Date(now));
  await page.goto("/");
  const strip = page.getByRole("complementary", { name: "Research support" });
  const active = researchSupporters(providers, now);
  if (!active.length) {
    await expect(strip).toHaveCount(0);
    return;
  }
  await expect(
    page.locator(
      '.hero + section:has(#start) + aside[aria-label="Research support"]',
    ),
  ).toBeVisible();
  await expect(strip.locator("img")).toHaveCount(active.length);
  for (const provider of active) {
    const link = strip.getByRole("link", { name: provider.name, exact: true });
    await expect(link).toHaveAttribute("href", provider.url);
    const logo = link.locator("img");
    await expect(logo).toHaveAttribute("src", provider.logo);
    await expect
      .poll(() => logo.evaluate((img: HTMLImageElement) => img.naturalWidth))
      .toBeGreaterThan(0);
    for (const text of provider.labels)
      await expect(link.locator("..")).toContainText(text);
  }
  for (const width of [320, 390, 641, 832, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    expect(await strip.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
      true,
    );
  }
  await strip.getByRole("link", { name: "Support details" }).click();
  await expect(page).toHaveURL(/\/research\/#data-providers$/);
  await expect(page.locator("#data-providers")).toBeInViewport();
});
