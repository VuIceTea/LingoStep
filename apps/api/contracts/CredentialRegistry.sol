// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

contract CredentialRegistry {
    address public immutable owner;
    mapping(bytes32 => bool) public isAnchored;
    event Anchored(bytes32 indexed contentHash);

    constructor() { owner = msg.sender; }

    function anchor(bytes32 contentHash) external {
        require(msg.sender == owner, "Unauthorized");
        require(contentHash != bytes32(0), "Empty hash");
        if (!isAnchored[contentHash]) {
            isAnchored[contentHash] = true;
            emit Anchored(contentHash);
        }
    }
}
