# IsItYou

Scaffolded with `create-qorechain-dapp` (foundry template). Deployed on diana at
`0x0686E2E6A2E82C32305d10dd2F970E977F9D9188`. See the [root README](../README.md) for the design.

```bash
pnpm install && pnpm run forge-std
forge test          # 37 tests, real ML-DSA-87 through vm.ffi
```

Deploy: `pnpm window register` (once), `pnpm window open`, then
`forge create src/IsItYou.sol:IsItYou --rpc-url qorechain_testnet --private-key <key> --broadcast --constructor-args <attester> qorechain-diana`.
