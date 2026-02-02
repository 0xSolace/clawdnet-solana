# Migration Guide: Ethereum to Solana

This guide helps developers familiar with the Ethereum ERC-8004 IdentityRegistry contract understand the differences and similarities in the Solana implementation.

## Key Differences

### Account Model

**Ethereum (Storage)**
```solidity
mapping(uint256 agentId => Agent) private _agentById;
mapping(string agentDomain => uint256 agentId) private _agentIdByDomain;
mapping(address agentAddress => uint256 agentId) private _agentIdByAddress;
```

**Solana (Accounts)**
```rust
// Separate account for each agent (PDA)
#[account]
pub struct Agent {
    pub id: u64,
    pub owner: Pubkey,
    pub domain: String,
    pub info_uri: String,
    pub pub_key: Pubkey,
}

// Separate lookup accounts (PDAs)
#[account]
pub struct DomainLookup { pub agent_id: u64 }

#[account] 
pub struct PubkeyLookup { pub agent_id: u64 }
```

### Function Signatures

| Ethereum | Solana |
|----------|--------|
| `newAgent(string domain, address addr)` | `newAgent(domain: String, infoUri: Option<String>)` |
| `updateAgent(uint256 id, string domain, address addr)` | `updateAgent(agentId: u64, newDomain: Option<String>, newInfoUri: Option<String>, newPubKey: Option<Pubkey>)` |
| `getAgent(uint256 id) → (id, domain, addr)` | `getAgent(agentId: u64) → AgentInfo` |
| `resolveAgentByDomain(string) → (id, domain, addr)` | `resolveAgentByDomain(domain: String) → Option<AgentInfo>` |
| `resolveAgentByAddress(address) → (id, domain, addr)` | `resolveAgentByPubkey(pubkey: Pubkey) → Option<AgentInfo>` |

## Enhanced Features in Solana Version

### 1. Enhanced Agent Structure

**Added Fields:**
- `info_uri`: Optional URI for rich metadata (like JSON schemas, OpenClaw profiles)
- Separate `pub_key` field (can differ from `owner` for delegation scenarios)

### 2. Improved Type Safety

**Ethereum:**
```solidity
function getAgent(uint256 agentId) external view 
    returns (uint256 agentId_, string memory agentDomain_, address agentAddress_);
// Returns (0, "", address(0)) for not found
```

**Solana:**
```rust
async fn getAgent(agentId: u64) -> Option<AgentInfo>
// Returns None for not found - explicit null safety
```

### 3. Better Error Handling

**Ethereum:**
```solidity
error AgentNotFound(uint256 agentId);
error DomainAlreadyRegistered(string domain);
```

**Solana:**
```rust
#[error_code]
pub enum IdentityRegistryError {
    #[msg("Agent not found")]
    AgentNotFound,
    #[msg("Domain already registered")]  
    DomainAlreadyRegistered,
    // + more specific error types
}
```

## Migration Checklist

### For dApp Developers

- [ ] Replace Web3.js/Ethers.js with Solana Web3.js
- [ ] Update wallet integration (MetaMask → Phantom/Solflare)
- [ ] Replace contract calls with Anchor program calls
- [ ] Handle account creation fees (rent)
- [ ] Update error handling for Anchor errors

### For Backend Services

- [ ] Update RPC endpoints (Infura/Alchemy → Solana RPC)
- [ ] Replace event listening with Solana program logs
- [ ] Update database schemas for Solana addresses (base58 vs hex)
- [ ] Handle account rent and storage differently

### For Agent Developers

- [ ] Update identity verification to use Solana signatures
- [ ] Replace ENS-style resolution with Solana registry calls
- [ ] Update agent metadata to use `info_uri` field
- [ ] Consider delegation scenarios with separate `pub_key`

## Code Examples

### Ethereum to Solana Translation

**Ethereum (JavaScript):**
```javascript
// Get agent
const agent = await contract.getAgent(agentId);
if (agent.agentId_ == 0) {
  console.log("Agent not found");
} else {
  console.log("Domain:", agent.agentDomain_);
}

// Register agent  
const tx = await contract.newAgent("mydomain.com", walletAddress);
```

**Solana (TypeScript):**
```typescript
// Get agent
const agent = await client.getAgent(agentId);
if (!agent) {
  console.log("Agent not found");
} else {
  console.log("Domain:", agent.domain);
}

// Register agent
const result = await client.registerAgent(
  wallet, 
  "mydomain.com", 
  "https://myagent.com/metadata"
);
```

## Performance Considerations

### Ethereum
- Gas costs scale with computation
- State reads are "free" but limited
- Single transaction updates global state

### Solana  
- Fixed transaction fees (~0.000005 SOL)
- Account rent for storage (refundable)
- Parallel transaction processing
- Each agent gets own account (better parallelism)

## Best Practices

### Account Management
```typescript
// Always check account existence before operations
const agent = await client.getAgent(agentId);
if (!agent) {
  throw new Error("Agent not found");
}
```

### Error Handling
```typescript
try {
  await client.registerAgent(wallet, domain);
} catch (error) {
  if (error.toString().includes("DomainAlreadyRegistered")) {
    // Handle duplicate domain
  } else if (error.toString().includes("InvalidDomain")) {
    // Handle invalid domain format
  }
}
```

### PDA Management
```typescript
// Use client helpers for PDA calculation
const [agentPda] = client.getAgentPda(agentId);
const [domainPda] = client.getDomainLookupPda(domain);
```

## Deployment Differences

### Ethereum
```bash
# Deploy contract
npx hardhat deploy --network mainnet

# Verify on Etherscan
npx hardhat verify --network mainnet <address>
```

### Solana
```bash
# Deploy program
anchor deploy --provider.cluster mainnet

# Initialize registry (separate step)
npm run deploy mainnet
```

## Network Mapping

| Ethereum | Solana |
|----------|---------|
| Mainnet | Mainnet-beta |
| Goerli/Sepolia | Devnet |
| Local/Ganache | Localnet |

## Ecosystem Differences

### Ethereum Ecosystem
- ENS for domains
- IPFS for metadata
- MetaMask for wallets
- Etherscan for exploration

### Solana Ecosystem  
- Solana Name Service (SNS) for domains
- Arweave for metadata
- Phantom/Solflare for wallets
- Solscan/SolanaFM for exploration

This migration guide should help you transition from the Ethereum implementation to Solana while leveraging the enhanced features and performance benefits of the Solana blockchain.