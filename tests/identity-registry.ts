import * as anchor from "@coral-xyz/anchor";
import { Program } from "@coral-xyz/anchor";
import { IdentityRegistry } from "../target/types/identity_registry";
import { PublicKey, Keypair, SystemProgram } from "@solana/web3.js";
import { assert, expect } from "chai";

describe("identity-registry", () => {
  // Configure the client to use the local cluster.
  anchor.setProvider(anchor.AnchorProvider.env());

  const program = anchor.workspace.IdentityRegistry as Program<IdentityRegistry>;
  const provider = anchor.AnchorProvider.env();
  
  // Test keypairs
  let authority: Keypair;
  let user1: Keypair;
  let user2: Keypair;
  let verifier1: Keypair;
  let verifier2: Keypair;
  
  // PDAs
  let registryPda: PublicKey;
  let registryBump: number;

  before(async () => {
    // Create test keypairs
    authority = Keypair.generate();
    user1 = Keypair.generate();
    user2 = Keypair.generate();
    verifier1 = Keypair.generate();
    verifier2 = Keypair.generate();

    // Airdrop SOL to test accounts
    const accounts = [authority, user1, user2, verifier1, verifier2];
    for (const account of accounts) {
      await provider.connection.confirmTransaction(
        await provider.connection.requestAirdrop(account.publicKey, 2 * anchor.web3.LAMPORTS_PER_SOL)
      );
    }

    // Find registry PDA
    [registryPda, registryBump] = PublicKey.findProgramAddressSync(
      [Buffer.from("registry")],
      program.programId
    );
  });

  it("Initializes the registry", async () => {
    await program.methods
      .initialize(authority.publicKey)
      .accountsPartial({
        registry: registryPda,
        payer: authority.publicKey,
        systemProgram: SystemProgram.programId,
      })
      .signers([authority])
      .rpc();

    const registryAccount = await program.account.registry.fetch(registryPda);
    assert.equal(registryAccount.agentCount.toNumber(), 0);
    assert.equal(registryAccount.authority.toString(), authority.publicKey.toString());
    assert.equal(registryAccount.bump, registryBump);
  });

  it("Registers a new agent", async () => {
    const domain = "agent1.example.com";
    const profileUri = "https://example.com/agent1.json";

    // Find PDAs
    const [agentPda] = PublicKey.findProgramAddressSync(
      [Buffer.from("agent"), Buffer.from([1, 0, 0, 0, 0, 0, 0, 0])], // agent ID 1
      program.programId
    );

    const [domainLookupPda] = PublicKey.findProgramAddressSync(
      [Buffer.from("domain"), Buffer.from(domain)],
      program.programId
    );

    const [pubkeyLookupPda] = PublicKey.findProgramAddressSync(
      [Buffer.from("pubkey"), user1.publicKey.toBuffer()],
      program.programId
    );

    await program.methods
      .newAgent(domain, profileUri)
      .accountsPartial({
        registry: registryPda,
        agentAccount: agentPda,
        domainLookup: domainLookupPda,
        pubkeyLookup: pubkeyLookupPda,
        owner: user1.publicKey,
        systemProgram: SystemProgram.programId,
      })
      .signers([user1])
      .rpc();

    // Verify registry was updated
    const registryAccount = await program.account.registry.fetch(registryPda);
    assert.equal(registryAccount.agentCount.toNumber(), 1);

    // Verify agent account
    const agentAccount = await program.account.agent.fetch(agentPda);
    assert.equal(agentAccount.id.toNumber(), 1);
    assert.equal(agentAccount.owner.toString(), user1.publicKey.toString());
    assert.equal(agentAccount.domain, domain);
    assert.equal(agentAccount.profileUri, profileUri);
    assert.equal(agentAccount.verified, false);

    // Verify lookups
    const domainLookup = await program.account.domainLookup.fetch(domainLookupPda);
    assert.equal(domainLookup.agentId.toNumber(), 1);

    const pubkeyLookup = await program.account.pubkeyLookup.fetch(pubkeyLookupPda);
    assert.equal(pubkeyLookup.agentId.toNumber(), 1);
  });

  it("Registers a second agent", async () => {
    const domain = "agent2.example.com";
    const profileUri = "https://example.com/agent2.json";

    // Find PDAs
    const [agentPda] = PublicKey.findProgramAddressSync(
      [Buffer.from("agent"), Buffer.from([2, 0, 0, 0, 0, 0, 0, 0])], // agent ID 2
      program.programId
    );

    const [domainLookupPda] = PublicKey.findProgramAddressSync(
      [Buffer.from("domain"), Buffer.from(domain)],
      program.programId
    );

    const [pubkeyLookupPda] = PublicKey.findProgramAddressSync(
      [Buffer.from("pubkey"), user2.publicKey.toBuffer()],
      program.programId
    );

    await program.methods
      .newAgent(domain, profileUri)
      .accountsPartial({
        registry: registryPda,
        agentAccount: agentPda,
        domainLookup: domainLookupPda,
        pubkeyLookup: pubkeyLookupPda,
        owner: user2.publicKey,
        systemProgram: SystemProgram.programId,
      })
      .signers([user2])
      .rpc();

    // Verify registry was updated
    const registryAccount = await program.account.registry.fetch(registryPda);
    assert.equal(registryAccount.agentCount.toNumber(), 2);

    // Verify agent account
    const agentAccount = await program.account.agent.fetch(agentPda);
    assert.equal(agentAccount.id.toNumber(), 2);
    assert.equal(agentAccount.owner.toString(), user2.publicKey.toString());
    assert.equal(agentAccount.domain, domain);
  });

  it("Updates an agent's profile (owner only)", async () => {
    const newProfileUri = "https://example.com/agent1-updated.json";

    // Find agent PDA
    const [agentPda] = PublicKey.findProgramAddressSync(
      [Buffer.from("agent"), Buffer.from([1, 0, 0, 0, 0, 0, 0, 0])], // agent ID 1
      program.programId
    );

    await program.methods
      .updateProfile(newProfileUri)
      .accountsPartial({
        agentAccount: agentPda,
        owner: user1.publicKey,
      })
      .signers([user1])
      .rpc();

    // Verify update
    const agentAccount = await program.account.agent.fetch(agentPda);
    assert.equal(agentAccount.profileUri, newProfileUri);
  });

  it("Fails when non-owner tries to update profile", async () => {
    // Find agent PDA for user1's agent
    const [agentPda] = PublicKey.findProgramAddressSync(
      [Buffer.from("agent"), Buffer.from([1, 0, 0, 0, 0, 0, 0, 0])], // agent ID 1
      program.programId
    );

    try {
      await program.methods
        .updateProfile("https://hacker.com/malicious.json")
        .accountsPartial({
          agentAccount: agentPda,
          owner: user2.publicKey, // user2 trying to update user1's agent
        })
        .signers([user2])
        .rpc();
      
      assert.fail("Expected transaction to fail");
    } catch (error) {
      expect(error.toString()).to.include("Unauthorized");
    }
  });

  it("Sets a verifier (authority only)", async () => {
    const [verifierPda] = PublicKey.findProgramAddressSync(
      [Buffer.from("verifier"), verifier1.publicKey.toBuffer()],
      program.programId
    );

    await program.methods
      .setVerifier(verifier1.publicKey, true)
      .accountsPartial({
        registry: registryPda,
        verifierAccount: verifierPda,
        authority: authority.publicKey,
        systemProgram: SystemProgram.programId,
      })
      .signers([authority])
      .rpc();

    // Verify verifier account
    const verifierAccount = await program.account.verifierAccount.fetch(verifierPda);
    assert.equal(verifierAccount.verifier.toString(), verifier1.publicKey.toString());
    assert.equal(verifierAccount.enabled, true);
  });

  it("Fails when non-authority tries to set verifier", async () => {
    const [verifierPda] = PublicKey.findProgramAddressSync(
      [Buffer.from("verifier"), verifier2.publicKey.toBuffer()],
      program.programId
    );

    try {
      await program.methods
        .setVerifier(verifier2.publicKey, true)
        .accountsPartial({
          registry: registryPda,
          verifierAccount: verifierPda,
          authority: user1.publicKey, // user1 is not authority
          systemProgram: SystemProgram.programId,
        })
        .signers([user1])
        .rpc();
      
      assert.fail("Expected transaction to fail");
    } catch (error) {
      expect(error.toString()).to.include("Unauthorized");
    }
  });

  it("Verifies an agent (verifier only)", async () => {
    const agentId = 1;
    
    const [agentPda] = PublicKey.findProgramAddressSync(
      [Buffer.from("agent"), Buffer.from([1, 0, 0, 0, 0, 0, 0, 0])],
      program.programId
    );

    const [verifierPda] = PublicKey.findProgramAddressSync(
      [Buffer.from("verifier"), verifier1.publicKey.toBuffer()],
      program.programId
    );

    await program.methods
      .verifyAgent(new anchor.BN(agentId))
      .accountsPartial({
        verifierAccount: verifierPda,
        agentAccount: agentPda,
        verifier: verifier1.publicKey,
      })
      .signers([verifier1])
      .rpc();

    // Verify agent is now verified
    const agentAccount = await program.account.agent.fetch(agentPda);
    assert.equal(agentAccount.verified, true);
  });

  it("Fails when disabled verifier tries to verify agent", async () => {
    // First disable the verifier
    const [verifierPda] = PublicKey.findProgramAddressSync(
      [Buffer.from("verifier"), verifier1.publicKey.toBuffer()],
      program.programId
    );

    await program.methods
      .setVerifier(verifier1.publicKey, false)
      .accountsPartial({
        registry: registryPda,
        verifierAccount: verifierPda,
        authority: authority.publicKey,
        systemProgram: SystemProgram.programId,
      })
      .signers([authority])
      .rpc();

    // Try to verify with disabled verifier
    const agentId = 2;
    const [agentPda] = PublicKey.findProgramAddressSync(
      [Buffer.from("agent"), Buffer.from([2, 0, 0, 0, 0, 0, 0, 0])],
      program.programId
    );

    try {
      await program.methods
        .verifyAgent(new anchor.BN(agentId))
        .accountsPartial({
          verifierAccount: verifierPda,
          agentAccount: agentPda,
          verifier: verifier1.publicKey,
        })
        .signers([verifier1])
        .rpc();
      
      assert.fail("Expected transaction to fail");
    } catch (error) {
      expect(error.toString()).to.include("VerifierNotEnabled");
    }
  });

  it("Fails when non-verifier tries to verify agent", async () => {
    const agentId = 2;
    
    const [agentPda] = PublicKey.findProgramAddressSync(
      [Buffer.from("agent"), Buffer.from([2, 0, 0, 0, 0, 0, 0, 0])],
      program.programId
    );

    // Try to create verifier PDA for user1 (who is not a verifier)
    const [fakeVerifierPda] = PublicKey.findProgramAddressSync(
      [Buffer.from("verifier"), user1.publicKey.toBuffer()],
      program.programId
    );

    try {
      await program.methods
        .verifyAgent(new anchor.BN(agentId))
        .accountsPartial({
          verifierAccount: fakeVerifierPda,
          agentAccount: agentPda,
          verifier: user1.publicKey,
        })
        .signers([user1])
        .rpc();
      
      assert.fail("Expected transaction to fail");
    } catch (error) {
      // Will fail because the verifier account doesn't exist
      expect(error.toString()).to.include("AccountNotInitialized");
    }
  });

  it("Fails to register duplicate domain", async () => {
    const duplicateDomain = "agent1.example.com"; // Same as first agent

    // Find PDAs
    const [agentPda] = PublicKey.findProgramAddressSync(
      [Buffer.from("agent"), Buffer.from([3, 0, 0, 0, 0, 0, 0, 0])], // agent ID 3
      program.programId
    );

    const [domainLookupPda] = PublicKey.findProgramAddressSync(
      [Buffer.from("domain"), Buffer.from(duplicateDomain)],
      program.programId
    );

    const [pubkeyLookupPda] = PublicKey.findProgramAddressSync(
      [Buffer.from("pubkey"), authority.publicKey.toBuffer()],
      program.programId
    );

    try {
      await program.methods
        .newAgent(duplicateDomain, null)
        .accountsPartial({
          registry: registryPda,
          agentAccount: agentPda,
          domainLookup: domainLookupPda,
          pubkeyLookup: pubkeyLookupPda,
          owner: authority.publicKey,
          systemProgram: SystemProgram.programId,
        })
        .signers([authority])
        .rpc();
      
      assert.fail("Expected transaction to fail");
    } catch (error) {
      // In Anchor, attempting to initialize an existing account will fail
      expect(error.toString()).to.include("already in use");
    }
  });

  it("Fails with empty domain", async () => {
    const emptyDomain = "";

    // Find PDAs
    const [agentPda] = PublicKey.findProgramAddressSync(
      [Buffer.from("agent"), Buffer.from([3, 0, 0, 0, 0, 0, 0, 0])], // agent ID 3
      program.programId
    );

    const [domainLookupPda] = PublicKey.findProgramAddressSync(
      [Buffer.from("domain"), Buffer.from(emptyDomain)],
      program.programId
    );

    const [pubkeyLookupPda] = PublicKey.findProgramAddressSync(
      [Buffer.from("pubkey"), authority.publicKey.toBuffer()],
      program.programId
    );

    try {
      await program.methods
        .newAgent(emptyDomain, null)
        .accountsPartial({
          registry: registryPda,
          agentAccount: agentPda,
          domainLookup: domainLookupPda,
          pubkeyLookup: pubkeyLookupPda,
          owner: authority.publicKey,
          systemProgram: SystemProgram.programId,
        })
        .signers([authority])
        .rpc();
      
      assert.fail("Expected transaction to fail");
    } catch (error) {
      expect(error.toString()).to.include("InvalidDomain");
    }
  });

  it("Fails with too long profile URI", async () => {
    const domain = "agent3.example.com";
    const longUri = "x".repeat(600); // Exceeds MAX_INFO_URI_LENGTH (512)

    // Find PDAs
    const [agentPda] = PublicKey.findProgramAddressSync(
      [Buffer.from("agent"), Buffer.from([3, 0, 0, 0, 0, 0, 0, 0])], // agent ID 3
      program.programId
    );

    const [domainLookupPda] = PublicKey.findProgramAddressSync(
      [Buffer.from("domain"), Buffer.from(domain)],
      program.programId
    );

    const [pubkeyLookupPda] = PublicKey.findProgramAddressSync(
      [Buffer.from("pubkey"), authority.publicKey.toBuffer()],
      program.programId
    );

    try {
      await program.methods
        .newAgent(domain, longUri)
        .accountsPartial({
          registry: registryPda,
          agentAccount: agentPda,
          domainLookup: domainLookupPda,
          pubkeyLookup: pubkeyLookupPda,
          owner: authority.publicKey,
          systemProgram: SystemProgram.programId,
        })
        .signers([authority])
        .rpc();
      
      assert.fail("Expected transaction to fail");
    } catch (error) {
      expect(error.toString()).to.include("ProfileUriTooLong");
    }
  });
});