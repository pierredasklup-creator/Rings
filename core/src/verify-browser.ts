import { Verifier } from "bip322-js";
export function verify(address: string, message: string, sig: string): boolean {
  try { return Verifier.verifySignature(address, message, sig); } catch { return false; }
}
