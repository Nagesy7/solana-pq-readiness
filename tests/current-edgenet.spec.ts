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
