# ClawdNet Solana

ClawdNet Identity Registry ported to Solana for the Colosseum Agent Hackathon.

## Overview

This Anchor program implements an on-chain agent identity registry on Solana with enhanced features:

- **Agent Registration**: Unique agents with domains and profile URIs
- **Profile Management**: Owner-only profile updates  
- **Verification System**: Authorized verifiers can verify agent identities
- **Lookup System**: Domain and pubkey-based agent resolution
- **Authority Control**: Registry authority manages verifier permissions

## Architecture

The program uses Program Derived Addresses (PDAs) for deterministic account generation:

- **Registry PDA**: `[b"registry"]` - Global state
- **Agent PDA**: `[b"agent", agent_id.to_le_bytes()]` - Individual agent data
- **Domain Lookup**: `[b"domain", domain.as_bytes()]` - Domain → Agent ID
- **Pubkey Lookup**: `[b"pubkey", owner_pubkey.as_ref()]` - Pubkey → Agent ID  
- **Verifier Account**: `[b"verifier", verifier_pubkey.as_ref()]` - Verifier permissions

## Quick Start

1. **Install dependencies**:
```bash
npm install -g @coral-xyz/anchor-cli
yarn install
```

2. **Build the program**:
```bash
anchor build
```

3. **Run tests**:
```bash
anchor test
```

4. **Deploy** (see [SOLANA.md](./SOLANA.md) for detailed instructions):
```bash
anchor deploy
```

## Key Features

### Enhanced from Base Version

The Solana port includes several enhancements over the original Base contract:

1. **Verification System**: Authorized verifiers can mark agents as verified
2. **Profile Management**: Dedicated profile URI updates separate from registration
3. **Authority Control**: Registry authority can enable/disable verifiers
4. **Event Emissions**: Comprehensive event logging for all actions
5. **Security**: Owner-only updates, verifier-only verification

### Core Functions

- `initialize(authority)` - Initialize registry with authority
- `new_agent(domain, profile_uri)` - Register new agent
- `update_profile(new_profile_uri)` - Update agent profile (owner only)
- `set_verifier(verifier, enabled)` - Enable/disable verifiers (authority only)
- `verify_agent(agent_id)` - Verify agent (verifiers only)

## Testing

Comprehensive test suite covers:

- ✅ Registry initialization
- ✅ Agent registration and lookups
- ✅ Profile updates (with ownership checks)
- ✅ Verifier system (authorization and verification)
- ✅ Error cases (unauthorized access, invalid inputs)
- ✅ Edge cases (duplicate domains, long URIs)

## Deployment

See [SOLANA.md](./SOLANA.md) for complete deployment instructions for localnet, devnet, and mainnet.

## Security

- **Ownership Verification**: Only agent owners can update profiles
- **Verifier Authorization**: Only enabled verifiers can verify agents
- **Authority Control**: Only registry authority can manage verifiers
- **Input Validation**: Domain and URI length limits enforced
- **Account Verification**: All operations verify account ownership/permissions

## Hackathon Submission

This implementation demonstrates:

1. **Solana Native Design**: Uses PDAs, proper account management, and Anchor framework
2. **Enhanced Functionality**: Adds verification system not in original Base contract
3. **Production Ready**: Comprehensive testing, documentation, and security measures
4. **Agent-Focused**: Specifically designed for AI agent identity management

Built for the Colosseum Agent Hackathon - showcasing agent identity infrastructure on Solana.

## License

MIT