#!/bin/bash
set -euo pipefail
npx hardhat node --hostname 127.0.0.1 > evidence/node-log.txt 2>&1 & NODE=$!
node scripts/serve.cjs > evidence/server.txt 2>&1 & SERVER=$!
trap 'kill "$NODE" "$SERVER" 2>/dev/null || true' EXIT
for i in {1..30}; do if curl --noproxy '*' -fsS http://127.0.0.1:8545 -H 'Content-Type: application/json' -d '{"jsonrpc":"2.0","id":1,"method":"eth_chainId","params":[]}' >/dev/null 2>&1;then break;fi;sleep 1;done
npx hardhat run scripts/deploy.cjs --network localhost | tee evidence/deploy.txt
if [ -z "${CHROME_BIN:-}" ]; then
  if node -e 'require.resolve("@sparticuz/chromium")' >/dev/null 2>&1; then
    export CHROME_BIN=$(node -e 'require("@sparticuz/chromium").executablePath().then(console.log)')
  fi
fi
python scripts/browser-test.py | tee evidence/browser-test.txt
