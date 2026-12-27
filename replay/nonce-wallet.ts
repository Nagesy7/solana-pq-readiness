/**
 * One deterministic Wallet Standard signing path for a durable-nonce TxV2
 * message. This stays offline so it can only establish adapter behavior.
 */
import { deepStrictEqual, strict as assert } from "node:assert";
import {
  ReferencePqWallet,
  SolanaSignTypedTransaction,
  StandardConnect,
  SYSTEM_PROGRAM_ID_BYTES,
} from "../lib/sdk/wallet";
import {
  bytesToHex,
  deserializeTransactionV2,
  serializeMessageV2,
  serializeTransactionV2,
  verifyTransactionV2Signatures,
} from "../lib/sdk/txv2";
import { buildV2Transaction } from "../lib/sdk/v2";
import {
  assertSyntheticNonceLayout,
  SYNTHETIC_NONCE_INPUTS,
} from "./nonce-buffer";

export type WalletNonceFixture = {
  readonly transaction: "wallet durable nonce / fee payer authority";
  readonly wire: Uint8Array;
  readonly bytes: number;
  readonly walletTxidHex: string;
  readonly signaturesVerified: true;
};

/**
 * Signs exactly one synthetic durable-nonce message using an in-memory,
 * deterministic ReferencePqWallet account. No account, RPC, or validator is
 * contacted, and callers should not persist the returned wire.
 */
export async function walletNonceFixture(): Promise<WalletNonceFixture> {
  const wallet = ReferencePqWallet.create({
    includeEd25519: false,
    mlDsa44Seed: new Uint8Array(32).fill(11),
  });
  const { accounts } = await wallet.features[StandardConnect].connect();
  assert.equal(accounts.length, 1, "wallet account count");
  const account = accounts[0]!;
  const built = buildV2Transaction({
    feePayer: account.address,
    lifetimeSpecifier: SYNTHETIC_NONCE_INPUTS.durableNonce,
    instructions: [
      {
        programId: SYSTEM_PROGRAM_ID_BYTES,
        keys: [
          {
            pubkey: SYNTHETIC_NONCE_INPUTS.nonceAccount,
            isSigner: false,
            isWritable: true,
          },
          {
            pubkey: SYNTHETIC_NONCE_INPUTS.recentBlockhashesSysvar,
            isSigner: false,
            isWritable: false,
          },
          { pubkey: account.address, isSigner: true, isWritable: false },
        ],
        data: SYNTHETIC_NONCE_INPUTS.advanceNonceData,
      },
      {
        programId: SYSTEM_PROGRAM_ID_BYTES,
        keys: [
          { pubkey: account.address, isSigner: true, isWritable: true },
          {
            pubkey: SYNTHETIC_NONCE_INPUTS.recipient,
            isSigner: false,
            isWritable: true,
          },
        ],
        data: SYNTHETIC_NONCE_INPUTS.transferData,
      },
    ],
  });
  assertSyntheticNonceLayout(built.message);
  const [signed] = await wallet.features[
    SolanaSignTypedTransaction
  ].signTypedTransaction({
    transaction: built.serializedMessage,
    account,
    chain: "solana:edgenet",
  });
  assert(signed, "wallet signed transaction");
  assert.equal(bytesToHex(signed.txid), built.txidHex, "wallet transaction ID");
  const decoded = deserializeTransactionV2(signed.signedTransaction);
  deepStrictEqual(serializeMessageV2(decoded.message), built.serializedMessage);
  deepStrictEqual(serializeTransactionV2(decoded), signed.signedTransaction);
  assert(
    verifyTransactionV2Signatures(decoded).valid,
    "wallet typed signature",
  );
  return {
    transaction: "wallet durable nonce / fee payer authority",
    wire: signed.signedTransaction,
    bytes: signed.signedTransaction.length,
    walletTxidHex: built.txidHex,
    signaturesVerified: true,
  };
}
