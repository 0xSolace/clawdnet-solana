use anchor_lang::prelude::*;

declare_id!("CW1D7EwZ6dN7u7s2fGtJZmfzJNjYnv3fAWwKV9s1qKpZ");

/// Maximum length for domain strings
const MAX_DOMAIN_LENGTH: usize = 128;
/// Maximum length for info URI strings  
const MAX_INFO_URI_LENGTH: usize = 512;

#[program]
pub mod identity_registry {
    use super::*;

    /// Initialize the global registry state
    pub fn initialize(ctx: Context<Initialize>, authority: Pubkey) -> Result<()> {
        let registry = &mut ctx.accounts.registry;
        registry.agent_count = 0;
        registry.authority = authority;
        registry.bump = ctx.bumps.registry;
        
        emit!(RegistryInitialized { authority });
        Ok(())
    }

    /// Register a new agent
    pub fn new_agent(
        ctx: Context<NewAgent>,
        domain: String,
        profile_uri: Option<String>,
    ) -> Result<()> {
        require!(!domain.is_empty(), IdentityRegistryError::InvalidDomain);
        require!(domain.len() <= MAX_DOMAIN_LENGTH, IdentityRegistryError::DomainTooLong);
        
        if let Some(ref uri) = profile_uri {
            require!(uri.len() <= MAX_INFO_URI_LENGTH, IdentityRegistryError::ProfileUriTooLong);
        }

        let registry = &mut ctx.accounts.registry;
        let agent_account = &mut ctx.accounts.agent_account;
        let domain_lookup = &mut ctx.accounts.domain_lookup;
        let pubkey_lookup = &mut ctx.accounts.pubkey_lookup;
        
        // Increment agent count to get new ID
        registry.agent_count = registry.agent_count.checked_add(1)
            .ok_or(IdentityRegistryError::OverflowError)?;
        
        let agent_id = registry.agent_count;
        let owner = ctx.accounts.owner.key();
        
        // Initialize agent account
        agent_account.id = agent_id;
        agent_account.owner = owner;
        agent_account.domain = domain.clone();
        agent_account.profile_uri = profile_uri.unwrap_or_default();
        agent_account.verified = false;
        agent_account.bump = ctx.bumps.agent_account;
        
        // Initialize lookup accounts
        domain_lookup.agent_id = agent_id;
        domain_lookup.bump = ctx.bumps.domain_lookup;
        
        pubkey_lookup.agent_id = agent_id;
        pubkey_lookup.bump = ctx.bumps.pubkey_lookup;
        
        emit!(AgentRegistered {
            agent_id,
            domain,
            owner,
        });
        
        Ok(())
    }

    /// Update an existing agent's profile (only owner can update)
    pub fn update_profile(
        ctx: Context<UpdateProfile>,
        new_profile_uri: String,
    ) -> Result<()> {
        require!(new_profile_uri.len() <= MAX_INFO_URI_LENGTH, IdentityRegistryError::ProfileUriTooLong);
        
        let agent_account = &mut ctx.accounts.agent_account;
        
        // Verify ownership
        require!(
            agent_account.owner == ctx.accounts.owner.key(),
            IdentityRegistryError::Unauthorized
        );
        
        let previous_uri = agent_account.profile_uri.clone();
        agent_account.profile_uri = new_profile_uri.clone();
        
        emit!(AgentProfileUpdated {
            agent_id: agent_account.id,
            previous_uri,
            new_uri: new_profile_uri,
        });
        
        Ok(())
    }

    /// Set a verifier (only registry authority can do this)
    pub fn set_verifier(
        ctx: Context<SetVerifier>,
        verifier: Pubkey,
        enabled: bool,
    ) -> Result<()> {
        let registry = &ctx.accounts.registry;
        
        // Verify authority
        require!(
            registry.authority == ctx.accounts.authority.key(),
            IdentityRegistryError::Unauthorized
        );
        
        let verifier_account = &mut ctx.accounts.verifier_account;
        verifier_account.verifier = verifier;
        verifier_account.enabled = enabled;
        verifier_account.bump = ctx.bumps.verifier_account;
        
        emit!(VerifierSet {
            verifier,
            enabled,
        });
        
        Ok(())
    }

    /// Verify an agent (only enabled verifiers can do this)
    pub fn verify_agent(
        ctx: Context<VerifyAgent>,
        agent_id: u64,
    ) -> Result<()> {
        let verifier_account = &ctx.accounts.verifier_account;
        let agent_account = &mut ctx.accounts.agent_account;
        
        // Check that the verifier is enabled
        require!(verifier_account.enabled, IdentityRegistryError::VerifierNotEnabled);
        
        // Check that the signer is the verifier
        require!(
            verifier_account.verifier == ctx.accounts.verifier.key(),
            IdentityRegistryError::Unauthorized
        );
        
        // Check that the agent ID matches
        require!(agent_account.id == agent_id, IdentityRegistryError::AgentNotFound);
        
        agent_account.verified = true;
        
        emit!(AgentVerified {
            agent_id,
            verifier: ctx.accounts.verifier.key(),
        });
        
        Ok(())
    }

    /// Get agent information (view function)
    pub fn get_agent(ctx: Context<GetAgent>) -> Result<AgentInfo> {
        let agent_account = &ctx.accounts.agent_account;
        
        Ok(AgentInfo {
            id: agent_account.id,
            owner: agent_account.owner,
            domain: agent_account.domain.clone(),
            profile_uri: agent_account.profile_uri.clone(),
            verified: agent_account.verified,
        })
    }
}

