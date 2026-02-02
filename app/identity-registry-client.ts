import * as anchor from "@coral-xyz/anchor";
import { Program, AnchorProvider, BN } from "@coral-xyz/anchor";
import { Connection, PublicKey, Keypair, SystemProgram, Transaction } from "@solana/web3.js";
import { IdentityRegistry } from "../target/types/identity_registry";

export interface AgentInfo {
  id: number;
  owner: PublicKey;
  domain: string;
  infoUri: string;
  pubKey: PublicKey;
}

export interface RegistryInfo {
  agentCount: number;
}

export class IdentityRegistryClient {
  private program: Program<IdentityRegistry>;
  private provider: AnchorProvider;
  public registryPda: PublicKey;
  public registryBump: number;

  constructor(
    connection: Connection,
    wallet: any,
    programId: PublicKey
  ) {
    this.provider = new AnchorProvider(connection, wallet, {});
    anchor.setProvider(this.provider);
    this.program = new Program<IdentityRegistry>(
      require("../target/idl/identity_registry.json"),
      programId,
      this.provider
    );

    [this.registryPda, this.registryBump] = PublicKey.findProgramAddressSync(
      [Buffer.from("registry")],
      this.program.programId
    );
  }

  /**
   * Initialize the registry (one-time setup)
   */
  async initialize(authority: Keypair): Promise<string> {
    const tx = await this.program.methods
      .initialize()
      .accountsPartial({
        registry: this.registryPda,
        authority: authority.publicKey,
        systemProgram: SystemProgram.programId,
      })
      .signers([authority])
      .rpc();

    return tx;
  }

  /**
   * Register a new agent
   */
  async registerAgent(
    owner: Keypair,
    domain: string,
    infoUri?: string
  ): Promise<{ signature: string; agentId: number; agentPda: PublicKey }> {
    // Get current agent count to calculate next ID
    const registry = await this.getRegistryInfo();
    const nextAgentId = registry.agentCount + 1;

    // Find PDAs
    const [agentPda] = PublicKey.findProgramAddressSync(
      [Buffer.from("agent"), new BN(nextAgentId).toArrayLike(Buffer, "le", 8)],
      this.program.programId
    );

    const [domainLookupPda] = PublicKey.findProgramAddressSync(
      [Buffer.from("domain"), Buffer.from(domain)],
      this.program.programId
    );

    const [pubkeyLookupPda] = PublicKey.findProgramAddressSync(
      [Buffer.from("pubkey"), owner.publicKey.toBuffer()],
      this.program.programId
    );

    const signature = await this.program.methods
      .newAgent(domain, infoUri || null)
      .accountsPartial({
        registry: this.registryPda,
        agentAccount: agentPda,
        domainLookup: domainLookupPda,
        pubkeyLookup: pubkeyLookupPda,
        owner: owner.publicKey,
        systemProgram: SystemProgram.programId,
      })
      .signers([owner])
      .rpc();

    return {
      signature,
      agentId: nextAgentId,
      agentPda,
    };
  }

  /**
   * Update an existing agent
   */
  async updateAgent(
    owner: Keypair,
    agentId: number,
    newDomain?: string,
    newInfoUri?: string,
    newPubKey?: PublicKey
  ): Promise<string> {
    const [agentPda] = PublicKey.findProgramAddressSync(
      [Buffer.from("agent"), new BN(agentId).toArrayLike(Buffer, "le", 8)],
      this.program.programId
    );

    const signature = await this.program.methods
      .updateAgent(newDomain || null, newInfoUri || null, newPubKey || null)
      .accountsPartial({
        agentAccount: agentPda,
        owner: owner.publicKey,
      })
      .signers([owner])
      .rpc();

    return signature;
  }

  /**
   * Get agent by ID
   */
  async getAgent(agentId: number): Promise<AgentInfo | null> {
    try {
      const [agentPda] = PublicKey.findProgramAddressSync(
        [Buffer.from("agent"), new BN(agentId).toArrayLike(Buffer, "le", 8)],
        this.program.programId
      );

      const agent = await this.program.account.agent.fetch(agentPda);
      return {
        id: agent.id.toNumber(),
        owner: agent.owner,
        domain: agent.domain,
        infoUri: agent.infoUri,
        pubKey: agent.pubKey,
      };
    } catch (error) {
      return null;
    }
  }

  /**
   * Resolve agent by domain
   */
  async resolveAgentByDomain(domain: string): Promise<AgentInfo | null> {
    try {
      const [domainLookupPda] = PublicKey.findProgramAddressSync(
        [Buffer.from("domain"), Buffer.from(domain)],
        this.program.programId
      );

      const domainLookup = await this.program.account.domainLookup.fetch(domainLookupPda);
      return this.getAgent(domainLookup.agentId.toNumber());
    } catch (error) {
      return null;
    }
  }

  /**
   * Resolve agent by public key
   */
  async resolveAgentByPubkey(pubkey: PublicKey): Promise<AgentInfo | null> {
    try {
      const [pubkeyLookupPda] = PublicKey.findProgramAddressSync(
        [Buffer.from("pubkey"), pubkey.toBuffer()],
        this.program.programId
      );

      const pubkeyLookup = await this.program.account.pubkeyLookup.fetch(pubkeyLookupPda);
      return this.getAgent(pubkeyLookup.agentId.toNumber());
    } catch (error) {
      return null;
    }
  }

  /**
   * Get registry information
   */
  async getRegistryInfo(): Promise<RegistryInfo> {
    const registry = await this.program.account.registry.fetch(this.registryPda);
    return {
      agentCount: registry.agentCount.toNumber(),
    };
  }

  /**
   * Get all agents (use with caution on large datasets)
   */
  async getAllAgents(): Promise<AgentInfo[]> {
    const registryInfo = await this.getRegistryInfo();
    const agents: AgentInfo[] = [];

    for (let i = 1; i <= registryInfo.agentCount; i++) {
      const agent = await this.getAgent(i);
      if (agent) {
        agents.push(agent);
      }
    }

    return agents;
  }

  /**
   * Check if domain is available
   */
  async isDomainAvailable(domain: string): Promise<boolean> {
    const agent = await this.resolveAgentByDomain(domain);
    return agent === null;
  }

  /**
   * Check if public key is available
   */
  async isPubkeyAvailable(pubkey: PublicKey): Promise<boolean> {
    const agent = await this.resolveAgentByPubkey(pubkey);
    return agent === null;
  }

  /**
   * Helper to get agent PDA for a given ID
   */
  getAgentPda(agentId: number): [PublicKey, number] {
    return PublicKey.findProgramAddressSync(
      [Buffer.from("agent"), new BN(agentId).toArrayLike(Buffer, "le", 8)],
      this.program.programId
    );
  }

  /**
   * Helper to get domain lookup PDA
   */
  getDomainLookupPda(domain: string): [PublicKey, number] {
    return PublicKey.findProgramAddressSync(
      [Buffer.from("domain"), Buffer.from(domain)],
      this.program.programId
    );
  }

  /**
   * Helper to get pubkey lookup PDA
   */
  getPubkeyLookupPda(pubkey: PublicKey): [PublicKey, number] {
    return PublicKey.findProgramAddressSync(
      [Buffer.from("pubkey"), pubkey.toBuffer()],
      this.program.programId
    );
  }
}

// Export types for external use
export { IdentityRegistry } from "../target/types/identity_registry";