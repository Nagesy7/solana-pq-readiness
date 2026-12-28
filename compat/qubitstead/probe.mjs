// Calls decodeSolanaTransaction from the pinned QubitStead Policy-Vault source.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { check, checkSizes } from "../read.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const repo = "Nagesy7/qubitstead-policy-vault";
const projects = JSON.parse(readFileSync(join(here, "../projects.json")));
const project = projects[repo];
const source = join(here, ".src", "qubitstead-policy-vault");

function git(...args) {
  return execFileSync("git", ["-C", source, ...args], { encoding: "utf8" }).trim();
}

function checkoutPinnedSdk() {
  if (!existsSync(join(source, ".git"))) {
    mkdirSync(source, { recursive: true });
    git("init", "-q");
    git("remote", "add", "origin", `https://github.com/${repo}`);
  }
  try {
    git("cat-file", "-e", project.commit);
  } catch {
    git("fetch", "-q", "--depth", "1", "origin", project.commit);
  }
  git("checkout", "-q", project.commit, "--", "sdk");
  for (const [path, expected] of Object.entries(project.objects)) {
    const actual = git("rev-parse", `${project.commit}:${path}`);
    if (actual !== expected) {
      throw new Error(`${path} differs from projects.json (${actual})`);
    }
  }
}

function encodeShortVec(value) {
  const out = [];
  let n = value;
  while (true) {
    let byte = n & 0x7f;
    n >>= 7;
    if (n === 0) {
      out.push(byte);
      break;
    }
    out.push(byte | 0x80);
  }
  return Uint8Array.from(out);
}

function concat(parts) {
  let total = 0;
  for (const part of parts) total += part.length;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

/** Rebuild the wire from the decoded message and signature section. */
export function writeDecoded(decoded) {
  if (!decoded || !Array.isArray(decoded.signatures) || !(decoded.signedBytes instanceof Uint8Array)) {
    throw new Error("Decoded transaction is missing signed bytes");
  }
  if (decoded.version === 2 || decoded.format === "v2") {
    const parts = [decoded.signedBytes];
    for (const slot of decoded.signatures) {
      if (slot.scheme === "ed25519") {
        parts.push(Uint8Array.of(0x00), slot.signature);
      } else if (slot.scheme === "ml-dsa-44") {
        parts.push(Uint8Array.of(0x01, slot.bump), slot.publicKey, slot.signature);
      } else {
        throw new Error(`Unsupported signature scheme: ${slot.scheme}`);
      }
    }
    return concat(parts);
  }
  if (decoded.version === 1 || decoded.format === "v1") {
    return concat([decoded.signedBytes, ...decoded.signatures.map((slot) => slot.signature)]);
  }
  return concat([
    encodeShortVec(decoded.signatures.length),
    ...decoded.signatures.map((slot) => slot.signature),
    decoded.signedBytes,
  ]);
}

checkoutPinnedSdk();
const { decodeSolanaTransaction } = await import(
  pathToFileURL(join(source, "sdk", "solana-v2-decoder.mjs")).href
);

const reader = {
  read: (bytes) => decodeSolanaTransaction(new Uint8Array(bytes)),
  write: (decoded) => writeDecoded(decoded),
  isV2: (decoded) => decoded.version === 2 || decoded.format === "v2",
};

await check(repo, project.package, project.version, reader);
await checkSizes(repo, reader);
