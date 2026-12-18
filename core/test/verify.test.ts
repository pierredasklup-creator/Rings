import { describe, it, expect } from "vitest";
import * as bitcoin from "bitcoinjs-lib";
import * as ecc from "tiny-secp256k1";
import { ECPairFactory } from "ecpair";
import bitcoinMessage from "bitcoinjs-message";
import { Signer } from "bip322-js";
import { verifyBitcoinSignature, detectFormat, checkProof, addressType } from "../src/verify";
import { buildMessage, parseMessage } from "../src/message";

bitcoin.initEccLib(ecc);
const ECPair = ECPairFactory(ecc);

// Official BIP-322 test vectors (https://github.com/bitcoin/bips/blob/master/bip-0322.mediawiki#test-vectors)
const BIP322_ADDR = "bc1q9vza2e8x573nczrlzms0wvx3gsqjx7vavgkx0l";
const BIP322_WIF = "L3VFeEujGtevx9w18HD1fhRbCH67Az2dpCymeRE1SoPK6XQtaN2k";
const V_EMPTY = "AkcwRAIgM2gBAQqvZX15ZiysmKmQpDrG83avLIT492QBzLnQIxYCIBaTpOaD20qRlEylyxFSeEA2ba9YOixpX8z46TSDtS40ASECx/EgAxlkQpQ9hYjgGu6EBCPMVPwVIVJqO4XCsMvViHI=";
const V_HELLO = "AkcwRAIgZRfIY3p7/DoVTty6YZbWS71bc5Vct9p9Fia83eRmw2QCICK/ENGfwLtptFluMGs2KsqoNSk89pO7F29zJLUx9a/sASECx/EgAxlkQpQ9hYjgGu6EBCPMVPwVIVJqO4XCsMvViHI=";

const key = ECPair.fromWIF(BIP322_WIF);
const pub = Buffer.from(key.publicKey);
const ADDR = {
  p2pkh: bitcoin.payments.p2pkh({ pubkey: pub }).address!,
  p2shp2wpkh: bitcoin.payments.p2sh({ redeem: bitcoin.payments.p2wpkh({ pubkey: pub }) }).address!,
  p2wpkh: bitcoin.payments.p2wpkh({ pubkey: pub }).address!,
  p2tr: bitcoin.payments.p2tr({ internalPubkey: pub.subarray(1, 33) }).address!,
};
const SOL = "9xQeWvG816bUx9EPjHmaT23yvVM2ZWbrrpZb9PusVFin";

describe("BIP-322 official vectors", () => {
  it("derives the vector address", () => expect(ADDR.p2wpkh).toBe(BIP322_ADDR));
  it("verifies empty message", () => expect(verifyBitcoinSignature(BIP322_ADDR, "", V_EMPTY)).toBe(true));
  it("verifies 'Hello World'", () => expect(verifyBitcoinSignature(BIP322_ADDR, "Hello World", V_HELLO)).toBe(true));
  it("rejects swapped messages", () => {
    expect(verifyBitcoinSignature(BIP322_ADDR, "Hello World", V_EMPTY)).toBe(false);
    expect(verifyBitcoinSignature(BIP322_ADDR, "", V_HELLO)).toBe(false);
  });
  it("rejects the right signature for a different address", () =>
    expect(verifyBitcoinSignature("bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq", "Hello World", V_HELLO)).toBe(false));
  it("never throws on garbage", () => expect(verifyBitcoinSignature(BIP322_ADDR, "x", "not-base64!!")).toBe(false));
});

describe("BIP-322 signatures for every single-key address type", () => {
  const msg = buildMessage({ btcAddress: "x", solanaWallet: SOL, nonce: "0123456789abcdef", issuedAt: "2026-12-18T16:00:00.000Z" });
  for (const [kind, addr] of Object.entries(ADDR)) {
    it(`${kind} signs and verifies`, () => {
      const sig = Signer.sign(BIP322_WIF, addr, msg) as string;
      expect(verifyBitcoinSignature(addr, msg, sig)).toBe(true);
      expect(verifyBitcoinSignature(addr, msg + " ", sig)).toBe(false);
    });
  }
});

