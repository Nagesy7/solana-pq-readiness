import test from "node:test";
import assert from "node:assert/strict";
import {
  assertSyntheticNonceLayout,
  nonceBufferReport,
  SYNTHETIC_NONCE_INPUTS,
} from "./nonce-buffer";
import { buildV2Transaction, MlDsa44Signer } from "../lib/sdk/v2";

test("synthetic nonce buffers preserve byte and signature invariants", async () => {
  const report = await nonceBufferReport();
  assert.equal(report.shapes.length, 3);
  const [recent, nonce, separate] = report.shapes;
  assert.equal(recent!.advanceFirst, false);
  assert.equal(nonce!.advanceFirst, true);
  assert.equal(nonce!.nonceWritable, true);
  assert.equal(separate!.authority, "separate");
  for (const row of report.shapes) {
    assert.equal(row.signaturesVerified, true);
    assert.equal(row.roundTripBytes, row.wireBytes);
    assert.equal(row.wireBytes, row.messageBytes + row.signerSlots);
  }
  assert.ok(nonce!.messageBytes > recent!.messageBytes);
  assert.ok(separate!.signerSlots > nonce!.signerSlots);
});

test("the builder rejects malformed V2 lifetime buffers", () => {
  assert.throws(
    () =>
      buildV2Transaction({
        feePayer: new Uint8Array(32),
        lifetimeSpecifier: new Uint8Array(31),
        instructions: [],
      }),
    /32-byte/,
  );
});

test("synthetic nonce layout rejects a late instruction and read-only nonce", () => {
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
  const build = (
    instructions: Parameters<typeof buildV2Transaction>[0]["instructions"],
  ) =>
    buildV2Transaction({
      feePayer: payer.addressBytes,
      lifetimeSpecifier: SYNTHETIC_NONCE_INPUTS.durableNonce,
      instructions,
    }).message;
  assert.throws(
    () => assertSyntheticNonceLayout(build([transfer, advance(true)])),
    /first/,
  );
  assert.throws(
    () => assertSyntheticNonceLayout(build([advance(false), transfer])),
    /writable/,
  );
});
