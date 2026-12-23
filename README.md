# BatchProof — Pharmacy Batch Registry Mini dApp

**Assignment 2.7 · ITLBT801 · Thierry Ngoga · BTI-20260389**

A one-page frontend for the pharmacy registry from Assignment 2.5. The interface connects an EIP-1193 wallet (such as MetaMask), checks chain ID and contract deployment, shows the account, permits authorized issuers to anchor a SHA-256 file hash, verifies by record ID and file, and lists up to ten most recent registry events. Pending, rejected and reverted transactions are handled explicitly. No document contents or secrets are stored on-chain. IPFS upload is optional in the assignment and is not included here.

## Run on a local Ethereum development chain

Install Node.js 20 or 22 and npm. Extract the project and open a terminal in its root.

```bash
npm ci
npm test
npm run coverage
```

Open three terminals in the same project directory:

1. `npm run node` — keeps the Hardhat node running at http://127.0.0.1:8545.
2. `npm run deploy` — deploys and authorizes two disposable Hardhat accounts; updates `docs/deployment.json` with the real deployment address and block.
3. `npm run serve` — serves the dApp at http://127.0.0.1:8080.

Open the web URL in a browser with MetaMask. Add a custom local network: RPC `http://127.0.0.1:8545`, chain ID `31337`, currency `ETH`. Use a separate developer wallet profile and import the disposable first account private key printed by your own Hardhat terminal. **These publicly known test keys must never receive real funds or be used on mainnet.** Connect the wallet. The target network must match and the registry address must contain deployed code. The local Hardhat chain is ephemeral and must be redeployed when restarted.

## Demonstrate the workflow

1. Connect the authorized wallet, display account and chain ID.
2. Enter ID `PHARMACY-BATCH-027`, batch label `LOT-DEMO-027`, a future expiry date (e.g. `2028-12-31`), and select `fixtures/pharmacy-batch-certificate.txt`.
3. Choose Issue on blockchain, approve in the wallet and wait for the mined receipt. The transaction hash and block appear; the ID is copied to the verification form.
4. Choose the same file in Verify record and select Verify document. A read-only contract call returns a valid result. No signature is required.
5. Modify the document bytes, then verify again. The result must be invalid.
6. Refresh the event history, which shows the latest ten logs (or fewer if fewer exist). Demonstrate wrong-network handling and cancel a transaction to show error handling.

## Public hosting and Sepolia

The default configuration targets the local chain, which is NOT reachable by other users. To submit a publicly functional dApp, deploy `contracts/PharmacyBatchRegistry.sol` on Sepolia (chain ID 11155111) using Remix with MetaMask and test ETH. Compile with Solidity 0.8.20; deploy; record the contract address and deployment block from the receipt. Call `addIssuer` for the wallet that will issue records (the contract owner can also use the dApp's Authorize my wallet button). Update the `chainId`, `address`, and `deploymentBlock` fields in `docs/deployment.json` while keeping the ABI. Alternatively use the interface network settings for a local override. Never commit a seed phrase, private key, or API credential.

Create a GitHub repository named `pharmacy-registry-mini-dapp`. Upload the extracted project's contents, not the ZIP itself. Go to Settings → Pages → Build and deployment → Deploy from a branch, select `main` and `/docs`, then Save. Wait for the generated live URL. Connect your Sepolia wallet on that URL and test again. Submit the actual repository URL, actual live URL, and a two-minute recording. Netlify/Vercel can also publish the `docs/` static folder.

## Test evidence

- `evidence/contract-tests.txt`: 30 passing Hardhat contract tests.
- `evidence/browser-test.txt`, `browser-results.json`, `deploy.txt`: real local transactions and browser checks (10 passed), including matching/tampered document and on-chain events.
- `evidence/frames/`: browser screenshots produced during the local test.
- Browser automation uses a **test-only EIP-1193 bridge** to the actual local Hardhat JSON-RPC and disposable local accounts. It does not use a real MetaMask extension, and the bridge is not part of the deployed website. It deliberately delays the send path to demonstrate pending status and injects a rejection to test handling.
- To reproduce: install Python Playwright and Chromium (`pip install playwright`, `playwright install chromium`), or use the packaged Chromium with `npm install --no-save --package-lock=false @sparticuz/chromium@131.0.1`. Run `bash scripts/run-local-test.sh`. To record with Playwright, install its FFmpeg (`playwright install ffmpeg`) and set `RECORD=1`.
- Public Sepolia deployment, actual MetaMask interactions, and public GitHub hosting are not verified by the included local tests.

## Files

- `docs/` static website (HTML, CSS, JavaScript, ABI and vendored ethers.js).
- `contracts/`, `test/`: Solidity registry and unit tests.
- `scripts/`: deployment, local server and browser reproduction scripts.
- `fixtures/`: fictional sample file. No patient data.

Educational prototype only. No claim of real medication authenticity or regulatory certification.