describe("BIP-137 (legacy) signatures from bitcoinjs-message", () => {
  const msg = "RINGS legacy wallet test";
  const priv = Buffer.from(key.privateKey!);
  it("P2PKH", () => {
    const sig = bitcoinMessage.sign(msg, priv, true).toString("base64");
    expect(detectFormat(sig)).toBe("bip137");
    expect(verifyBitcoinSignature(ADDR.p2pkh, msg, sig)).toBe(true);
    expect(verifyBitcoinSignature(ADDR.p2pkh, msg + "!", sig)).toBe(false);
  });
  it("P2SH-P2WPKH (segwit header)", () => {
    const sig = bitcoinMessage.sign(msg, priv, true, { segwitType: "p2sh(p2wpkh)" }).toString("base64");
    expect(verifyBitcoinSignature(ADDR.p2shp2wpkh, msg, sig)).toBe(true);
  });
  it("P2WPKH (segwit header)", () => {
    const sig = bitcoinMessage.sign(msg, priv, true, { segwitType: "p2wpkh" }).toString("base64");
    expect(verifyBitcoinSignature(ADDR.p2wpkh, msg, sig)).toBe(true);
  });
  it("a key that is not the address's key fails", () => {
    const other = ECPair.makeRandom();
    const sig = bitcoinMessage.sign(msg, Buffer.from(other.privateKey!), true).toString("base64");
    expect(verifyBitcoinSignature(ADDR.p2pkh, msg, sig)).toBe(false);
  });
});

describe("RINGS binding message", () => {
  const now = Date.parse("2026-12-18T16:05:00Z");
  const mk = (addr: string, wallet = SOL, issuedAt = "2026-12-18T16:00:00.000Z") =>
    buildMessage({ btcAddress: addr, solanaWallet: wallet, nonce: "a1b2c3d4e5f60718", issuedAt });

  it("round-trips", () => {
    const m = mk(ADDR.p2tr);
    expect(parseMessage(m)?.btcAddress).toBe(ADDR.p2tr);
  });
  it("accepts a valid taproot proof", () => {
    const m = mk(ADDR.p2tr);
    const r = checkProof({ address: ADDR.p2tr, message: m, signature: Signer.sign(BIP322_WIF, ADDR.p2tr, m) as string }, { solanaWallet: SOL, now });
    expect(r).toMatchObject({ ok: true, format: "bip322" });
  });
  it("accepts a legacy BIP-137 proof", () => {
    const m = mk(ADDR.p2pkh);
    const sig = bitcoinMessage.sign(m, Buffer.from(key.privateKey!), true).toString("base64");
    expect(checkProof({ address: ADDR.p2pkh, message: m, signature: sig }, { solanaWallet: SOL, now })).toMatchObject({ ok: true, format: "bip137" });
  });
  it("rejects a proof bound to another Solana wallet", () => {
    const m = mk(ADDR.p2wpkh, "7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU");
    const r = checkProof({ address: ADDR.p2wpkh, message: m, signature: Signer.sign(BIP322_WIF, ADDR.p2wpkh, m) as string }, { solanaWallet: SOL, now });
    expect(r.reason).toMatch(/different Solana wallet/);
  });
  it("rejects stale messages", () => {
    const m = mk(ADDR.p2wpkh, SOL, "2026-12-18T15:00:00.000Z");
    const r = checkProof({ address: ADDR.p2wpkh, message: m, signature: Signer.sign(BIP322_WIF, ADDR.p2wpkh, m) as string }, { solanaWallet: SOL, now });
    expect(r.reason).toBe("message expired");
  });
  it("rejects a message naming a different address", () => {
    const m = mk(ADDR.p2tr);
    const r = checkProof({ address: ADDR.p2wpkh, message: m, signature: Signer.sign(BIP322_WIF, ADDR.p2wpkh, m) as string }, { solanaWallet: SOL, now });
    expect(r.reason).toMatch(/different Bitcoin address/);
  });
  it("classifies address types", () => {
    expect(addressType(ADDR.p2pkh)).toBe("p2pkh");
    expect(addressType(ADDR.p2shp2wpkh)).toBe("p2sh");
    expect(addressType(ADDR.p2wpkh)).toBe("p2wpkh");
    expect(addressType(ADDR.p2tr)).toBe("p2tr");
  });
});
