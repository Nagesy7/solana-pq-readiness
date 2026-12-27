import lifi from "../../data/lifi-reader.json";
import status from "../../data/edgenet-status-history.json";
import fees from "../../data/fee-rounding.json";
import nonce from "../../public/nonce-reader.json";
import { source } from "../../lib/site";
import s from "./interop.module.css";
import styles from "./InteropChecks.module.css";

function roundTrips(id: string) {
  const rows = lifi.variants
    .find((v) => v.id === id)!
    .outcomes.filter((o) => o.format === "v2");
  return (
    rows.filter((o) => "wireRoundTrip" in o && o.wireRoundTrip).length +
    "/" +
    rows.length
  );
}

export default function InteropChecks() {
  const individual = status.kitIndividual.results;
  const finalized = (mode: "default" | "historical") =>
    individual.filter((r) => r[mode].status === "finalized").length;
  const quotes = fees.live.formats.flatMap(({ observations }) => {
    const base = observations.find((r) => r.microLamports === 0)!.feeLamports;
    return observations.map((r) => {
      const match = fees.cases.find(
        (c) => c.units === r.units && c.microLamports === r.microLamports,
      )!;
      return r.feeLamports - base - match.pinnedPriorityLamports;
    });
  });
  const wallet = nonce.wallet;
  const mixed = nonce.mixed.filter(
    (r) =>
      r.signaturesVerified &&
      r.firstSignaturePreserved &&
      !r.partialVerified &&
      r.lifetime === "nonce" &&
      r.lookupIdMatches &&
      r.wireRoundTrip,
  );
  const rows = [
    {
      title: "LI.FI reader",
      scope: "Saved V2 wires",
      metric: roundTrips("locked") + " → " + roundTrips("experimental"),
      label: "Exact round trips",
      detail:
        "Locked Kit " +
        lifi.variants.find((v) => v.id === "locked")!.version +
        " versus experimental Kit. The adapter advertises legacy and V0. This test skips wallet selection and bridge submission.",
      href: "https://github.com/" + lifi.repo + "/tree/" + lifi.commit,
      link: "Pinned source ↗",
    },
    {
      title: "Reference wallet",
      scope: "Offline signing",
      metric: wallet.bytes.toLocaleString("en-US") + " B",
      label: "One ML-DSA-44 signer",
      detail:
        wallet.signaturesVerified &&
        wallet.wireRoundTrip &&
        wallet.lookupIdMatches &&
        wallet.lifetime === "nonce" &&
        mixed.length === 4 &&
        nonce.mixed.length === 4 ? (
          <>
            Kit recognized a nonce and matched the bytes and ID. Mixed Ed25519
            and ML-DSA-44 signing passed {mixed.length}/{nonce.mixed.length}{" "}
            checks.{" "}
            {mixed.every((r) => r.bytes === mixed[0].bytes) && (
              <>
                Both payer choices and signing orders produced{" "}
                {mixed[0].bytes.toLocaleString("en-US")} B, versus{" "}
                {nonce.coSigning.bytes.toLocaleString("en-US")} B for two
                ML-DSA-44 signers.{" "}
              </>
            )}
            No external wallet or validator participated.
          </>
        ) : (
          "Wallet checks failed or are incomplete. Review the saved results."
        ),
      href: "/nonce-reader.json",
      link: "Nonce results ↗",
    },
    {
      title: "Edgenet lookup",
      scope: "Read-only RPC",
      metric: finalized("default") + " → " + finalized("historical"),
      label: "Finalized results from " + individual.length + " IDs",
      detail:
        "Individual Kit requests used the default lookup, then searched transaction history for slot " +
        status.slot.toLocaleString("en-US") +
        ". A missing recent status alone cannot establish failure.",
      href: source + "/blob/main/data/edgenet-status-history.json",
      link: "Compare batches ↗",
    },
    {
      title: "Priority fees",
      scope: "Unsigned mainnet quotes",
      metric:
        quotes.filter((delta) => delta === 1).length + "/" + quotes.length,
      label: "One lamport above projection",
      detail:
        "Legacy and V0 fee quotes compared with the pinned MetaMask calculator’s rounding rule. The experiment leaves wallet display and V2 pricing untested.",
      href: source + "/blob/main/data/fee-rounding.json",
      link: "Inspect quotes ↗",
    },
  ];
  return (
    <section
      className={s.block}
      id="interop-checks"
      aria-labelledby="interop-checks-title"
    >
      <div className={s.head}>
        <h2 id="interop-checks-title">Wallet and RPC checks</h2>
        <a href="/interop.json">Agent data (JSON) ↗</a>
      </div>
      <p>
        Each row tests a separate step. A successful decode alone cannot
        establish that a wallet can sign or a validator will accept a
        transaction.
      </p>
      <div className={styles.checks}>
        {rows.map((row) => (
          <article key={row.title}>
            <div>
              <h3>{row.title}</h3>
              <span>{row.scope}</span>
            </div>
            <div>
              <strong>{row.metric}</strong>
              <span>{row.label}</span>
            </div>
            <div className={styles.detail}>{row.detail}</div>
            <a href={row.href}>{row.link}</a>
          </article>
        ))}
      </div>
    </section>
  );
}
