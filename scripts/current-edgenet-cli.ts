import { parseArgs } from "node:util";
import { strict as assert } from "node:assert";
import { checkCurrentEdgenet, RpcError, type Rpc } from "./current-edgenet";

const endpoint = "https://edgenet.solana.com";
const methods = new Set([
  "getGenesisHash",
  "getSlot",
  "getBlock",
  "getTransaction",
  "getSignatureStatuses",
]);
let requestId = 0;

const read: Rpc = async (method, params) => {
  assert(methods.has(method), "unexpected Edgenet method");
  const id = ++requestId;
  const response = await fetch(endpoint, {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(15000),
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id, method, params }),
  });
  assert(response.ok, method + " HTTP " + response.status);
  const body: unknown = await response.json();
  assert(
    body && typeof body === "object" && !Array.isArray(body),
    "invalid RPC envelope",
  );
  const value = body as {
    id?: unknown;
    error?: { code?: unknown; message?: unknown };
    result?: unknown;
  };
  assert.equal(value.id, id, "RPC response ID");
  if (value.error) {
    assert(typeof value.error.code === "number", "invalid RPC error code");
    assert(
      typeof value.error.message === "string",
      "invalid RPC error message",
    );
    throw new RpcError(value.error.code, value.error.message);
  }
  assert("result" in value, method + " missing result");
  return value.result;
};

const { values } = parseArgs({
  options: {
    "compare-versions": { type: "boolean" },
    "compare-status-history": { type: "boolean" },
  },
});
checkCurrentEdgenet(read, {
  compareVersions: values["compare-versions"],
  compareStatusHistory: values["compare-status-history"],
})
  .then((report) =>
    console.log(JSON.stringify({ endpoint, ...report }, null, 2)),
  )
  .catch((error) => {
    console.error(
      error instanceof Error ? error.message : "current Edgenet probe failed",
    );
    process.exitCode = 1;
  });
