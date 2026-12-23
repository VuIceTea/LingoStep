// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

contract CredentialRegistry {
    address public immutable owner;
    mapping(bytes32 => bool) public isAnchored;
    mapping(bytes32 => bool) public isRevoked;
    event Anchored(bytes32 indexed contentHash);
    event Revoked(bytes32 indexed contentHash);

    constructor() { owner = msg.sender; }

    function anchor(bytes32 contentHash) external {
        require(msg.sender == owner, "Unauthorized");
        require(contentHash != bytes32(0), "Empty hash");
        require(!isRevoked[contentHash], "Revoked");
        if (!isAnchored[contentHash]) {
            isAnchored[contentHash] = true;
            emit Anchored(contentHash);
        }
    }

    function revoke(bytes32 contentHash) external {
        require(msg.sender == owner, "Unauthorized");
        require(contentHash != bytes32(0), "Empty hash");
        if (!isRevoked[contentHash]) {
            isRevoked[contentHash] = true;
            emit Revoked(contentHash);
        }
    }
}
