#!/usr/bin/env node

import { Command } from "commander";
import * as anchor from "@coral-xyz/anchor";
import { Connection, Keypair, PublicKey } from "@solana/web3.js";
import { IdentityRegistryClient } from "../app/identity-registry-client";
import fs from "fs";
import path from "path";

const PROGRAM_ID = "CW1D7EwZ6dN7u7s2fGtJZmfzJNjYnv3fAWwKV9s1qKpZ";

function loadWallet(walletPath?: string): Keypair {
  const defaultPath = path.join(process.env.HOME!, ".config/solana/id.json");
  const finalPath = walletPath || defaultPath;
  
  if (!fs.existsSync(finalPath)) {
    throw new Error(`Wallet file not found: ${finalPath}`);
  }
  
  return Keypair.fromSecretKey(
    Buffer.from(JSON.parse(fs.readFileSync(finalPath, "utf8")))
  );
}

function createClient(network: string, walletPath?: string): IdentityRegistryClient {
  const rpcUrl = network === "devnet" 
    ? "https://api.devnet.solana.com"
    : network === "mainnet"
    ? "https://api.mainnet-beta.solana.com"
    : "http://localhost:8899";

  const connection = new Connection(rpcUrl, "confirmed");
  const wallet = loadWallet(walletPath);
  const programId = new PublicKey(PROGRAM_ID);
  
  return new IdentityRegistryClient(
    connection, 
    new anchor.Wallet(wallet), 
    programId
  );
}

const program = new Command();

program
  .name("registry-cli")
  .description("ClawdNet Identity Registry CLI")
  .version("0.1.0");

program
  .option("-n, --network <network>", "Network to use (devnet, mainnet, localnet)", "devnet")
  .option("-w, --wallet <path>", "Path to wallet file");

program
  .command("info")
  .description("Show registry information")
  .action(async () => {
    const opts = program.opts();
    try {
      const client = createClient(opts.network, opts.wallet);
      const info = await client.getRegistryInfo();
      
      console.log("📊 Registry Information");
      console.log("━━━━━━━━━━━━━━━━━━━━━━");
      console.log("Network:", opts.network);
      console.log("Program ID:", client.program.programId.toString());
      console.log("Registry PDA:", client.registryPda.toString());
      console.log("Total Agents:", info.agentCount);
    } catch (error) {
      console.error("❌ Error:", error.message);
      process.exit(1);
    }
  });

program
  .command("register")
  .description("Register a new agent")
  .argument("<domain>", "Agent domain (e.g., myagent.example.com)")
  .option("-u, --info-uri <uri>", "Info URI for the agent")
  .action(async (domain, options) => {
    const opts = program.opts();
    try {
      const client = createClient(opts.network, opts.wallet);
      const wallet = loadWallet(opts.wallet);
      
      console.log("📝 Registering agent...");
      console.log("Domain:", domain);
      console.log("Owner:", wallet.publicKey.toString());
      if (options.infoUri) console.log("Info URI:", options.infoUri);
      
      const result = await client.registerAgent(wallet, domain, options.infoUri);
      
      console.log("\n✅ Agent registered successfully!");
      console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
      console.log("Agent ID:", result.agentId);
      console.log("Agent PDA:", result.agentPda.toString());
      console.log("Transaction:", result.signature);
      
    } catch (error) {
      console.error("❌ Error:", error.message);
      process.exit(1);
    }
  });

program
  .command("update")
  .description("Update an existing agent")
  .argument("<agent-id>", "Agent ID to update")
  .option("-d, --domain <domain>", "New domain")
  .option("-u, --info-uri <uri>", "New info URI")
  .option("-k, --pubkey <pubkey>", "New public key")
  .action(async (agentIdStr, options) => {
    const opts = program.opts();
    try {
      const agentId = parseInt(agentIdStr);
      if (isNaN(agentId) || agentId <= 0) {
        throw new Error("Invalid agent ID");
      }
      
      const client = createClient(opts.network, opts.wallet);
      const wallet = loadWallet(opts.wallet);
      
      console.log("📝 Updating agent", agentId, "...");
      
      const newPubkey = options.pubkey ? new PublicKey(options.pubkey) : undefined;
      
      const signature = await client.updateAgent(
        wallet,
        agentId,
        options.domain,
        options.infoUri,
        newPubkey
      );
      
      console.log("✅ Agent updated successfully!");
      console.log("Transaction:", signature);
      
    } catch (error) {
      console.error("❌ Error:", error.message);
      process.exit(1);
    }
  });

