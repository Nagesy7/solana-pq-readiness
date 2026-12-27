/**
 * Deterministic Wallet Standard signing paths for a durable-nonce TxV2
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
  type TypedSignatureEntry,
  verifyTransactionV2Signatures,
} from "../lib/sdk/txv2";
import {
  ML_DSA_44_SIGNATURE_BYTES,
  SIGNATURE_SCHEME_ML_DSA_44,
} from "../lib/sdk/constants";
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

export type WalletNonceCoSigningFixture = {
  readonly transaction: "wallet durable nonce / two ML-DSA-44 cosigners";
  readonly wire: Uint8Array;
  readonly bytes: number;
  readonly walletTxidHex: string;
  readonly signaturesVerified: true;
  readonly firstSignaturePreserved: true;
};

function nonceTransfer(payer: string, authority: string) {
  return buildV2Transaction({
    feePayer: payer,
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
          { pubkey: authority, isSigner: true, isWritable: false },
        ],
        data: SYNTHETIC_NONCE_INPUTS.advanceNonceData,
      },
      {
        programId: SYSTEM_PROGRAM_ID_BYTES,
        keys: [
          { pubkey: payer, isSigner: true, isWritable: true },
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
}

function placeholder(account: {
  readonly bump: number;
  readonly publicKey: Uint8Array;
}): TypedSignatureEntry {
  return {
    scheme: SIGNATURE_SCHEME_ML_DSA_44,
    bump: account.bump,
    publicKey: new Uint8Array(account.publicKey),
    signature: new Uint8Array(ML_DSA_44_SIGNATURE_BYTES),
  };
}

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
  const built = nonceTransfer(account.address, account.address);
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

/**
 * Uses two deterministic in-memory Wallet Standard accounts to fill a partial
 * durable-nonce TxV2 wire in sequence. It never contacts an RPC or validator.
 */
export async function walletNonceCoSigningFixture(): Promise<WalletNonceCoSigningFixture> {
  const payerWallet = ReferencePqWallet.create({
    includeEd25519: false,
    mlDsa44Seed: new Uint8Array(32).fill(12),
  });
  const authorityWallet = ReferencePqWallet.create({
    includeEd25519: false,
    mlDsa44Seed: new Uint8Array(32).fill(13),
  });
  const [{ accounts: payerAccounts }, { accounts: authorityAccounts }] =
    await Promise.all([
      payerWallet.features[StandardConnect].connect(),
      authorityWallet.features[StandardConnect].connect(),
    ]);
  const payer = payerAccounts[0]!;
  const authority = authorityAccounts[0]!;
  assert.equal(payerAccounts.length, 1, "payer account count");
  assert.equal(authorityAccounts.length, 1, "authority account count");

  const built = nonceTransfer(payer.address, authority.address);
  assertSyntheticNonceLayout(built.message);
  assert.equal(built.message.header.numRequiredSignatures, 2, "cosigner count");
  const partial = serializeTransactionV2({
    message: built.message,
    signatures: [placeholder(payer), placeholder(authority)],
  });
  const [payerSigned] = await payerWallet.features[
    SolanaSignTypedTransaction
  ].signTypedTransaction({
    transaction: partial,
    account: payer,
    chain: "solana:edgenet",
  });
  assert(payerSigned, "payer signed transaction");
  const afterPayer = deserializeTransactionV2(payerSigned.signedTransaction);
  const partialCheck = verifyTransactionV2Signatures(afterPayer);
  deepStrictEqual(
    partialCheck.results.map((r) => r.valid),
    [true, false],
  );
  assert.equal(
    partialCheck.valid,
    false,
    "placeholder must not verify before cosigning",
  );
  deepStrictEqual(
    serializeMessageV2(afterPayer.message),
    built.serializedMessage,
  );
  assert.equal(bytesToHex(payerSigned.txid), built.txidHex);
  deepStrictEqual(afterPayer.signatures[1], placeholder(authority));
  const firstSignature = new Uint8Array(afterPayer.signatures[0]!.signature);
  const [complete] = await authorityWallet.features[
    SolanaSignTypedTransaction
  ].signTypedTransaction({
    transaction: payerSigned.signedTransaction,
    account: authority,
    chain: "solana:edgenet",
  });
  assert(complete, "authority signed transaction");
  assert.equal(
    bytesToHex(complete.txid),
    built.txidHex,
    "cosigned transaction ID",
  );
  const decoded = deserializeTransactionV2(complete.signedTransaction);
  deepStrictEqual(serializeMessageV2(decoded.message), built.serializedMessage);
  deepStrictEqual(decoded.signatures[0]!.signature, firstSignature);
  deepStrictEqual(serializeTransactionV2(decoded), complete.signedTransaction);
  assert(
    verifyTransactionV2Signatures(decoded).valid,
    "cosigned typed signatures",
  );
  return {
    transaction: "wallet durable nonce / two ML-DSA-44 cosigners",
    wire: complete.signedTransaction,
    bytes: complete.signedTransaction.length,
    walletTxidHex: built.txidHex,
    signaturesVerified: true,
    firstSignaturePreserved: true,
  };
}
