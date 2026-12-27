import { expect, test } from "@playwright/test";
import reader from "../public/nonce-reader.json";
import report from "../public/nonce-buffer.json";
import {
  assertSyntheticNonceLayout,
  nonceBufferReport,
  SYNTHETIC_NONCE_INPUTS,
} from "../replay/nonce-buffer";
import { buildV2Transaction, MlDsa44Signer } from "../lib/sdk/v2";

test("synthetic durable-nonce buffer report has verified round trips", async ({
  request,
}) => {
  expect(await (await request.get("/nonce-buffer.json")).json()).toEqual(
    report,
  );
  expect(report.documentation).toMatch(/^https:\/\//);
  expect(report.shapes).toHaveLength(3);
  for (const row of report.shapes) {
    expect(row.signaturesVerified).toBe(true);
    expect(row.roundTripBytes).toBe(row.wireBytes);
    expect(row.wireBytes).toBe(row.messageBytes + row.signerSlots);
  }
  expect(report.shapes[1]!.advanceFirst).toBe(true);
  expect(report.shapes[1]!.nonceWritable).toBe(true);
  expect(report.shapes[2]!.signerSlots).toBeGreaterThan(
    report.shapes[1]!.signerSlots,
  );
});

test("regenerates the public nonce fixture and rejects malformed layouts", async () => {
  // Importing the generator only exposes functions. It does not write an artifact.
  await expect(nonceBufferReport()).resolves.toEqual(report);
  expect(() =>
    buildV2Transaction({
      feePayer: new Uint8Array(32),
      lifetimeSpecifier: new Uint8Array(31),
      instructions: [],
    }),
  ).toThrow(/32-byte/);

  const payer = MlDsa44Signer.generate();
  const advance = (writable: boolean) => ({
    programId: SYNTHETIC_NONCE_INPUTS.system,
    keys: [
      {
        pubkey: SYNTHETIC_NONCE_INPUTS.nonceAccount,
        isSigner: false,
        isWritable: writable,
      },
      {
        pubkey: SYNTHETIC_NONCE_INPUTS.recentBlockhashesSysvar,
        isSigner: false,
        isWritable: false,
      },
      { pubkey: payer.addressBytes, isSigner: true, isWritable: false },
    ],
    data: SYNTHETIC_NONCE_INPUTS.advanceNonceData,
  });
  const transfer = {
    programId: SYNTHETIC_NONCE_INPUTS.system,
    keys: [
      { pubkey: payer.addressBytes, isSigner: true, isWritable: true },
      {
        pubkey: SYNTHETIC_NONCE_INPUTS.recipient,
        isSigner: false,
        isWritable: true,
      },
    ],
    data: SYNTHETIC_NONCE_INPUTS.transferData,
  };
  const message = (
    instructions: Parameters<typeof buildV2Transaction>[0]["instructions"],
  ) =>
    buildV2Transaction({
      feePayer: payer.addressBytes,
      lifetimeSpecifier: SYNTHETIC_NONCE_INPUTS.durableNonce,
      instructions,
    }).message;
  expect(() =>
    assertSyntheticNonceLayout(message([transfer, advance(true)])),
  ).toThrow(/first/);
  expect(() =>
    assertSyntheticNonceLayout(message([advance(false), transfer])),
  ).toThrow(/writable/);
});

test("Kit lifetime results match each published nonce buffer", async ({
  request,
}) => {
  expect(await (await request.get("/nonce-reader.json")).json()).toEqual(
    reader,
  );
  expect(reader.shapes).toEqual(
    report.shapes.map(({ authority, wireBytes }) => ({
      authority,
      bytes: wireBytes,
      lifetime: authority === "none" ? "blockhash" : "nonce",
      wireRoundTrip: true,
      hexadecimal64: true,
    })),
  );
});

test("mixed nonce signing covers both payer schemes and signing orders", async () => {
  const { mixedNonceFixtures } = await import("../replay/nonce-wallet");
  const fixtures = await mixedNonceFixtures();
  expect(fixtures.map((r) => [r.payer, r.authority, r.first])).toEqual([
    ["ml-dsa-44", "ed25519", "payer"],
    ["ml-dsa-44", "ed25519", "authority"],
    ["ed25519", "ml-dsa-44", "payer"],
    ["ed25519", "ml-dsa-44", "authority"],
  ]);
  expect(reader.mixed).toHaveLength(4);
  for (const [i, r] of fixtures.entries()) {
    expect(r.wire.length).toBe(4062);
    expect(reader.mixed[i]).toEqual({
      payer: r.payer,
      authority: r.authority,
      first: r.first,
      bytes: r.wire.length,
      lookupIdMatches: true,
      lifetime: "nonce",
      wireRoundTrip: true,
      hexadecimal64: true,
      signaturesVerified: true,
      firstSignaturePreserved: true,
      partialVerified: false,
    });
  }
  expect(fixtures[0].walletTxidHex).toBe(fixtures[1].walletTxidHex);
  expect(fixtures[2].walletTxidHex).toBe(fixtures[3].walletTxidHex);
  expect(fixtures[0].walletTxidHex).not.toBe(fixtures[2].walletTxidHex);
});
