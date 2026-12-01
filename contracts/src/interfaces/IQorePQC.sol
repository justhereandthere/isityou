// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @notice QoreChain's post-quantum precompiles (https://docs.qorechain.io/developer-guide/evm-precompiles).
/// pqcVerify lives at 0x…0a01 and pqcKeyStatus at 0x…0a02, active on the diana testnet.
interface IQorePQC {
    function pqcVerify(bytes calldata pubkey, bytes calldata signature, bytes calldata message)
        external
        view
        returns (bool valid);

    function pqcKeyStatus(address account)
        external
        view
        returns (bool registered, uint8 algorithmId, bytes memory pubkey, bool possessionProven);
}