#[derive(Accounts)]
pub struct Initialize<'info> {
    #[account(
        init,
        payer = payer,
        space = 8 + Registry::INIT_SPACE,
        seeds = [b"registry"],
        bump
    )]
    pub registry: Account<'info, Registry>,
    
    #[account(mut)]
    pub payer: Signer<'info>,
    
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
#[instruction(domain: String)]
pub struct NewAgent<'info> {
    #[account(mut)]
    pub registry: Account<'info, Registry>,
    
    #[account(
        init,
        payer = owner,
        space = 8 + Agent::INIT_SPACE,
        seeds = [b"agent", registry.agent_count.checked_add(1).unwrap().to_le_bytes().as_ref()],
        bump
    )]
    pub agent_account: Account<'info, Agent>,
    
    #[account(
        init,
        payer = owner,
        space = 8 + DomainLookup::INIT_SPACE,
        seeds = [b"domain", domain.as_bytes()],
        bump
    )]
    pub domain_lookup: Account<'info, DomainLookup>,
    
    #[account(
        init,
        payer = owner,
        space = 8 + PubkeyLookup::INIT_SPACE,
        seeds = [b"pubkey", owner.key().as_ref()],
        bump
    )]
    pub pubkey_lookup: Account<'info, PubkeyLookup>,
    
    #[account(mut)]
    pub owner: Signer<'info>,
    
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct UpdateProfile<'info> {
    #[account(mut)]
    pub agent_account: Account<'info, Agent>,
    
    pub owner: Signer<'info>,
}

#[derive(Accounts)]
#[instruction(verifier: Pubkey)]
pub struct SetVerifier<'info> {
    pub registry: Account<'info, Registry>,
    
    #[account(
        init_if_needed,
        payer = authority,
        space = 8 + VerifierAccount::INIT_SPACE,
        seeds = [b"verifier", verifier.as_ref()],
        bump
    )]
    pub verifier_account: Account<'info, VerifierAccount>,
    
    #[account(mut)]
    pub authority: Signer<'info>,
    
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
#[instruction(agent_id: u64)]
pub struct VerifyAgent<'info> {
    #[account(
        seeds = [b"verifier", verifier.key().as_ref()],
        bump = verifier_account.bump
    )]
    pub verifier_account: Account<'info, VerifierAccount>,
    
    #[account(
        mut,
        seeds = [b"agent", agent_id.to_le_bytes().as_ref()],
        bump = agent_account.bump
    )]
    pub agent_account: Account<'info, Agent>,
    
    pub verifier: Signer<'info>,
}

#[derive(Accounts)]
pub struct GetAgent<'info> {
    pub agent_account: Account<'info, Agent>,
}

/// Global registry state
#[account]
#[derive(InitSpace)]
pub struct Registry {
    pub agent_count: u64,
    pub authority: Pubkey,
    pub bump: u8,
}

/// Agent account storing agent information
#[account]
#[derive(InitSpace)]
pub struct Agent {
    pub id: u64,
    pub owner: Pubkey,
    #[max_len(MAX_DOMAIN_LENGTH)]
    pub domain: String,
    #[max_len(MAX_INFO_URI_LENGTH)]
    pub profile_uri: String,
    pub verified: bool,
    pub bump: u8,
}

/// Domain to agent ID lookup
#[account]
#[derive(InitSpace)]
pub struct DomainLookup {
    pub agent_id: u64,
    pub bump: u8,
}

/// Pubkey to agent ID lookup
#[account]
#[derive(InitSpace)]
pub struct PubkeyLookup {
    pub agent_id: u64,
    pub bump: u8,
}

/// Verifier account
#[account]
#[derive(InitSpace)]
pub struct VerifierAccount {
    pub verifier: Pubkey,
    pub enabled: bool,
    pub bump: u8,
}

/// Agent info return struct
#[derive(AnchorSerialize, AnchorDeserialize, Clone)]
pub struct AgentInfo {
    pub id: u64,
    pub owner: Pubkey,
    pub domain: String,
    pub profile_uri: String,
    pub verified: bool,
}

// Events
#[event]
pub struct RegistryInitialized {
    pub authority: Pubkey,
}

#[event]
pub struct AgentRegistered {
    pub agent_id: u64,
    pub domain: String,
    pub owner: Pubkey,
}

#[event]
pub struct AgentProfileUpdated {
    pub agent_id: u64,
    pub previous_uri: String,
    pub new_uri: String,
}

#[event]
pub struct VerifierSet {
    pub verifier: Pubkey,
    pub enabled: bool,
}

#[event]
pub struct AgentVerified {
    pub agent_id: u64,
    pub verifier: Pubkey,
}

// Errors
#[error_code]
pub enum IdentityRegistryError {
    #[msg("Invalid domain")]
    InvalidDomain,
    #[msg("Domain too long")]
    DomainTooLong,
    #[msg("Profile URI too long")]
    ProfileUriTooLong,
    #[msg("Unauthorized")]
    Unauthorized,
    #[msg("Agent not found")]
    AgentNotFound,
    #[msg("Domain already registered")]
    DomainAlreadyRegistered,
    #[msg("Address already registered")]
    AddressAlreadyRegistered,
    #[msg("Overflow error")]
    OverflowError,
    #[msg("Verifier not enabled")]
    VerifierNotEnabled,
}