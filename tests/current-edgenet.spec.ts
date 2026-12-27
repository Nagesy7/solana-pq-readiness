import { expect, test } from "@playwright/test";
import wires from "./fixtures/edgenet/wires.json";
import {
  serializeTypedSignature,
  deserializeTransactionV2,
} from "../lib/sdk/txv2";
import { encodeBase58 } from "../lib/sdk/pda";
import {
  checkCurrentEdgenet,
  CURRENT_BLOCKHASH,
  CURRENT_GENESIS,
  CURRENT_SLOT,
  RpcError,
  verifyCurrentWire,
  type Rpc,
} from "../scripts/current-edgenet";

const fixtures = Object.values(wires)
  .flatMap((base64) => {
    try {
      const tx = deserializeTransactionV2(Buffer.from(base64, "base64"));
      const displayed = encodeBase58(serializeTypedSignature(tx.signatures[0]));
      return [
        { base64, txid: verifyCurrentWire(base64, displayed).txid, displayed },
      ];
    } catch {
      return [];
    }
  })
  .slice(0, 3);

function replay(): Rpc {
  return async (method, params) => {
    if (method === "getGenesisHash") return CURRENT_GENESIS;
    if (method === "getSlot") return CURRENT_SLOT + 1;
    if (method === "getBlock") {
      const encoding = (params[1] as { encoding: string }).encoding;
      return {
        blockhash: CURRENT_BLOCKHASH,
        transactions: fixtures.map((fixture) => ({
          version: 2,
          meta: { err: null, fee: 5000 },
          transaction:
            encoding === "base64"
              ? [fixture.base64, "base64"]
              : { signatures: [fixture.displayed] },
        })),
      };
    }
    if (method === "getTransaction") {
      const key = params[0];
      const index = fixtures.findIndex((fixture) => fixture.txid === key);
      if (index >= 0)
        return {
          slot: CURRENT_SLOT,
          transactionIndex: index,
          version: 2,
          meta: { err: null, fee: 5000 },
          transaction: [fixtures[index].base64, "base64"],
        };
      if (fixtures.some((fixture) => fixture.displayed === key))
        throw new RpcError(-32602, "WrongSize");
    }
    throw new Error("unexpected RPC call");
  };
}

test("current Edgenet probe verifies all three records and lookup modes", async () => {
  const report = await checkCurrentEdgenet(replay());
  expect(report.transactions).toHaveLength(3);
  expect(report.displaySignatureLookup).toEqual({
    rejectedWrongSize: 3,
    accepted: 0,
    otherError: 0,
  });
});

test("current Edgenet probe stops on a changed genesis", async () => {
  await expect(
    checkCurrentEdgenet(async (method) =>
      method === "getGenesisHash" ? "different" : undefined,
    ),
  ).rejects.toThrow("genesis changed");
});

test("current Edgenet probe rejects a changed transaction index", async () => {
  await expect(
    checkCurrentEdgenet(async (method, params) => {
      const result = await replay()(method, params);
      if (method === "getTransaction" && typeof params[0] === "string")
        return { ...(result as Record<string, unknown>), transactionIndex: 9 };
      return result;
    }),
  ).rejects.toThrow("transaction index");
});

test("current Edgenet wire checks reject a changed display signature", () => {
  const base64 = fixtures[0].base64;
  const displayed = fixtures[0].displayed;
  expect(verifyCurrentWire(base64, displayed).wire.length).toBeGreaterThan(0);
  expect(() => verifyCurrentWire(base64, displayed + "x")).toThrow(
    "display signature matches wire",
  );
});

test("version comparison changes only the ceiling and stays opt-in", async () => {
  const lower: unknown[] = [];
  const original = replay();
  const read: Rpc = async (method, params) => {
    if (
      method === "getTransaction" &&
      (params[1] as { maxSupportedTransactionVersion: number })
        .maxSupportedTransactionVersion === 1
    ) {
      lower.push(params);
      if (lower.length === 1)
        throw new RpcError(-32015, "unsupported transaction version");
      if (lower.length === 2) return null;
    }
    return original(method, params);
  };
  const defaults = await checkCurrentEdgenet(read);
  expect(lower).toHaveLength(0);
  expect(defaults.transactions[0]).not.toHaveProperty("versionCeiling");
  const report = await checkCurrentEdgenet(read, { compareVersions: true });
  expect(lower).toEqual(
    fixtures.map((f) => [
      f.txid,
      {
        commitment: "finalized",
        encoding: "base64",
        maxSupportedTransactionVersion: 1,
      },
    ]),
  );
  expect(report.transactions.map((t) => t.versionCeiling)).toEqual(
    ["rejectedVersion", "missing", "returned"].map((max1) => ({
      max1,
      max2: "returned",
    })),
  );
});
test("an unrelated error or mismatched receipt cannot count as version rejection", async () => {
  for (const failure of ["rate limited", "transaction index"]) {
    await expect(
      checkCurrentEdgenet(
        async (method, params) => {
          if (
            method === "getTransaction" &&
            (params[1] as { maxSupportedTransactionVersion: number })
              .maxSupportedTransactionVersion === 1
          ) {
            if (failure === "rate limited") throw new RpcError(-32005, failure);
            return { slot: CURRENT_SLOT, transactionIndex: 99 };
          }
          return replay()(method, params);
        },
        { compareVersions: true },
      ),
    ).rejects.toThrow(failure);
  }
});

