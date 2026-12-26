import {
  parseTransactionLookup,
  transactionIdFromIndexKey,
  transactionIndexKey,
} from "./sdk/txid";
import { decodeBase58, encodeBase58 } from "./sdk/base58";

const v2Id = "99ab23ba80879ff36abefed53c93df5c35a02a0e2c47dcc29af8e42e5f4ab5ff";
const legacySignature =
  "2XFZvTPjyosqjSgRVYUkTzMCKdjTY67vj54Psf9LWubPY738dA6uNmwN4uAXKC5d4ZcqZqXLtWAP7BtiZAHdiwLx";
const leadingZeroId =
  "00" +
  Array.from({ length: 31 }, (_, i) =>
    (i + 1).toString(16).padStart(2, "0"),
  ).join("");

function hex(bytes: Uint8Array) {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join(
    "",
  );
}

function v2Case(name: string, id: string) {
  const parsed = parseTransactionLookup(id);
  const key = transactionIndexKey(decodeHex(id));
  const base58 = encodeBase58(key);
  if (
    parsed.kind !== "transactionId" ||
    parsed.display !== id ||
    transactionIdFromIndexKey(key) !== id
  )
    throw Error("TxV2 ID fixture did not round-trip");
  return {
    name,
    kind: "v2MessageHash",
    transactionId: id,
    transactionIdCharacters: id.length,
    indexKeyBase58: base58,
    indexKeyBase58Characters: base58.length,
    indexKeyBytes: key.length,
    hexInputEncoding: parsed.inputEncoding,
    hexDecodedKind: parsed.kind,
    base58InputEncoding: parseTransactionLookup(base58).inputEncoding,
    base58DecodedKind: parseTransactionLookup(base58).kind,
    lookupDisplay: parsed.display,
  };
}

function decodeHex(value: string) {
  const parsed = parseTransactionLookup(value);
  if (parsed.kind !== "transactionId") throw Error("Expected a transaction ID");
  return parsed.key.subarray(0, 32);
}

function legacyCase() {
  const key = decodeBase58(legacySignature);
  const parsed = parseTransactionLookup(legacySignature);
  if (key.length !== 64 || parsed.kind !== "signature")
    throw Error("Legacy signature fixture did not parse");
  return {
    name: "edgenet-legacy-ed25519-signature",
    kind: "legacySignature",
    signatureBase58: legacySignature,
    signatureBase58Characters: legacySignature.length,
    signatureBytes: key.length,
    base58InputEncoding: parsed.inputEncoding,
    base58DecodedKind: parsed.kind,
    transactionIdHex: hex(key),
    transactionIdHexCharacters: hex(key).length,
    lookupDisplay: parsed.display,
  };
}

export function txidInteropDataset() {
  const v2 = [
    v2Case("edgenet-v2-message-hash", v2Id),
    v2Case("leading-zero-v2-message-hash", leadingZeroId),
  ];
  const legacy = legacyCase();
  return {
    schemaVersion: 1,
    title: "TxV2 RPC and indexer format matrix",
    scope:
      "Offline parser and storage compatibility against a pinned TxV2 prototype. This is not a deployed RPC contract or validator result.",
    source: {
      agaveCommit: "6f54b247b0a5ebcf26bf4ed6cc4bca1f69ffb5d7",
      agavePath: "transaction-status-client-types/src/lib.rs",
      agaveUrl:
        "https://github.com/apfitzge/agave/blob/6f54b247b0a5ebcf26bf4ed6cc4bca1f69ffb5d7/transaction-status-client-types/src/lib.rs",
      sdkCommit: "68650ae75301f169e060698457594c9339b1bb4f",
      sdkPath: "transaction/src/txid.rs",
      sdkUrl:
        "https://github.com/blueshift-gg/solana-sdk/blob/68650ae75301f169e060698457594c9339b1bb4f/transaction/src/txid.rs",
      pinnedAt: "2026-12-26",
    },
    parser: {
      v2TransactionId:
        "64 hexadecimal characters, accepted case-insensitively and displayed lowercase",
      lookupKey:
        "64 decoded bytes. A trailing 32-byte 0xff suffix identifies a V2 message hash.",
      base58:
        "An encoded 64-byte lookup key has variable character width. Do not require exactly 88 characters. Its decoded padding, not the input encoding, distinguishes a V2 transaction ID from a legacy signature.",
      legacyTransactionId:
        "The pinned encoder displays pre-V2 IDs as 128 lowercase hexadecimal characters. Its lookup parser accepts only 64-character V2 hex or Base58 signature input, so it rejects the 128-character display form.",
    },
    storage: [
      {
        representation: "V2 message hash",
        logicalBytes: 32,
        canonicalText: "64 lowercase hexadecimal characters",
        binaryColumnBytes: 32,
        textColumnCharacters: 64,
      },
      {
        representation: "Signature-shaped lookup key",
        logicalBytes: 64,
        canonicalText: "Base58 parser input or 64-byte binary key",
        binaryColumnBytes: 64,
        observedBase58Characters: [
          ...new Set(v2.map((row) => row.indexKeyBase58Characters)),
        ].sort((a, b) => a - b),
        maximumBase58CharactersFor64Bytes: 88,
      },
      {
        representation: "Pre-V2 signature-derived transaction ID",
        logicalBytes: 64,
        canonicalText:
          "128 lowercase hexadecimal characters in the pinned RPC prototype",
        binaryColumnBytes: 64,
        textColumnCharacters: 128,
      },
    ],
    cases: [...v2, legacy],
    rejected: [
      {
        input: "0".repeat(63),
        reason: "not a 64-character hexadecimal ID or a 64-byte Base58 key",
      },
      { input: "g".repeat(64), reason: "not hexadecimal and not valid Base58" },
      { input: "1".repeat(63), reason: "Base58 decodes to 63 bytes" },
      {
        input: legacy.transactionIdHex,
        reason:
          "128-character legacy display ID is not a supported lookup input in the pinned parser",
      },
    ],
  };
}
