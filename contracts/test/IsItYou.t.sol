// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {IsItYou} from "../src/IsItYou.sol";
import {MockPqcVerify, MockPqcKeyStatus} from "./mocks/PqcPrecompiles.sol";

/// Every answer here is a real ML-DSA-87 signature (FIPS 204) over the exact QoreSign
/// message-signing-v1 bytes QoreX signs, checked by a real ML-DSA-87 verifier standing in for pqcVerify.
contract IsItYouTest is Test {
    address constant VERIFY = 0x0000000000000000000000000000000000000a01;
    address constant STATUS = 0x0000000000000000000000000000000000000a02;

    IsItYou reg;
    MockPqcKeyStatus keys;
    address relayer = makeAddr("relayer");
    address me = makeAddr("me");
    address ada = makeAddr("ada");
    address bo = makeAddr("bo");
    bytes32 constant ADA = keccak256("ada pq seed");
    bytes32 constant BO = keccak256("bo pq seed");
    bytes32 constant IMPOSTOR = keccak256("impostor pq seed");

    mapping(bytes32 => bytes) pubCache;
    uint256 counter;

    event Asked(bytes32 indexed code, address indexed asker, address indexed contact, uint64 expiry, bytes32 askTx);
    event Answered(bytes32 indexed code, address indexed contact, bytes32 keyHash);

    function setUp() public {
        vm.etch(VERIFY, address(new MockPqcVerify()).code);
        vm.etch(STATUS, address(new MockPqcKeyStatus()).code);
        keys = MockPqcKeyStatus(STATUS);
        reg = new IsItYou(relayer, "qorechain-diana");
        vm.warp(1_764_000_000);
        keys.set(ada, pub(ADA), true);
        keys.set(bo, pub(BO), true);
    }

    // ---------------------------------------------------------------- helpers

    function pub(bytes32 seed) internal returns (bytes memory) {
        if (pubCache[seed].length == 0) {
            string[] memory cmd = new string[](4);
            (cmd[0], cmd[1], cmd[2], cmd[3]) = ("node", "test/ffi/mldsa87.mjs", "pub", vm.toString(seed));
            pubCache[seed] = vm.ffi(cmd);
        }
        return pubCache[seed];
    }

    function sign(bytes32 seed, string memory text) internal returns (bytes memory) {
        return signRaw(seed, bytes(string.concat("qorechain-msg-v1|qorechain-diana|", text)));
    }

    function signRaw(bytes32 seed, bytes memory signed) internal returns (bytes memory) {
        string[] memory cmd = new string[](5);
        (cmd[0], cmd[1], cmd[2], cmd[3], cmd[4]) = ("node", "test/ffi/mldsa87.mjs", "sign", vm.toString(seed), vm.toString(signed));
        return vm.ffi(cmd);
    }

    function code() internal returns (bytes32) {
        return keccak256(abi.encode("code", ++counter));
    }

    function txh() internal view returns (bytes32) {
        return keccak256(abi.encode("ask tx", counter));
    }

    function soon() internal view returns (uint64) {
        return uint64(block.timestamp + 1 hours);
    }

    function askAda() internal returns (bytes32 c) {
        c = code();
        vm.prank(relayer);
        reg.ask(c, me, ada, soon(), txh());
    }

    function answerAs(bytes32 seed, bytes32 c) internal {
        bytes memory sig = sign(seed, reg.answerMessage(c));
        vm.prank(relayer);
        reg.answer(c, sig);
    }

    function eq(IsItYou.Refusal a, IsItYou.Refusal b) internal pure {
        assertEq(uint8(a), uint8(b));
    }

    function lower(address a) internal pure returns (string memory) {
        return vm.toLowercase(vm.toString(a));
    }

    // ---------------------------------------------------------------- the text

    function test_AnswerTextNamesBothPeopleTheQuestionAndTheRegistry() public {
        bytes32 c = askAda();
        string memory text = reg.answerMessage(c);
        assertTrue(vm.contains(text, "Is it you?\n\n"));
        assertTrue(vm.contains(text, string.concat("Yes, it's me. I hold this account and I'm answering ", lower(me), ".")));
        assertTrue(vm.contains(text, string.concat("Me: ", lower(ada))));
        assertTrue(vm.contains(text, string.concat("Question: ", vm.toString(c))));
        assertTrue(vm.contains(text, string.concat("Registry: ", lower(address(reg)))));
    }

    function test_AnswerTextIsExactlyThis() public {
        bytes32 c = askAda();
        assertEq(reg.answerMessage(c), string.concat(
            "Is it you?\n\nYes, it's me. I hold this account and I'm answering ", lower(me), ".\n\nMe: ", lower(ada),
            "\nQuestion: ", vm.toString(c), "\nRegistry: ", lower(address(reg))
        ));
    }

    function test_TwoQuestionsHaveDifferentTexts() public {
        bytes32 a = askAda();
        bytes32 b = askAda();
        assertTrue(keccak256(bytes(reg.answerMessage(a))) != keccak256(bytes(reg.answerMessage(b))));
    }

    // ---------------------------------------------------------------- asking

    function test_AskRecordsTheQuestion() public {
        bytes32 c = askAda();
        IsItYou.Question memory q = reg.questionOf(c);
        assertEq(q.asker, me);
        assertEq(q.contact, ada);
        assertEq(q.expiry, soon());
        assertEq(q.askedAt, block.timestamp);
        assertEq(q.answeredAt, 0);
        assertEq(q.keyHash, bytes32(0));
        assertEq(q.askTx, txh());
        assertTrue(reg.askTxUsed(txh()));
        assertEq(reg.asked(), 1);
        assertEq(reg.verdict(c), 0);
    }

    function test_AskEmits() public {
        bytes32 c = keccak256(abi.encode("code", counter + 1));
        vm.expectEmit(address(reg));
        emit Asked(c, me, ada, soon(), keccak256(abi.encode("ask tx", counter + 1)));
        askAda();
    }

    function test_OnlyTheRelayerRecordsQuestions() public {
        bytes32 c = code();
        vm.expectRevert(IsItYou.NotAttester.selector);
        vm.prank(me);
        reg.ask(c, me, ada, soon(), txh());
    }

    function test_SameCodeTwiceIsRefused() public {
        bytes32 c = askAda();
        eq(reg.checkAsk(c, me, bo, soon(), keccak256("other tx")), IsItYou.Refusal.AlreadyAsked);
        vm.expectRevert(abi.encodeWithSelector(IsItYou.Refused.selector, IsItYou.Refusal.AlreadyAsked));
        vm.prank(relayer);
        reg.ask(c, me, bo, soon(), keccak256("other tx"));
    }

    function test_OneTransferCarriesOneQuestion() public {
        askAda();
        bytes32 used = txh();
        eq(reg.checkAsk(code(), me, bo, soon(), used), IsItYou.Refusal.AlreadyAsked);
    }

    function test_AskingYourselfIsRefused() public {
        eq(reg.checkAsk(code(), ada, ada, soon(), txh()), IsItYou.Refusal.BadQuestion);
    }

    function test_NoContactIsRefused() public {
        eq(reg.checkAsk(code(), me, address(0), soon(), txh()), IsItYou.Refusal.BadQuestion);
    }

    function test_NoAskerIsRefused() public {
        eq(reg.checkAsk(code(), address(0), ada, soon(), txh()), IsItYou.Refusal.BadQuestion);
    }

    function test_ExpiryInThePastIsRefused() public {
        eq(reg.checkAsk(code(), me, ada, uint64(block.timestamp), txh()), IsItYou.Refusal.BadQuestion);
    }

    function test_OpenForMoreThanADayIsRefused() public {
        eq(reg.checkAsk(code(), me, ada, uint64(block.timestamp + 1 days + 1), txh()), IsItYou.Refusal.BadQuestion);
        eq(reg.checkAsk(code(), me, ada, uint64(block.timestamp + 1 days), txh()), IsItYou.Refusal.None);
    }

    function test_AContactWithoutAKeyCanStillBeAsked() public {
        // The asker learns "no key" from the page; the question can be answered once they register one.
        address cat = makeAddr("cat");
        eq(reg.checkAsk(code(), me, cat, soon(), txh()), IsItYou.Refusal.None);
    }

    function test_EnumerationsTrackBothSides() public {
        bytes32 a = askAda();
        bytes32 b = code();
        vm.prank(relayer);
        reg.ask(b, me, bo, soon(), txh());
        bytes32 c = code();
        vm.prank(relayer);
        reg.ask(c, bo, ada, soon(), txh());

        bytes32[] memory mine = reg.questionsBy(me);
        assertEq(mine.length, 2);
        assertEq(mine[0], a);
        assertEq(mine[1], b);
        bytes32[] memory forAda = reg.questionsFor(ada);
        assertEq(forAda.length, 2);
        assertEq(forAda[0], a);
        assertEq(forAda[1], c);
        assertEq(reg.questionsFor(bo).length, 1);
        assertEq(reg.questionsBy(ada).length, 0);
        assertEq(reg.asked(), 3);
    }

    // ---------------------------------------------------------------- answering

    function test_TheRealContactAnswers() public {
        bytes32 c = askAda();
        eq(reg.checkAnswer(c, sign(ADA, reg.answerMessage(c))), IsItYou.Refusal.None);
        answerAs(ADA, c);
        IsItYou.Question memory q = reg.questionOf(c);
        assertEq(q.answeredAt, block.timestamp);
        assertEq(q.keyHash, keccak256(pub(ADA)));
        assertEq(reg.answered(), 1);
        assertEq(reg.verdict(c), 1);
    }

    function test_AnswerEmits() public {
        bytes32 c = askAda();
        bytes memory sig = sign(ADA, reg.answerMessage(c));
        vm.expectEmit(address(reg));
        emit Answered(c, ada, keccak256(pub(ADA)));
        vm.prank(relayer);
        reg.answer(c, sig);
    }

    function test_AnImpostorsKeyCannotAnswer() public {
        bytes32 c = askAda();
        bytes memory sig = sign(IMPOSTOR, reg.answerMessage(c));
        eq(reg.checkAnswer(c, sig), IsItYou.Refusal.BadSignature);
        vm.expectRevert(abi.encodeWithSelector(IsItYou.Refused.selector, IsItYou.Refusal.BadSignature));
        vm.prank(relayer);
        reg.answer(c, sig);
        assertEq(reg.verdict(c), 0);
    }

    function test_AnotherFriendsRealKeyCannotAnswerForAda() public {
        bytes32 c = askAda();
        eq(reg.checkAnswer(c, sign(BO, reg.answerMessage(c))), IsItYou.Refusal.BadSignature);
    }

    function test_AnAnswerToOneQuestionCannotAnswerAnother() public {
        bytes32 a = askAda();
        bytes32 b = askAda();
        bytes memory sigA = sign(ADA, reg.answerMessage(a));
        eq(reg.checkAnswer(b, sigA), IsItYou.Refusal.BadSignature);
    }

    function test_AnAnswerWithoutTheDomainPrefixFails() public {
        bytes32 c = askAda();
        bytes memory sig = signRaw(ADA, bytes(reg.answerMessage(c)));
        eq(reg.checkAnswer(c, sig), IsItYou.Refusal.BadSignature);
    }

    function test_AnAnswerForAnotherChainFails() public {
        bytes32 c = askAda();
        bytes memory sig = signRaw(ADA, bytes(string.concat("qorechain-msg-v1|qorechain-mainnet|", reg.answerMessage(c))));
        eq(reg.checkAnswer(c, sig), IsItYou.Refusal.BadSignature);
    }

    function test_AnAnswerForAnotherRegistryFails() public {
        bytes32 c = askAda();
        IsItYou other = new IsItYou(relayer, "qorechain-diana");
        vm.prank(relayer);
        other.ask(c, me, ada, soon(), txh());
        bytes memory sigOther = sign(ADA, other.answerMessage(c));
        eq(reg.checkAnswer(c, sigOther), IsItYou.Refusal.BadSignature);
        eq(other.checkAnswer(c, sigOther), IsItYou.Refusal.None);
    }

    function test_AChangedTextFails() public {
        bytes32 c = askAda();
        bytes memory sig = sign(ADA, string.concat(reg.answerMessage(c), " "));
        eq(reg.checkAnswer(c, sig), IsItYou.Refusal.BadSignature);
    }

    function test_ATamperedSignatureFails() public {
        bytes32 c = askAda();
        bytes memory sig = sign(ADA, reg.answerMessage(c));
        sig[100] = bytes1(uint8(sig[100]) ^ 0x01);
        eq(reg.checkAnswer(c, sig), IsItYou.Refusal.BadSignature);
    }

    function test_AnEmptySignatureFails() public {
        bytes32 c = askAda();
        eq(reg.checkAnswer(c, ""), IsItYou.Refusal.BadSignature);
    }

    function test_AnsweringTwiceIsRefused() public {
        bytes32 c = askAda();
        answerAs(ADA, c);
        bytes memory sig = sign(ADA, reg.answerMessage(c));
        eq(reg.checkAnswer(c, sig), IsItYou.Refusal.AlreadyAnswered);
        vm.expectRevert(abi.encodeWithSelector(IsItYou.Refused.selector, IsItYou.Refusal.AlreadyAnswered));
        vm.prank(relayer);
        reg.answer(c, sig);
        assertEq(reg.answered(), 1);
    }

    function test_ALateAnswerIsRefused() public {
        bytes32 c = askAda();
        bytes memory sig = sign(ADA, reg.answerMessage(c));
        vm.warp(soon() + 1);
        eq(reg.checkAnswer(c, sig), IsItYou.Refusal.Expired);
        assertEq(reg.verdict(c), 2);
        // The cryptography alone still holds: the page can tell "real but late" from "fake".
        eq(reg.verifyAnswer(c, sig), IsItYou.Refusal.None);
    }

    function test_AnAnswerAtTheLastSecondCounts() public {
        bytes32 c = askAda();
        bytes memory sig = sign(ADA, reg.answerMessage(c));
        vm.warp(soon());
        eq(reg.checkAnswer(c, sig), IsItYou.Refusal.None);
    }

    function test_NoSuchQuestion() public {
        bytes32 c = code();
        eq(reg.checkAnswer(c, hex"01"), IsItYou.Refusal.NoQuestion);
        eq(reg.verifyAnswer(c, hex"01"), IsItYou.Refusal.NoQuestion);
        assertEq(reg.verdict(c), 3);
    }

    function test_AContactWithoutAKeyCannotAnswer() public {
        address cat = makeAddr("cat");
        bytes32 c = code();
        vm.prank(relayer);
        reg.ask(c, me, cat, soon(), txh());
        eq(reg.checkAnswer(c, sign(ADA, reg.answerMessage(c))), IsItYou.Refusal.NoKey);
    }

    function test_AnUnprovenKeyCannotAnswer() public {
        bytes32 c = askAda();
        keys.set(ada, pub(ADA), false);
        eq(reg.checkAnswer(c, sign(ADA, reg.answerMessage(c))), IsItYou.Refusal.KeyNotProven);
    }

    function test_AKeyRegisteredAfterTheQuestionCanAnswer() public {
        address cat = makeAddr("cat");
        bytes32 c = code();
        vm.prank(relayer);
        reg.ask(c, me, cat, soon(), txh());
        keys.set(cat, pub(BO), true);
        eq(reg.checkAnswer(c, sign(BO, reg.answerMessage(c))), IsItYou.Refusal.None);
    }

    function test_OnlyTheRelayerRecordsAnswers() public {
        bytes32 c = askAda();
        bytes memory sig = sign(ADA, reg.answerMessage(c));
        vm.expectRevert(IsItYou.NotAttester.selector);
        vm.prank(ada);
        reg.answer(c, sig);
    }

    function test_ARelayerCannotAnswerWithoutTheContactsKey() public {
        // The relayer holds no ML-DSA key of Ada's: whatever it signs, the registry refuses.
        bytes32 c = askAda();
        bytes memory sig = sign(keccak256("relayer pq seed"), reg.answerMessage(c));
        vm.expectRevert(abi.encodeWithSelector(IsItYou.Refused.selector, IsItYou.Refusal.BadSignature));
        vm.prank(relayer);
        reg.answer(c, sig);
    }

    function test_FuzzedCodesRoundTrip(bytes32 c) public {
        vm.assume(c != bytes32(0));
        vm.prank(relayer);
        reg.ask(c, me, ada, soon(), keccak256(abi.encode(c)));
        assertTrue(vm.contains(reg.answerMessage(c), vm.toString(c)));
        assertEq(reg.verdict(c), 0);
    }

    function test_ChainIdIsSet() public view {
        assertEq(reg.chainId(), "qorechain-diana");
        assertEq(reg.attester(), relayer);
        assertEq(reg.MAX_OPEN(), 1 days);
    }
}
