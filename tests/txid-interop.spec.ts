import { expect, test } from "@playwright/test";
import published from "../public/txid-interop.json";
import { txidInteropDataset } from "../lib/txid-interop";
import {
  parseTransactionLookup,
  transactionIdFromIndexKey,
} from "../lib/sdk/txid";

type V2Case = (typeof published.cases)[number] & {
  transactionId?: string;
  indexKeyBase58?: string;
};

test("publishes a reproducible offline TxV2 lookup and storage matrix", async ({
  request,
}) => {
  const response = await request.get("/txid-interop.json");
  expect(response.ok()).toBeTruthy();
  expect(await response.json()).toEqual(published);
  expect(txidInteropDataset()).toEqual(published);
  expect(published.schemaVersion).toBe(1);
  expect(published.scope).toMatch(/not a deployed RPC contract/i);
  expect(published.source.agaveCommit).toMatch(/^[a-f0-9]{40}$/);
  expect(published.source.sdkCommit).toMatch(/^[a-f0-9]{40}$/);
  expect(published.source.agaveUrl).toContain(published.source.agaveCommit);
  expect(published.source.sdkUrl).toContain(published.source.sdkCommit);
  expect(
    published.storage.find(
      (row) => row.representation === "Signature-shaped lookup key",
    ),
  ).toMatchObject({
    binaryColumnBytes: 64,
    observedBase58Characters: [86, 88],
  });
});

test("parses TxV2 IDs, padded lookup keys, and legacy signatures by bytes", () => {
  const v2 = published.cases.filter(
    (row): row is V2Case => row.kind === "v2MessageHash",
  );
  expect(v2).toHaveLength(2);
  for (const row of v2) {
    const fromHex = parseTransactionLookup(row.transactionId!);
    expect(fromHex.inputEncoding).toBe("hex");
    expect(fromHex.kind).toBe("transactionId");
    expect(fromHex.display).toBe(row.transactionId);
    expect(transactionIdFromIndexKey(fromHex.key)).toBe(row.transactionId);

    const fromBase58 = parseTransactionLookup(row.indexKeyBase58!);
    expect(fromBase58.inputEncoding).toBe("base58");
    expect(fromBase58.kind).toBe("transactionId");
    expect(fromBase58.key).toEqual(fromHex.key);
    expect(fromBase58.display).toBe(row.transactionId);
    expect(row.indexKeyBase58!.length).toBe(row.indexKeyBase58Characters);

    expect(
      parseTransactionLookup(row.transactionId!.toUpperCase()).display,
    ).toBe(row.transactionId);
  }

  const legacy = published.cases.find((row) => row.kind === "legacySignature")!;
  const legacyLookup = parseTransactionLookup(legacy.signatureBase58!);
  expect(legacyLookup.inputEncoding).toBe("base58");
  expect(legacyLookup.kind).toBe("signature");
  expect(legacyLookup.display).toBe(legacy.signatureBase58);
  expect(transactionIdFromIndexKey(legacyLookup.key)).toBeUndefined();
  expect(() => parseTransactionLookup(legacy.transactionIdHex!)).toThrow();
});

test("rejects malformed or wrong-width lookup keys", () => {
  for (const row of published.rejected)
    expect(() => parseTransactionLookup(row.input)).toThrow();
});
