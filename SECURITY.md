# Security policy

*Is it you?* runs on the QoreChain **testnet** (diana). If you find a way to make the page show a confirmed
answer that the contact's registered ML-DSA-87 key did not give, please report it.

## Reporting

Open a [private security advisory](https://github.com/justhereandthere/isityou/security/advisories/new) with the
question code, the transaction hashes or the exact request.

## In scope

- `contracts/src/IsItYou.sol` (deployed at `0x0686E2E6A2E82C32305d10dd2F970E977F9D9188`)
- the API in `web/api` and `web/server`: the asking transfer, the relayer, Ada and the impostor
- the pages in `web/src` where they build or show what a person signs, and the verdict

## Reviews

An independent AI security review (1 December 2026) and what was done about each finding:
[docs/AI_SECURITY_REVIEW.md](docs/AI_SECURITY_REVIEW.md). The threat model is [docs/THREAT_MODEL.md](docs/THREAT_MODEL.md).
