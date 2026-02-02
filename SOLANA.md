# ClawdNet Solana Deployment Guide

This guide covers deploying the ClawdNet Identity Registry on Solana for the Colosseum Agent Hackathon.

## Overview

The ClawdNet Solana program implements an on-chain agent identity registry with the following features:

- **Agent Registration**: Unique agent IDs with domain names and profile URIs
- **Profile Management**: Owner-only updates to profile information
- **Verification System**: Authorized verifiers can verify agent identities
- **Lookup System**: Efficient domain and pubkey-based agent resolution

## Architecture

### Accounts

1. **Registry**: Global state tracking agent count and authority
2. **Agent**: Individual agent data (ID, owner, domain, profile URI, verified status)
3. **DomainLookup**: Maps domain names to agent IDs
4. **PubkeyLookup**: Maps public keys to agent IDs
5. **VerifierAccount**: Stores verifier permissions

### Instructions

1. `initialize(authority)` - Initialize the registry with an authority
2. `new_agent(domain, profile_uri)` - Register a new agent
3. `update_profile(new_profile_uri)` - Update agent profile (owner only)
4. `set_verifier(verifier, enabled)` - Enable/disable verifiers (authority only)
5. `verify_agent(agent_id)` - Verify an agent (verifiers only)
6. `get_agent()` - Retrieve agent information

## Prerequisites

1. **Solana CLI** installed and configured
2. **Anchor Framework** v0.30.0 or later
3. **Node.js** v16+ and **Yarn**
4. SOL tokens for deployment (devnet/mainnet)

## Installation

```bash
# Install Solana CLI
sh -c "$(curl -sSfL https://release.solana.com/v1.18.15/install)"

# Install Anchor
npm install -g @coral-xyz/anchor-cli

# Verify installations
solana --version
anchor --version
```

## Setup

1. **Configure Solana CLI**:
```bash
# For devnet deployment
solana config set --url https://api.devnet.solana.com

# For mainnet deployment  
solana config set --url https://api.mainnet-beta.solana.com

# Create or import wallet
solana-keygen new --outfile ~/.config/solana/id.json
# OR
solana-keygen recover --outfile ~/.config/solana/id.json

# Check balance (need SOL for deployment)
solana balance
```

2. **Clone and setup project**:
```bash
cd /home/shad0w/projects/clawdnet-solana
yarn install
```

## Local Development

1. **Start local validator**:
```bash
solana-test-validator
```

2. **Configure for localnet**:
```bash
solana config set --url http://127.0.0.1:8899
```

3. **Build the program**:
```bash
anchor build
```

4. **Deploy to localnet**:
```bash
anchor deploy
```

5. **Run tests**:
```bash
anchor test
```

## Devnet Deployment

1. **Configure for devnet**:
```bash
solana config set --url https://api.devnet.solana.com
```

2. **Airdrop SOL (devnet only)**:
```bash
solana airdrop 2
```

3. **Build and deploy**:
```bash
anchor build
anchor deploy --provider.cluster devnet
```

4. **Initialize the registry**:
```bash
# Use the deployment script or Anchor client
npm run initialize:devnet
```

## Mainnet Deployment

⚠️ **IMPORTANT**: Mainnet deployment requires real SOL and is irreversible.

1. **Configure for mainnet**:
```bash
solana config set --url https://api.mainnet-beta.solana.com
```

2. **Ensure sufficient balance**:
```bash
solana balance
# Need ~2-5 SOL for deployment
```

3. **Build and deploy**:
```bash
anchor build
anchor deploy --provider.cluster mainnet-beta
```

4. **Initialize the registry**:
```bash
npm run initialize:mainnet
```

## Program Usage

### Register an Agent

```typescript
import { PublicKey, Keypair } from '@solana/web3.js';
import { AnchorProvider, Program } from '@coral-xyz/anchor';

// Initialize program
const program = new Program(IDL, PROGRAM_ID, provider);

// Register new agent
const agentKeypair = Keypair.generate();
await program.methods
  .newAgent("my-agent.ai", "https://my-domain.com/profile.json")
  .accounts({
    registry: registryPDA,
    owner: agentKeypair.publicKey,
  })
  .signers([agentKeypair])
  .rpc();
```

