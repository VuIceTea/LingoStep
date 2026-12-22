# Credential registry (bài 12.2)

API signs credential payloads locally. The anchor worker publishes only the SHA-256 hash to the registry; personal data stays in PostgreSQL. The registry owner is the deploying account. Repeated anchors are safe.

## Local development

1. Install Foundry and start `anvil` in a separate terminal. Its default chain ID is 31337. Use only its disposable development accounts.
2. Import one Anvil account into a Foundry keystore with `cast wallet import lingostep-local --interactive`. Use that account for the API signer too.
3. From `apps/api`, deploy with:

```bash
forge create contracts/CredentialRegistry.sol:CredentialRegistry --rpc-url http://127.0.0.1:8545 --account lingostep-local --broadcast
```

4. Set the returned deployed address in `.env`:

```dotenv
CREDENTIAL_CHAIN_ENABLED=true
CREDENTIAL_CHAIN_RPC_URL=http://127.0.0.1:8545
CREDENTIAL_CHAIN_ID=31337
CREDENTIAL_CHAIN_CONTRACT_ADDRESS=0x... 
CREDENTIAL_CHAIN_PRIVATE_KEY=0x...
CREDENTIAL_CHAIN_CONFIRMATIONS=1
```

The private key must be the same local account that deployed the contract. Keep it out of Git. Restart the API. Pending credentials are processed by the worker; inspect `credential_jobs` for status and transaction hashes. A local chain reset invalidates previously stored addresses and transactions; use a fresh development database or reconcile those records before enabling the worker again.

## Deployment notes

Use a dedicated signer and explicit chain ID, a trusted RPC, and an appropriate confirmation count. Transactions cost gas on public networks. The worker pins the destination on the credential before sending. A reverted transaction is marked failed for investigation. A submitted transaction that was dropped may need operator reconciliation before retrying. Keep private keys in a secret manager in production. Contract ownership is immutable in this initial registry; deploy a new registry when rotating the owner.
