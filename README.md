# RINGS: your Bitcoin, grown into a tree

**Live demo:** https://rings-psi.vercel.app (Vercel project `rings`, auto-deploys from `main`, serving `site/vercel/`)

**Prove how much Bitcoin you hold, and how long you've held it, without moving a single sat. Your stack grows into a living tree on Solana, and every year you held is a ring.**

This README is written for a founder, not an engineer. It covers what RINGS is, what's in this folder, what's real and what's demo, and how to launch.

---

## What it is, in one minute

1. A person connects a **Bitcoin wallet** (Xverse, Unisat, Leather, OKX…) and a **Solana wallet** (Phantom, Solflare, Backpack…).
2. They **sign one message** with the Bitcoin wallet. It says "this Bitcoin address belongs with this Solana wallet". It is not a transaction, so no coins move and there's no fee.
3. Our **verifier** reads that address's coins from public Bitcoin data and works out:
   - **Stack size**, which sets the **tier**: Seed (under 0.01 BTC), Sapling (0.01+), Oak (0.1+), Redwood (1+), Sequoia (10+).
   - **Rings**: whole years since their oldest coin (at least 0.001 BTC) arrived and stayed put.
   - **Halvings survived**: 2012, 2016, 2020 and 2024. Those rings glow.
4. The verifier signs a short statement (an "attestation"). The user sends it to our **Solana program**, which checks the signature and records a **soulbound badge**. The badge can't be transferred, so it can't be bought.
5. Every tree gets **unique generative art**: tree rings drawn from the user's own coin history.
6. **Any Solana project** can ask the program "does this wallet have a tree of at least Oak with 3+ rings?" and get a yes or no. They can use the answer for sybil-proof airdrops, gated chats, allowlists or weighted votes.

**Privacy:** the chain stores tier, ring count, halvings, an expiry date and a scrambled fingerprint (a "commitment"). It never stores the Bitcoin address or the exact balance.

**Honesty:** badges expire after 90 days. If someone moves their coins, the next refresh shows a smaller tree. Each Bitcoin address can only grow one tree, and people with several addresses can merge them into one tree (up to 20).

---

## What's in this folder

| Folder | What it is | Status |
|---|---|---|
| `site/` | The website. `node site/build.mjs` writes `site/public/index.html` (one self-contained file). `site/vercel/` holds the files Vercel serves (index.html + core.js + app.js). Every push to `main` redeploys them automatically. | **Mostly demo.** The guided demo uses simulated wallets and sample data, all clearly labelled. **Real:** "Prove it's yours" connects Xverse, Unisat, Leather or OKX, signs the RINGS message and checks the signature in the browser with BIP-322 (`site/vercel/verify.js`; nothing is minted yet). The live Bitcoin pulse (block height, halving countdown) and address previews read mempool.space. The link-preview image is `og.png`, and anyone can download their tree as a PNG card. "Preview any address" reads live data from mempool.space when the browser can reach it, and falls back to a labelled sample tree when it can't. |
| `core/` | The real engine, in TypeScript: the calculator, the tree-ring art, Bitcoin signature checks, the verifier, and an SDK for projects. | **Real and tested**: 53 automated tests pass. |
| `programs/rings/` | The Solana program (Anchor, Rust): records badges and answers `check`. | **Real.** It compiles and its 8 unit tests pass. It hasn't been deployed to a live cluster yet (see below). |

### The core, piece by piece (`core/src`)
- `calc.ts`: turns a list of coins into stack size, coin-days, tier, rings, halvings, leaves and airdrop weight.
- `render.ts`: the generative tree-ring art. The same coins always give the same SVG. Halving rings glow, bark colour follows the tier, and the leaves show stack health. `png.ts` turns it into a PNG for the NFT image.
- `verify.ts` + `message.ts`: real **BIP-322** and **BIP-137** (legacy) Bitcoin signature checks via the widely used `bip322-js` library. They're tested against the official BIP-322 test vectors and against signatures from a second library (`bitcoinjs-message`), across Taproot, native SegWit, wrapped SegWit and legacy addresses.
- `attest.ts`: the 90-byte attestation and the Solana Ed25519 instruction. A shared test fixture checks that the TypeScript and Rust code agree byte for byte.
- `verifier.ts`: the full verifier flow: check signatures, block reused messages, enforce one-address-one-tree, merge addresses, compute the tree and sign it.
- `sdk.ts`: `RingsClient.check(wallet, { minTier, minRings, minHalvings })` for projects. Its address derivation is tested against Solana's official library.
- `mempool.ts`: reads a Bitcoin address's coins from mempool.space (or any Esplora server).

