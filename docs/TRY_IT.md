# Try *Is it you?* in a minute

Everything runs on the QoreChain **diana testnet** with test QOR.

1. Install [QoreX](https://chromewebstore.google.com/detail/qorex/cflpnggbnnifibblifgbeobogdpfjpcg) and switch it to
   the testnet: click its version number seven times, then **Switch to testnet (diana)**.
2. Open https://isityou-qore.vercel.app/ask?to=ada and press **Connect QoreX**. If your account has no ML-DSA-87
   key yet, press **Register my key** (a 1 uqor self-send that registers it).
3. Press **Ask Ada**. QoreX shows a 0.000001 QOR transfer to Ada whose memo carries the question. Approve it:
   that hybrid-signed transfer is checked on chain, then the question is recorded.
4. On the question page, press **An impostor answers**. A fresh ML-DSA-87 key signs the exact text and the
   registry's `verifyAnswer` says `BadSignature`, stamped **REFUSED**.
5. Press **Ada answers**. Ada signs with her own key and the registry records it: **It's really Ada.**

To be on the answering side, ask any second account of yours from the first (or from a friend's), open the
link, or the **Inbox**, as the second account, and press **Yes, it's me**: QoreX signs it with ML-DSA-87.
Connected as anyone else, **Try to answer anyway** shows the registry refusing a real key that is not theirs.
