import * as anchor from "@coral-xyz/anchor";
import { Connection, Keypair, PublicKey } from "@solana/web3.js";
import { IdentityRegistryClient } from "../app/identity-registry-client";
import fs from "fs";
import path from "path";

// Configuration
const NETWORK = process.env.NETWORK || "devnet";
const PROGRAM_ID = "CW1D7EwZ6dN7u7s2fGtJZmfzJNjYnv3fAWwKV9s1qKpZ";

async function deployToDevnet() {
  console.log("🚀 Deploying ClawdNet Identity Registry to", NETWORK);

  // Setup connection
  const connection = new Connection(
    NETWORK === "devnet" 
      ? "https://api.devnet.solana.com" 
      : "http://localhost:8899",
    "confirmed"
  );

  // Load wallet
  const walletPath = process.env.WALLET_PATH || path.join(process.env.HOME!, ".config/solana/id.json");
  const walletKeypair = Keypair.fromSecretKey(
    Buffer.from(JSON.parse(fs.readFileSync(walletPath, "utf8")))
  );

  console.log("📝 Deployer wallet:", walletKeypair.publicKey.toString());

  // Check wallet balance
  const balance = await connection.getBalance(walletKeypair.publicKey);
  console.log("💰 Wallet balance:", balance / anchor.web3.LAMPORTS_PER_SOL, "SOL");

  if (balance < 0.1 * anchor.web3.LAMPORTS_PER_SOL) {
    throw new Error("Insufficient balance. Need at least 0.1 SOL for deployment.");
  }

  // Create client
  const programId = new PublicKey(PROGRAM_ID);
  const wallet = new anchor.Wallet(walletKeypair);
  const client = new IdentityRegistryClient(connection, wallet, programId);

  try {
    // Check if registry is already initialized
    try {
      const registryInfo = await client.getRegistryInfo();
      console.log("✅ Registry already initialized with", registryInfo.agentCount, "agents");
      return;
    } catch (error) {
      // Registry not initialized, proceed with initialization
      console.log("📦 Initializing registry...");
    }

    // Initialize the registry
    const initTx = await client.initialize(walletKeypair);
    console.log("✅ Registry initialized! Transaction:", initTx);

    // Verify initialization
    const registryInfo = await client.getRegistryInfo();
    console.log("📊 Registry initialized with", registryInfo.agentCount, "agents");

    console.log("\n🎉 Deployment complete!");
    console.log("🔗 Program ID:", programId.toString());
    console.log("📍 Registry PDA:", client.registryPda.toString());
    console.log("🌐 Network:", NETWORK);

  } catch (error) {
    console.error("❌ Deployment failed:", error);
    throw error;
  }
}

async function registerTestAgent() {
  console.log("\n🧪 Registering test agent...");

  const connection = new Connection("https://api.devnet.solana.com", "confirmed");
  const walletPath = process.env.WALLET_PATH || path.join(process.env.HOME!, ".config/solana/id.json");
  const walletKeypair = Keypair.fromSecretKey(
    Buffer.from(JSON.parse(fs.readFileSync(walletPath, "utf8")))
  );

  const programId = new PublicKey(PROGRAM_ID);
  const wallet = new anchor.Wallet(walletKeypair);
  const client = new IdentityRegistryClient(connection, wallet, programId);

  try {
    // Register a test agent
    const domain = `test-agent-${Date.now()}.clawdnet.xyz`;
    const infoUri = "https://clawdnet.xyz/agents/test";

    console.log("📝 Registering agent with domain:", domain);

    const result = await client.registerAgent(walletKeypair, domain, infoUri);
    
    console.log("✅ Agent registered!");
    console.log("🆔 Agent ID:", result.agentId);
    console.log("📍 Agent PDA:", result.agentPda.toString());
    console.log("🔗 Transaction:", result.signature);

    // Verify registration by resolving the agent
    const agent = await client.resolveAgentByDomain(domain);
    if (agent) {
      console.log("✅ Agent resolution successful:");
      console.log("   ID:", agent.id);
      console.log("   Domain:", agent.domain);
      console.log("   Owner:", agent.owner.toString());
      console.log("   Info URI:", agent.infoUri);
    }

  } catch (error) {
    console.error("❌ Test agent registration failed:", error);
  }
}

// Main deployment function
async function main() {
  const command = process.argv[2];

  switch (command) {
    case "deploy":
      await deployToDevnet();
      break;
    case "test-agent":
      await registerTestAgent();
      break;
    case "full":
      await deployToDevnet();
      await registerTestAgent();
      break;
    default:
      console.log("Usage: ts-node scripts/deploy.ts [deploy|test-agent|full]");
      console.log("Commands:");
      console.log("  deploy     - Deploy and initialize the registry");
      console.log("  test-agent - Register a test agent");
      console.log("  full       - Deploy and register test agent");
      break;
  }
}

if (require.main === module) {
  main().catch(console.error);
}

export { deployToDevnet, registerTestAgent };