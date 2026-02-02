/**
 * Basic usage example for ClawdNet Identity Registry
 * 
 * This example shows how to:
 * 1. Connect to the registry
 * 2. Register a new agent
 * 3. Resolve the agent by domain
 * 4. Update agent information
 */

import { Connection, Keypair, PublicKey } from "@solana/web3.js";
import { IdentityRegistryClient } from "../app/identity-registry-client";
import * as anchor from "@coral-xyz/anchor";

async function basicUsageExample() {
  console.log("🚀 ClawdNet Identity Registry - Basic Usage Example\n");

  // 1. Setup connection and wallet
  const connection = new Connection("https://api.devnet.solana.com", "confirmed");
  const wallet = Keypair.generate(); // In real usage, load your existing wallet
  const programId = new PublicKey("CW1D7EwZ6dN7u7s2fGtJZmfzJNjYnv3fAWwKV9s1qKpZ");

  // Airdrop some SOL for testing (devnet only)
  console.log("💰 Requesting airdrop...");
  const airdropSig = await connection.requestAirdrop(
    wallet.publicKey, 
    2 * anchor.web3.LAMPORTS_PER_SOL
  );
  await connection.confirmTransaction(airdropSig);
  
  const balance = await connection.getBalance(wallet.publicKey);
  console.log(`   Balance: ${balance / anchor.web3.LAMPORTS_PER_SOL} SOL\n`);

  // 2. Create registry client
  console.log("🔗 Connecting to registry...");
  const anchorWallet = new anchor.Wallet(wallet);
  const client = new IdentityRegistryClient(connection, anchorWallet, programId);
  
  try {
    const registryInfo = await client.getRegistryInfo();
    console.log(`   Registry initialized with ${registryInfo.agentCount} agents\n`);
  } catch (error) {
    console.log("   Registry not yet initialized. Contact admin.\n");
    return;
  }

  // 3. Register a new agent
  console.log("📝 Registering new agent...");
  const domain = `agent-${Date.now()}.example.com`;
  const infoUri = "https://example.com/my-agent";
  
  console.log(`   Domain: ${domain}`);
  console.log(`   Owner: ${wallet.publicKey.toString()}`);
  console.log(`   Info URI: ${infoUri}`);

  try {
    const result = await client.registerAgent(wallet, domain, infoUri);
    
    console.log("✅ Agent registered successfully!");
    console.log(`   Agent ID: ${result.agentId}`);
    console.log(`   Transaction: ${result.signature}\n`);

    // 4. Verify registration by resolving the agent
    console.log("🔍 Resolving agent by domain...");
    const agent = await client.resolveAgentByDomain(domain);
    
    if (agent) {
      console.log("✅ Agent resolved successfully!");
      console.log(`   ID: ${agent.id}`);
      console.log(`   Domain: ${agent.domain}`);
      console.log(`   Owner: ${agent.owner.toString()}`);
      console.log(`   Public Key: ${agent.pubKey.toString()}`);
      console.log(`   Info URI: ${agent.infoUri}\n`);
    } else {
      console.log("❌ Agent resolution failed\n");
    }

    // 5. Update agent information
    console.log("🔄 Updating agent information...");
    const newInfoUri = "https://example.com/my-updated-agent";
    
    const updateSig = await client.updateAgent(
      wallet,
      result.agentId,
      undefined, // don't change domain
      newInfoUri, // update info URI
      undefined   // don't change public key
    );
    
    console.log("✅ Agent updated successfully!");
    console.log(`   Transaction: ${updateSig}\n`);

    // 6. Verify the update
    console.log("🔍 Verifying update...");
    const updatedAgent = await client.getAgent(result.agentId);
    
    if (updatedAgent && updatedAgent.infoUri === newInfoUri) {
      console.log("✅ Update verified!");
      console.log(`   New Info URI: ${updatedAgent.infoUri}\n`);
    } else {
      console.log("❌ Update verification failed\n");
    }

    // 7. Demonstrate other resolution methods
    console.log("🔍 Testing other resolution methods...");
    
    // Resolve by public key
    const agentByPubkey = await client.resolveAgentByPubkey(wallet.publicKey);
    if (agentByPubkey) {
      console.log(`✅ Resolved by public key: ${agentByPubkey.domain}`);
    }
    
    // Check domain availability
    const isAvailable = await client.isDomainAvailable("nonexistent.example.com");
    console.log(`✅ Domain "nonexistent.example.com" available: ${isAvailable}`);
    
    const isUnavailable = await client.isDomainAvailable(domain);
    console.log(`✅ Domain "${domain}" available: ${isUnavailable}\n`);

    // 8. Show registry stats
    const finalRegistryInfo = await client.getRegistryInfo();
    console.log("📊 Final registry stats:");
    console.log(`   Total agents: ${finalRegistryInfo.agentCount}`);
    
    console.log("\n🎉 Example completed successfully!");

  } catch (error) {
    console.error("❌ Error during example:", error);
    
    if (error.toString().includes("already in use")) {
      console.log("💡 This likely means the domain or public key is already registered.");
      console.log("   Try running the example again to generate a new domain.");
    }
  }
}

// Run the example
if (require.main === module) {
  basicUsageExample().catch(console.error);
}

export { basicUsageExample };