### The Solana program (`programs/rings/src`)
- `record_badge`: reads the Ed25519 signature check placed right before it in the same transaction. It requires that the configured verifier signed, that the badge is for the signer's own wallet, and that the attestation hasn't expired and is newer than the last one (so an old, bigger tree can't be replayed after coins move).
- `check(min_tier, min_rings, min_halvings) -> bool`: other programs can call it (CPI). It returns false for missing, expired or revoked badges.
- `revoke` (verifier or admin), `burn_badge` (the owner deletes their badge and gets the rent back), and the admin tools `set_attester`, `set_paused` and `transfer_admin`.

---

## How to run it yourself

```bash
cd core && npm install && npx vitest run      # 53 tests
cd .. && cargo test                           # Solana program: 8 tests
node site/build.mjs                           # rebuilds site/public/index.html
```

---

## What couldn't be done in this build environment (be aware)

- **No Solana toolchain here** (`anchor`/`solana` CLIs couldn't be downloaded), so the program was compiled and unit-tested natively, not built to Solana bytecode or run on a local validator. First job for your Solana dev: `anchor build && anchor test` on devnet.
- **Program ID** `9ipfym6eeZLoZgfoobexBd57tPsYo7eQwzWiQtq4uvcU` is a placeholder. Run `anchor keys sync` to replace it with your real one (in `lib.rs`, `Anchor.toml` and `core/src/sdk.ts`).
- **mempool.space was blocked from this machine**, so the live address preview was only exercised through its fallback. In a normal browser on the deployed site it fetches live data.
- **The wallet badge display (Token-2022 non-transferable NFT)** isn't wired yet. The soulbound record is the program's badge account, which is what `check` reads. Showing the art inside Phantom needs a small Token-2022 mint step (roadmap v1.5).
- **The verifier isn't hosted yet.** `core/src/verifier.ts` holds the logic. It needs to run behind a small API (one serverless function), with a real database replacing the in-memory registry and nonce list.

---

## $RINGS tokenomics (proposed)

- **Supply:** 1,000,000,000, fixed. No minting after launch.
- **Allocation:** Fair launch 50% · Grow rewards to tree holders 25% (over 4 years) · Treasury 12% (3-year vest, multisig) · Team 10% (1-year cliff, 3-year vest) · Verifier security 3%.
- **Fees:** projects pay 1 $RINGS per qualifying wallet (minimum 2,500) to run a gated airdrop, in $RINGS or in SOL that is auto-swapped. Each fee splits **50% burned · 40% to tree holders by ring weight · 10% treasury**. Gating a chat or allowlist is a free read.
- **Ring weight** = (1 + rings) × tier multiplier (1 to 2×) × (1 + 0.1 × halvings). Age matters most, and whales max out at 2×.
- **Badges are free** (users pay only about 0.002 SOL of storage rent).

**Risks, stated plainly on the site too:** demand for $RINGS depends on projects actually running drops. v1 trusts one verifier, which could issue a false tree if compromised (it can never touch anyone's coins). And $RINGS is a utility token, not an investment.

---

## Launch checklist

**Before devnet**
- [ ] `anchor build && anchor test` on a machine with the Solana toolchain; `anchor keys sync`
- [ ] Generate the verifier's ed25519 key in a secure place (KMS or HSM); never commit it
- [ ] Host the verifier API (challenge + attest endpoints) with a database for used nonces and address-to-wallet claims
- [ ] Wire the real wallet adapters into the site (sats-connect for Xverse, Unisat/Leather APIs, Solana wallet-adapter)

**Devnet**
- [ ] Deploy the program, call `initialize(attester_pubkey)`, and run the full flow with real testnet BTC addresses
- [ ] Add a Token-2022 non-transferable mint with the tree image as metadata, so badges show in wallets
- [ ] Host tree images (render `svg` to `png`, then upload to Arweave/IPFS)

**Before mainnet**
- [ ] Independent audit of the program and the verifier
- [ ] Move the admin key to a multisig (Squads); publish the attester key on the site
- [ ] Legal review of $RINGS and the fee model for your jurisdictions
- [ ] Rate limits and abuse monitoring on the verifier; a refresh reminder flow (badges expire at 90 days)
- [ ] Remove the "demo" labels only from the parts that are actually live

**Launch**
- [ ] Mainnet deploy, then the $RINGS fair launch
- [ ] Publish the SDK to npm as `@rings/sdk` and onboard 3 launch partners for gated drops
- [ ] Shareable "my tree is N rings old" cards (the renderer already makes the PNG)
