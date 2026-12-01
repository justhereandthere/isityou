// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IQorePQC} from "./interfaces/IQorePQC.sol";

/// @title  IsItYou
/// @notice "Is it really you?" for the age of hacked chat accounts. When a message from a friend feels
///         off ("it's me, I'm stuck, send 50 QOR"), you ask a question here, addressed to your friend's
///         QoreChain account. Only the key that account registered can answer: the friend signs one
///         message in QoreX, and this contract checks it with pqcVerify against the ML-DSA-87 key
///         pqcKeyStatus reports (proof of possession required). Whoever took over the chat holds neither
///         that key nor the account's classical key's post-quantum twin, so they cannot answer.
///
///         The question itself is asked with a hybrid-signed QoreX transfer of 1 uqor from you to your
///         friend's account, whose memo carries the question's code: it reaches them on chain, outside
///         the chat the impostor controls. The relayer that records it cannot answer for anyone.
///         No owner, no upgrade path.
contract IsItYou {
    IQorePQC internal constant PQC_VERIFY = IQorePQC(0x0000000000000000000000000000000000000a01);
    IQorePQC internal constant PQC_STATUS = IQorePQC(0x0000000000000000000000000000000000000a02);
    string internal constant MSG_DOMAIN = "qorechain-msg-v1|";
    uint8 internal constant ML_DSA_87 = 1;
    /// @notice A question can stay open for a day at most.
    uint256 public constant MAX_OPEN = 1 days;

    enum Refusal {
        None, //            0 accepted
        NoQuestion, //      1 no question with this code
        Expired, //         2 the question closed before it was answered
        AlreadyAnswered, // 3 it was answered already
        AlreadyAsked, //    4 a question with this code exists
        BadQuestion, //     5 no contact, asking yourself... or open for too long
        NoKey, //           6 the contact has no ML-DSA-87 key on chain
        KeyNotProven, //    7 the contact's key was registered without proof of possession
        BadSignature //     8 pqcVerify says no: someone other than the contact signed
    }

    struct Question {
        address asker;
        address contact;
        uint64 expiry;
        uint40 askedAt;
        uint40 answeredAt;
        bytes32 keyHash; //   keccak256 of the ML-DSA-87 key that answered
        bytes32 askTx; //     the hybrid-signed transfer that carried the question
    }

    address public immutable attester;
    string public chainId;

    mapping(bytes32 code => Question) internal _questions;
    mapping(address asker => bytes32[]) internal _byAsker;
    mapping(address contact => bytes32[]) internal _byContact;
    mapping(bytes32 askTx => bool) public askTxUsed;
    uint256 public asked;
    uint256 public answered;

    event Asked(bytes32 indexed code, address indexed asker, address indexed contact, uint64 expiry, bytes32 askTx);
    event Answered(bytes32 indexed code, address indexed contact, bytes32 keyHash);

    error NotAttester();
    error Refused(Refusal reason);

    constructor(address attester_, string memory chainId_) {
        attester = attester_;
        chainId = chainId_;
    }

    modifier onlyAttester() {
        if (msg.sender != attester) revert NotAttester();
        _;
    }

    // ================================================================ the text the contact signs

    /// @notice What the contact signs in QoreX to answer. It names the question, the asker and the
    ///         contact, so an answer to one question can never be reused for another.
    function answerMessage(bytes32 code) public view returns (string memory) {
        Question storage q = _questions[code];
        return string.concat(
            "Is it you?\n\n",
            "Yes, it's me. I hold this account and I'm answering ", _hex(q.asker), ".\n\n",
            "Me: ", _hex(q.contact), "\n",
            "Question: ", _hex32(code), "\n",
            "Registry: ", _hex(address(this))
        );
    }

    // ================================================================ checks (free eth_call)

    function checkAsk(bytes32 code, address asker, address contact, uint64 expiry, bytes32 askTx) public view returns (Refusal) {
        if (_questions[code].asker != address(0)) return Refusal.AlreadyAsked;
        if (askTxUsed[askTx]) return Refusal.AlreadyAsked;
        if (asker == address(0) || contact == address(0) || asker == contact) return Refusal.BadQuestion;
        if (expiry <= block.timestamp || expiry > block.timestamp + MAX_OPEN) return Refusal.BadQuestion;
        return Refusal.None;
    }

    function checkAnswer(bytes32 code, bytes calldata signature) public view returns (Refusal) {
        Question storage q = _questions[code];
        if (q.asker == address(0)) return Refusal.NoQuestion;
        if (q.answeredAt != 0) return Refusal.AlreadyAnswered;
        if (block.timestamp > q.expiry) return Refusal.Expired;
        return verifyAnswer(code, signature);
    }

    /// @notice Only the cryptography: is this an ML-DSA-87 signature of answerMessage(code) by the
    ///         contact's registered, proven key? Ignores time and state, for testing an impostor's try.
    function verifyAnswer(bytes32 code, bytes calldata signature) public view returns (Refusal) {
        Question storage q = _questions[code];
        if (q.asker == address(0)) return Refusal.NoQuestion;
        (bool registered, uint8 algorithmId, bytes memory pubkey, bool proven) = PQC_STATUS.pqcKeyStatus(q.contact);
        if (!registered || algorithmId != ML_DSA_87 || pubkey.length == 0) return Refusal.NoKey;
        if (!proven) return Refusal.KeyNotProven;
        bytes memory signed = bytes(string.concat(MSG_DOMAIN, chainId, "|", answerMessage(code)));
        return PQC_VERIFY.pqcVerify(pubkey, signature, signed) ? Refusal.None : Refusal.BadSignature;
    }

    // ================================================================ writes (relayed)

    function ask(bytes32 code, address asker, address contact, uint64 expiry, bytes32 askTx) external onlyAttester {
        Refusal why = checkAsk(code, asker, contact, expiry, askTx);
        if (why != Refusal.None) revert Refused(why);
        askTxUsed[askTx] = true;
        _questions[code] = Question(asker, contact, expiry, uint40(block.timestamp), 0, bytes32(0), askTx);
        _byAsker[asker].push(code);
        _byContact[contact].push(code);
        asked += 1;
        emit Asked(code, asker, contact, expiry, askTx);
    }

    function answer(bytes32 code, bytes calldata signature) external onlyAttester {
        Refusal why = checkAnswer(code, signature);
        if (why != Refusal.None) revert Refused(why);
        Question storage q = _questions[code];
        (,, bytes memory pubkey,) = PQC_STATUS.pqcKeyStatus(q.contact);
        q.answeredAt = uint40(block.timestamp);
        q.keyHash = keccak256(pubkey);
        answered += 1;
        emit Answered(code, q.contact, q.keyHash);
    }

    // ================================================================ reads

    function questionOf(bytes32 code) external view returns (Question memory) {
        return _questions[code];
    }

    /// @notice 0 open, 1 confirmed, 2 expired unanswered, 3 no such question.
    function verdict(bytes32 code) external view returns (uint8) {
        Question storage q = _questions[code];
        if (q.asker == address(0)) return 3;
        if (q.answeredAt != 0) return 1;
        return block.timestamp > q.expiry ? 2 : 0;
    }

    function questionsBy(address asker) external view returns (bytes32[] memory) {
        return _byAsker[asker];
    }

    function questionsFor(address contact) external view returns (bytes32[] memory) {
        return _byContact[contact];
    }

    // ================================================================ text helpers

    function _hex(address a) internal pure returns (string memory) {
        return _hexBytes(abi.encodePacked(a));
    }

    function _hex32(bytes32 v) internal pure returns (string memory) {
        return _hexBytes(abi.encodePacked(v));
    }

    function _hexBytes(bytes memory data) internal pure returns (string memory) {
        bytes memory alphabet = "0123456789abcdef";
        bytes memory out = new bytes(2 + data.length * 2);
        out[0] = "0";
        out[1] = "x";
        for (uint256 i = 0; i < data.length; i++) {
            out[2 + i * 2] = alphabet[uint8(data[i]) >> 4];
            out[3 + i * 2] = alphabet[uint8(data[i]) & 0x0f];
        }
        return string(out);
    }
}