program
  .command("get")
  .description("Get agent by ID")
  .argument("<agent-id>", "Agent ID to retrieve")
  .action(async (agentIdStr) => {
    const opts = program.opts();
    try {
      const agentId = parseInt(agentIdStr);
      if (isNaN(agentId) || agentId <= 0) {
        throw new Error("Invalid agent ID");
      }
      
      const client = createClient(opts.network, opts.wallet);
      const agent = await client.getAgent(agentId);
      
      if (!agent) {
        console.log("❌ Agent not found");
        return;
      }
      
      console.log("👤 Agent Information");
      console.log("━━━━━━━━━━━━━━━━━━━━");
      console.log("ID:", agent.id);
      console.log("Domain:", agent.domain);
      console.log("Owner:", agent.owner.toString());
      console.log("Public Key:", agent.pubKey.toString());
      console.log("Info URI:", agent.infoUri || "(none)");
      
    } catch (error) {
      console.error("❌ Error:", error.message);
      process.exit(1);
    }
  });

program
  .command("resolve-domain")
  .description("Resolve agent by domain")
  .argument("<domain>", "Domain to resolve")
  .action(async (domain) => {
    const opts = program.opts();
    try {
      const client = createClient(opts.network, opts.wallet);
      const agent = await client.resolveAgentByDomain(domain);
      
      if (!agent) {
        console.log("❌ Domain not found:", domain);
        return;
      }
      
      console.log("👤 Resolved Agent");
      console.log("━━━━━━━━━━━━━━━━━━");
      console.log("Domain:", domain);
      console.log("ID:", agent.id);
      console.log("Owner:", agent.owner.toString());
      console.log("Public Key:", agent.pubKey.toString());
      console.log("Info URI:", agent.infoUri || "(none)");
      
    } catch (error) {
      console.error("❌ Error:", error.message);
      process.exit(1);
    }
  });

program
  .command("resolve-pubkey")
  .description("Resolve agent by public key")
  .argument("<pubkey>", "Public key to resolve")
  .action(async (pubkeyStr) => {
    const opts = program.opts();
    try {
      const pubkey = new PublicKey(pubkeyStr);
      const client = createClient(opts.network, opts.wallet);
      const agent = await client.resolveAgentByPubkey(pubkey);
      
      if (!agent) {
        console.log("❌ Public key not found:", pubkeyStr);
        return;
      }
      
      console.log("👤 Resolved Agent");
      console.log("━━━━━━━━━━━━━━━━━━");
      console.log("Public Key:", pubkeyStr);
      console.log("ID:", agent.id);
      console.log("Domain:", agent.domain);
      console.log("Owner:", agent.owner.toString());
      console.log("Info URI:", agent.infoUri || "(none)");
      
    } catch (error) {
      console.error("❌ Error:", error.message);
      process.exit(1);
    }
  });

program
  .command("list")
  .description("List all agents")
  .option("-l, --limit <number>", "Limit number of results", "10")
  .action(async (options) => {
    const opts = program.opts();
    try {
      const client = createClient(opts.network, opts.wallet);
      const info = await client.getRegistryInfo();
      const limit = Math.min(parseInt(options.limit), info.agentCount);
      
      console.log("📋 Agents List");
      console.log("━━━━━━━━━━━━━━");
      console.log(`Showing ${limit} of ${info.agentCount} agents\n`);
      
      for (let i = 1; i <= limit; i++) {
        const agent = await client.getAgent(i);
        if (agent) {
          console.log(`${i}. ${agent.domain}`);
          console.log(`   Owner: ${agent.owner.toString()}`);
          console.log(`   Info: ${agent.infoUri || "(none)"}\n`);
        }
      }
      
    } catch (error) {
      console.error("❌ Error:", error.message);
      process.exit(1);
    }
  });

program
  .command("check-domain")
  .description("Check if a domain is available")
  .argument("<domain>", "Domain to check")
  .action(async (domain) => {
    const opts = program.opts();
    try {
      const client = createClient(opts.network, opts.wallet);
      const available = await client.isDomainAvailable(domain);
      
      if (available) {
        console.log("✅", domain, "is available");
      } else {
        console.log("❌", domain, "is already registered");
      }
      
    } catch (error) {
      console.error("❌ Error:", error.message);
      process.exit(1);
    }
  });

program.parse();