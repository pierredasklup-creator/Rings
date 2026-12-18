/** Read a Bitcoin address's unspent outputs from a public Esplora indexer (mempool.space by default). */
import type { Utxo } from "./calc";

export async function fetchUtxos(address: string, base = "https://mempool.space/api", fetchImpl: typeof fetch = fetch): Promise<Utxo[]> {
  const res = await fetchImpl(`${base}/address/${encodeURIComponent(address)}/utxo`);
  if (!res.ok) throw new Error(`indexer returned ${res.status}`);
  const rows = (await res.json()) as { txid: string; vout: number; value: number; status?: { confirmed?: boolean; block_time?: number } }[];
  return rows.map((r) => ({
    txid: r.txid,
    vout: r.vout,
    value: r.value,
    blockTime: r.status?.confirmed ? r.status.block_time ?? null : null,
  }));
}
