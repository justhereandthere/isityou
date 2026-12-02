# Changelog

## 2 December 2026

- Independent AI security review: no way found to forge a yes, but four ways to mislead an asker; all four
  fixed and redeployed ([docs/AI_SECURITY_REVIEW.md](docs/AI_SECURITY_REVIEW.md)).
- Question codes derived from asker, contact, time open and a secret salt; the server sets the closing time.
- Only contacts with a proven ML-DSA-87 key can be asked.
- "This is not your question" on a verdict the viewer did not ask for; names kept per code and contact.
- Internal error text stays in the server log; the unused REST proxy is gone.
- 203 tests: 37 contract, 166 web.

## 1 December 2026

- `IsItYou` deployed on diana; ask with a hybrid-signed transfer, answer with an ML-DSA-87 signature checked by
  `pqcVerify`; Ada and the impostor for the demo; inbox; demo video.
- Verified end to end on testnet and in the browser through QoreX.