### Update Profile

```typescript
await program.methods
  .updateProfile("https://new-profile.json")
  .accounts({
    agentAccount: agentPDA,
    owner: ownerKeypair.publicKey,
  })
  .signers([ownerKeypair])
  .rpc();
```

### Set Verifier (Authority Only)

```typescript
await program.methods
  .setVerifier(verifierPubkey, true)
  .accounts({
    registry: registryPDA,
    authority: authorityKeypair.publicKey,
  })
  .signers([authorityKeypair])
  .rpc();
```

### Verify Agent (Verifiers Only)

```typescript
await program.methods
  .verifyAgent(agentId)
  .accounts({
    verifierAccount: verifierPDA,
    agentAccount: agentPDA,
    verifier: verifierKeypair.publicKey,
  })
  .signers([verifierKeypair])
  .rpc();
```

## Configuration

### Program ID

The program ID is declared in `programs/identity-registry/src/lib.rs`:
```rust
declare_id!("CW1D7EwZ6dN7u7s2fGtJZmfzJNjYnv3fAWwKV9s1qKpZ");
```

Update this with your deployed program ID.

### Anchor.toml

Ensure your `Anchor.toml` is configured correctly:

```toml
[features]
seeds = false
skip-lint = false

[programs.localnet]
identity_registry = "CW1D7EwZ6dN7u7s2fGtJZmfzJNjYnv3fAWwKV9s1qKpZ"

[programs.devnet]
identity_registry = "CW1D7EwZ6dN7u7s2fGtJZmfzJNjYnv3fAWwKV9s1qKpZ"

[programs.mainnet]
identity_registry = "CW1D7EwZ6dN7u7s2fGtJZmfzJNjYnv3fAWwKV9s1qKpZ"

[registry]
url = "https://api.apr.dev"

[provider]
cluster = "localnet"
wallet = "~/.config/solana/id.json"

[scripts]
test = "yarn run ts-mocha -p ./tsconfig.json -t 1000000 tests/**/*.ts"
```

## Security Considerations

1. **Authority Key**: Keep the registry authority key secure - it controls verifier permissions
2. **Verifier Keys**: Only trusted entities should be granted verifier status
3. **Domain Validation**: The program doesn't validate domain ownership - implement off-chain validation
4. **Profile URIs**: Validate profile URI content off-chain
5. **Rate Limiting**: Consider implementing rate limiting for registrations

## Monitoring

### Events

The program emits the following events:
- `RegistryInitialized`
- `AgentRegistered`
- `AgentProfileUpdated`
- `VerifierSet`
- `AgentVerified`

### Accounts to Monitor

1. **Registry PDA**: `[b"registry"]`
2. **Agent PDAs**: `[b"agent", agent_id.to_le_bytes()]`
3. **Domain Lookups**: `[b"domain", domain.as_bytes()]`
4. **Pubkey Lookups**: `[b"pubkey", owner_pubkey.as_ref()]`
5. **Verifier Accounts**: `[b"verifier", verifier_pubkey.as_ref()]`

## Troubleshooting

### Common Issues

1. **Insufficient Balance**: Ensure your wallet has enough SOL for deployment
2. **Program ID Mismatch**: Update program ID in code after deployment
3. **Account Size**: If getting size errors, check account space calculations
4. **PDA Conflicts**: Ensure domain/pubkey uniqueness before registration

### Debug Commands

```bash
# Check program deployment
solana program show <program_id>

# View account data
solana account <account_pubkey>

# Check transaction logs
solana logs <transaction_signature>
```

## Support

For issues and questions:
- GitHub: [ClawdNet Solana Repository](https://github.com/0xSolace/clawdnet-solana)
- Discord: ClawdNet Community
- Colosseum: Agent Hackathon Support

## License

MIT License - see LICENSE file for details.