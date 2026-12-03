<p align="center"><img src="assets/logo.png" alt="Neon Client logo" width="160"></p>

<h1 align="center">Neon Client</h1>

<p align="center">Read Solana from the bytes up. Real mainnet blocks, every transaction signature checked in your browser.</p>

<p align="center"><a href="https://neonclient.monster">neonclient.monster</a></p>

![banner](assets/banner.png)

## What it does

- **Overview.** A live field of dots, one per signature in the latest finalized block, filling as the signatures are checked. Live slot, epoch and throughput beside it.
- **Verify.** Fetch the latest block, or any slot you type, and check every transaction signature with the browser's own Ed25519.
- **Inspect.** Paste a transaction signature: it is fetched, its signatures are checked in the browser, and its accounts, programs (from its logs), fee and compute units are shown.
- **Block stats and receipts.** Verify also shows vote vs other transactions, fees, compute and top programs for the block, your device's signatures per second, and a `?slot=` receipt link that re-runs the check for whoever opens it (not a signed attestation).
- **Replay.** Start at the latest finalized block, walk back through its parents, then replay the blocks oldest first. Each block's signatures are checked and each block's previous blockhash is compared with its parent's blockhash (the chain check).
- **Feed.** Every new finalized block is fetched and verified, with a rolling sample of its non-vote transactions.
- **Network.** Live finalized slot, block height, epoch progress, transactions per second and the node version.
- **Read only.** No wallet, no keys, never sends a transaction.
- **Coin.** A Solana token named Neon Client (ticker NEON) lives at `AgnAmtYN7pvGQ5mrNpjbkaXrN3huarXnimy61rDgpump` on pump.fun. It is not required to use the tools. The address is set in `COIN` in `site/app.js`.

It is an independent project built around Gemini 4 Neon (see below). It is not affiliated with Google, the Solana Foundation or Lean Client.

## How the verification works

1. `getBlock` is called on a public RPC node with `encoding: base64` and `maxSupportedTransactionVersion: 1`, so each transaction arrives as raw wire bytes.
2. Each transaction is parsed by its format:
   - **legacy / v0:** a compact-u16 signature count, then that many 64-byte signatures, then the message. v0 messages start with `0x80`. The message header's required-signatures byte must match the count. The signers are the first N account keys.
   - **v1 ([SIMD-0385](https://github.com/solana-foundation/solana-improvement-documents/blob/main/proposals/0385-transaction-v1.md)):** starts with `0x81`. The message comes first and the signatures are the last N x 64 bytes. Signer keys start at byte 42, after the version byte, 3-byte header, 4-byte config mask, 32-byte lifetime specifier and two count bytes.
3. Each signature is checked against its signer's public key over the exact message bytes, using `crypto.subtle.verify({name: "Ed25519"})`.
4. Transactions in a layout the parser does not recognise are counted separately and never reported as verified.

The parser and verifier are in [`site/app.js`](site/app.js), a few dozen lines of plain JavaScript.

## Limits

- Not a validator: no gossip, shreds, execution or voting.
- Signatures and parent links only. It does not check bank hashes or account state, and it trusts the RPC node to have returned the real chain.
- Depends on an RPC node. The site calls a small allowlisted proxy at `/api/rpc` (`site/api/rpc.js`) which forwards to an RPC URL held in the `HELIUS_RPC_URL` environment variable on the server, and falls back to `solana-rpc.publicnode.com`. The URL is never in this repository or in the browser. `api.mainnet-beta.solana.com` refuses browser origins with a 403.
- The chain check compares reported blockhashes only. It does not verify proof of history or bank hashes.
- Needs Ed25519 in the Web Crypto API (current Chrome, Edge, Safari, Firefox).
- No formal proofs.
- Throughput figures are the node's last one-minute performance sample, as reported.

## Run locally

It is a static site plus one serverless function. No build step. Locally the page falls back to the public RPC when `/api/rpc` is absent.

```sh
git clone https://github.com/nostalgicgarethdev/neonclient
cd neonclient/site
python3 -m http.server 8080
# open http://localhost:8080
```

`art/assets.py` regenerates the logo and share images (needs Python and Chrome).

## What Neon is

Neon is **Gemini 4 Neon**, Google DeepMind's coding model, released 18 November 2026.

- Google announcement: <https://blog.google/innovation-and-ai/models-and-research/gemini-models/introducing-gemini-4-neon/>
- toly's posts where "neon" means this model (his claims, not reproduced here):
  - <https://x.com/toly/status/2127047264493617476>
  - <https://x.com/toly/status/2127431768261411092>
  - <https://x.com/toly/status/2127571004033814981>
  - <https://x.com/toly/status/2128255918794219714>
  - <https://x.com/toly/status/2128130174839660984>

## License

MIT. See [LICENSE](LICENSE).

## Deploying your own

Set `HELIUS_RPC_URL` (or any Solana RPC URL) as a sensitive environment variable on the host. Do not commit it.
