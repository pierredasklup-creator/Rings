import { describe, it, expect } from "vitest";
import { ed25519 } from "@noble/curves/ed25519";
import { Signer } from "bip322-js";
import * as bitcoin from "bitcoinjs-lib";
import * as ecc from "tiny-secp256k1";
import { ECPairFactory } from "ecpair";
import { writeFileSync, mkdirSync } from "node:fs";
import { bytesToHex } from "@noble/hashes/utils";
import { encodeAttestation, decodeAttestation, commitment, ed25519InstructionData, signAttestation, ATTESTATION_LEN } from "../src/attest";
import { attest, AddressRegistry } from "../src/verifier";
import { buildMessage } from "../src/message";
import { Utxo } from "../src/calc";

bitcoin.initEccLib(ecc);
const ECPair = ECPairFactory(ecc);
const SOL = "9xQeWvG816bUx9EPjHmaT23yvVM2ZWbrrpZb9PusVFin";
const ATTESTER = new Uint8Array(32).fill(7); // test-only secret key

describe("attestation encoding", () => {
  const att = { wallet: SOL, tier: 2, rings: 11, halvings: 3, addressCount: 2, commitment: new Uint8Array(32).fill(9), issuedAt: 1_766_000_000, expiresAt: 1_773_776_000 };
  it("is 90 bytes and round-trips", () => {
    const b = encodeAttestation(att);
    expect(b.length).toBe(ATTESTATION_LEN);
    expect(decodeAttestation(b)).toEqual(att);
  });
  it("rejects out-of-range fields", () => {
    expect(() => encodeAttestation({ ...att, tier: 5 })).toThrow();
    expect(() => encodeAttestation({ ...att, rings: 256 })).toThrow();
  });
  it("commitment hides addresses and is order-independent", () => {
    const salt = new Uint8Array(32).fill(1);
    expect(bytesToHex(commitment(["b", "a"], salt))).toBe(bytesToHex(commitment(["a", "b"], salt)));
    expect(bytesToHex(commitment(["a"], salt))).not.toBe(bytesToHex(commitment(["a"], new Uint8Array(32).fill(2))));
  });
  it("builds Ed25519SigVerify data the Solana runtime accepts (layout) and writes a fixture for the Rust tests", () => {
    const msg = encodeAttestation(att);
    const { signature, publicKey } = signAttestation(msg, ATTESTER);
    expect(ed25519.verify(signature, msg, publicKey)).toBe(true);
    const ix = ed25519InstructionData(publicKey, signature, msg);
    expect(ix[0]).toBe(1);
    expect(ix.length).toBe(16 + 32 + 64 + 90);
    expect(Buffer.from(ix.subarray(16, 48))).toEqual(Buffer.from(publicKey));
    mkdirSync("../programs/rings/tests/fixtures", { recursive: true });
    writeFileSync(
      "../programs/rings/tests/fixtures/attestation.json",
      JSON.stringify({ attester: bytesToHex(publicKey), message: bytesToHex(msg), signature: bytesToHex(signature), ed25519_ix: bytesToHex(ix), wallet: SOL }, null, 2),
    );
  });
});

describe("verifier end to end", () => {
  const key = ECPair.makeRandom();
  const wif = key.toWIF();
  const addr = bitcoin.payments.p2wpkh({ pubkey: Buffer.from(key.publicKey) }).address!;
  const addr2 = bitcoin.payments.p2tr({ internalPubkey: Buffer.from(key.publicKey).subarray(1, 33) }).address!;
  const now = Date.parse("2026-12-18T16:05:00Z");
  const coins: Record<string, Utxo[]> = {
    [addr]: [{ txid: "aa", vout: 0, value: 40_000_000, blockTime: Date.UTC(2015, 5, 1) / 1000 }],
    [addr2]: [{ txid: "bb", vout: 1, value: 80_000_000, blockTime: Date.UTC(2021, 1, 1) / 1000 }],
  };
  const proof = (a: string, nonce: string, wallet = SOL) => {
    const message = buildMessage({ btcAddress: a, solanaWallet: wallet, nonce, issuedAt: "2026-12-18T16:00:00.000Z" });
    return { address: a, message, signature: Signer.sign(wif, a, message) as string };
  };

  it("merges two addresses into one tree and signs a valid attestation", async () => {
    const r = await attest({ solanaWallet: SOL, proofs: [proof(addr, "0000000000000001"), proof(addr2, "0000000000000002")], fetchUtxos: async (a) => coins[a], attesterSecret: ATTESTER, registry: new AddressRegistry(), usedNonces: new Set(), now });
    expect(r.analysis.btc).toBeCloseTo(1.2);
    expect(r.analysis.tier).toBe(3);
    expect(r.analysis.rings).toBe(11);
    const d = decodeAttestation(r.attestation);
    expect(d).toMatchObject({ wallet: SOL, tier: 3, rings: 11, halvings: 3, addressCount: 2 });
    expect(ed25519.verify(r.signature, r.attestation, r.attesterPublicKey)).toBe(true);
    expect(r.svg).not.toContain(addr);
  });

  it("refuses to let one address grow two wallets' trees, and refuses nonce replay", async () => {
    const registry = new AddressRegistry();
    const used = new Set<string>();
    const base = { fetchUtxos: async (a: string) => coins[a], attesterSecret: ATTESTER, registry, usedNonces: used, now };
    await attest({ ...base, solanaWallet: SOL, proofs: [proof(addr, "00000000000000aa")] });
    const other = "7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU";
    await expect(attest({ ...base, solanaWallet: other, proofs: [proof(addr, "00000000000000bb", other)] })).rejects.toThrow(/another wallet/);
    await expect(attest({ ...base, solanaWallet: SOL, proofs: [proof(addr, "00000000000000aa")] })).rejects.toThrow(/nonce/);
  });

  it("rejects a forged signature", async () => {
    const p = proof(addr, "0000000000000003");
    p.signature = proof(addr2, "0000000000000003").signature;
    await expect(attest({ solanaWallet: SOL, proofs: [p], fetchUtxos: async (a) => coins[a], attesterSecret: ATTESTER, registry: new AddressRegistry(), usedNonces: new Set(), now })).rejects.toThrow(/bad signature/);
  });
});