test("neither version ceiling can return another transaction's bytes", async () => {
  for (const ceiling of [1, 2]) {
    const read = replay();
    await expect(
      checkCurrentEdgenet(
        async (method, params) => {
          const result = await read(method, params);
          if (
            method === "getTransaction" &&
            params[0] === fixtures[0].txid &&
            (params[1] as { maxSupportedTransactionVersion: number })
              .maxSupportedTransactionVersion === ceiling
          )
            return {
              ...(result as object),
              transaction: [fixtures[1].base64, "base64"],
            };
          return result;
        },
        { compareVersions: true },
      ),
    ).rejects.toThrow("transaction wire matches block");
  }
});

test("status history compares the same verified IDs in two batches only on request", async () => {
  const lookups: unknown[][] = [];
  const read: Rpc = async (method, params) => {
    if (method !== "getSignatureStatuses") return replay()(method, params);
    lookups.push(params);
    return {
      context: { slot: CURRENT_SLOT + 10 },
      value: fixtures.map((_, i) =>
        params.length === 1
          ? null
          : {
              slot: CURRENT_SLOT,
              confirmationStatus: ["processed", "confirmed", "finalized"][i],
              err: null,
            },
      ),
    };
  };
  expect(await checkCurrentEdgenet(read)).not.toHaveProperty("statusHistory");
  expect(lookups).toHaveLength(0);
  const report = await checkCurrentEdgenet(read, {
    compareStatusHistory: true,
    compareVersions: true,
  });
  const ids = fixtures.map((f) => f.txid);
  expect(lookups).toEqual([[ids], [ids, { searchTransactionHistory: true }]]);
  expect(report.statusHistory?.default.map((r) => r.status)).toEqual([
    "missing",
    "missing",
    "missing",
  ]);
  expect(report.statusHistory?.historical).toEqual(
    ["processed", "confirmed", "finalized"].map((status, index) => ({
      index,
      status,
    })),
  );
  expect(JSON.stringify(report)).not.toContain(ids[0]);
});

test("inconsistent status replies are never recorded as missing", async () => {
  const valid = {
    slot: CURRENT_SLOT,
    confirmationStatus: "finalized",
    err: null,
  };
  for (const value of [
    [],
    [null, null],
    ...[
      { ...valid, slot: CURRENT_SLOT - 1 },
      { ...valid, confirmationStatus: "unknown" },
      { ...valid, err: { failed: true } },
    ].map((row) => [null, row, null]),
  ]) {
    await expect(
      checkCurrentEdgenet(
        async (method, params) =>
          method === "getSignatureStatuses"
            ? { context: { slot: CURRENT_SLOT }, value }
            : replay()(method, params),
        { compareStatusHistory: true },
      ),
    ).rejects.toThrow(/status/);
  }
});

test("individual Kit lookups preserve separate evidence and verify IDs before polling", async () => {
  const calls: [string, boolean][] = [];
  const batch: Rpc = async (method, params) =>
    method === "getSignatureStatuses"
      ? { context: { slot: CURRENT_SLOT }, value: [null, null, null] }
      : replay()(method, params);
  const kit = {
    version: "fixture",
    decodeId: (wire: Uint8Array) =>
      fixtures.find((f) => f.base64 === Buffer.from(wire).toString("base64"))!
        .txid,
    read: async (id: string, history: boolean) => {
      calls.push([id, history]);
      return {
        context: { slot: BigInt(CURRENT_SLOT + 1) },
        value: [
          history
            ? {
                slot: BigInt(CURRENT_SLOT),
                err: null,
                confirmationStatus: "finalized",
              }
            : null,
        ],
      };
    },
  };
  await expect(
    checkCurrentEdgenet(batch, { kit: { ...kit, decodeId: () => "wrong" } }),
  ).rejects.toThrow("Kit lookup ID mismatch");
  expect(calls).toHaveLength(0);
  const report = await checkCurrentEdgenet(batch, { kit });
  expect(calls).toEqual(
    fixtures.flatMap((f) => [
      [f.txid, false],
      [f.txid, true],
    ]),
  );
  expect(report.statusHistory?.historical.map((r) => r.status)).toEqual([
    "missing",
    "missing",
    "missing",
  ]);
  expect(report.kitIndividual?.results).toEqual(
    fixtures.map((_, index) => ({
      index,
      default: { contextSlot: CURRENT_SLOT + 1, status: "missing" },
      historical: { contextSlot: CURRENT_SLOT + 1, status: "finalized" },
    })),
  );
  expect(JSON.stringify(report)).not.toContain(fixtures[0].txid);
  await expect(
    checkCurrentEdgenet(batch, {
      kit: {
        ...kit,
        read: async () => ({
          context: { slot: BigInt(CURRENT_SLOT) },
          value: [],
        }),
      },
    }),
  ).rejects.toThrow("status count");
});
