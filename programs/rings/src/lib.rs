//! RINGS: soulbound proof of Bitcoin held over time, on Solana.
//!
//! Flow: the off-chain verifier checks a BIP-322/BIP-137 signature, reads the
//! address's coins and signs a 90-byte attestation with its ed25519 key. The
//! user sends ONE transaction with two instructions:
//!   [0] Ed25519SigVerify(attester_pubkey, signature, attestation)   (native program)
//!   [1] rings::record_badge()
//! `record_badge` reads instruction [0] through the instructions sysvar, checks
//! it was signed by the configured attester and is about the signer's wallet,
//! and writes a Badge PDA at ["badge", wallet]. The badge has no transfer
//! instruction, so it is soulbound by construction.
//!
//! Other programs gate on it with `check` (CPI, returns bool):
//!   rings::cpi::check(ctx, min_tier, min_rings, min_halvings)?.get()

use anchor_lang::prelude::*;
use anchor_lang::solana_program::ed25519_program;
use anchor_lang::solana_program::sysvar::instructions::{
    self as ix_sysvar, load_current_index_checked, load_instruction_at_checked,
};

pub mod attestation;
use attestation::{meets, parse_attestation, parse_ed25519_ix, time_ok};

declare_id!("9ipfym6eeZLoZgfoobexBd57tPsYo7eQwzWiQtq4uvcU");

pub const CONFIG_SEED: &[u8] = b"config";
pub const BADGE_SEED: &[u8] = b"badge";

#[program]
pub mod rings {
    use super::*;

    /// One-time setup. The signer becomes admin.
    pub fn initialize(ctx: Context<Initialize>, attester: Pubkey) -> Result<()> {
        let c = &mut ctx.accounts.config;
        c.admin = ctx.accounts.admin.key();
        c.attester = attester;
        c.paused = false;
        c.badges = 0;
        c.bump = ctx.bumps.config;
        Ok(())
    }

    /// Rotate the attester key (e.g. to a multisig-controlled key, or v2 threshold attester).
    pub fn set_attester(ctx: Context<Admin>, attester: Pubkey) -> Result<()> {
        ctx.accounts.config.attester = attester;
        emit!(AttesterChanged { attester });
        Ok(())
    }

    pub fn set_paused(ctx: Context<Admin>, paused: bool) -> Result<()> {
        ctx.accounts.config.paused = paused;
        Ok(())
    }

    pub fn transfer_admin(ctx: Context<Admin>, new_admin: Pubkey) -> Result<()> {
        ctx.accounts.config.admin = new_admin;
        Ok(())
    }

    /// Create or refresh the signer's badge from an attester-signed attestation
    /// carried in the immediately preceding Ed25519SigVerify instruction.
    pub fn record_badge(ctx: Context<RecordBadge>) -> Result<()> {
        let cfg = &ctx.accounts.config;
        require!(!cfg.paused, RingsError::Paused);

        let ixs = ctx.accounts.instructions.to_account_info();
        let current = load_current_index_checked(&ixs)? as usize;
        require!(current > 0, RingsError::MissingEd25519);
        let prev = load_instruction_at_checked(current - 1, &ixs)?;
        require_keys_eq!(prev.program_id, ed25519_program::ID, RingsError::MissingEd25519);
        require!(prev.accounts.is_empty(), RingsError::MissingEd25519);

        let (signer_pk, msg) = parse_ed25519_ix(&prev.data).map_err(|_| error!(RingsError::BadEd25519))?;
        require!(signer_pk == cfg.attester.to_bytes(), RingsError::WrongAttester);
        let a = parse_attestation(msg).map_err(|_| error!(RingsError::BadAttestation))?;
        let owner = ctx.accounts.owner.key();
        require!(a.wallet == owner.to_bytes(), RingsError::WrongWallet);

        let now = Clock::get()?.unix_timestamp;
        require!(time_ok(&a, now), RingsError::Expired);

        let b = &mut ctx.accounts.badge;
        // Refreshes must be newer than what is on chain, so an old, bigger
        // attestation can't be replayed after coins have moved.
        require!(a.issued_at > b.issued_at, RingsError::StaleAttestation);
        require!(a.issued_at > b.revoked_at, RingsError::StaleAttestation);

        let is_new = b.issued_at == 0;
        b.owner = owner;
        b.tier = a.tier;
        b.rings = a.rings;
        b.halvings = a.halvings;
        b.address_count = a.address_count;
        b.commitment = a.commitment;
        b.issued_at = a.issued_at;
        b.expires_at = a.expires_at;
        b.updated_at = now;
        b.revoked = false;
        b.bump = ctx.bumps.badge;
        if is_new {
            ctx.accounts.config.badges = ctx.accounts.config.badges.saturating_add(1);
        }
        emit!(BadgeRecorded { owner, tier: a.tier, rings: a.rings, halvings: a.halvings, expires_at: a.expires_at });
        Ok(())
    }

    /// Attester or admin revokes a badge (e.g. the coins behind it moved).
    pub fn revoke(ctx: Context<Revoke>) -> Result<()> {
        let k = ctx.accounts.authority.key();
        let cfg = &ctx.accounts.config;
        require!(k == cfg.attester || k == cfg.admin, RingsError::Unauthorized);
        let b = &mut ctx.accounts.badge;
        b.revoked = true;
        b.revoked_at = Clock::get()?.unix_timestamp;
        emit!(BadgeRevoked { owner: b.owner });
        Ok(())
    }

    /// The owner deletes their badge and gets the rent back. Privacy exit.
    pub fn burn_badge(ctx: Context<BurnBadge>) -> Result<()> {
        let cfg = &mut ctx.accounts.config;
        cfg.badges = cfg.badges.saturating_sub(1);
        Ok(())
    }

    /// Does `wallet` hold a live badge with tier >= min_tier, rings >= min_rings
    /// and halvings >= min_halvings? Never fails for a missing badge: returns false.
    /// CPI-friendly: the bool is set as return data.
    pub fn check(ctx: Context<Check>, min_tier: u8, min_rings: u8, min_halvings: u8) -> Result<bool> {
        let (expected, _) = Pubkey::find_program_address(&[BADGE_SEED, ctx.accounts.wallet.key.as_ref()], &crate::ID);
        require_keys_eq!(ctx.accounts.badge.key(), expected, RingsError::WrongBadgeAccount);
        let info = ctx.accounts.badge.to_account_info();
        if info.owner != &crate::ID || info.data_is_empty() {
            return Ok(false);
        }
        let data = info.try_borrow_data()?;
        let b = match Badge::try_deserialize(&mut &data[..]) {
            Ok(b) => b,
            Err(_) => return Ok(false),
        };
        let now = Clock::get()?.unix_timestamp;
        let ok = meets(b.tier, b.rings, b.halvings, b.expires_at, b.revoked, now, min_tier, min_rings, min_halvings);
        msg!("RINGS check: {}", ok);
        Ok(ok)
    }
}

#[account]
#[derive(InitSpace)]
pub struct Config {
    pub admin: Pubkey,
    pub attester: Pubkey,
    pub paused: bool,
    pub badges: u64,
    pub bump: u8,
}

/// The soulbound badge. Stores tier, rings and a salted commitment, never a Bitcoin address.
#[account]
#[derive(InitSpace)]
pub struct Badge {
    pub owner: Pubkey,
    pub tier: u8,
    pub rings: u8,
    pub halvings: u8,
    pub address_count: u8,
    pub commitment: [u8; 32],
    pub issued_at: i64,
    pub expires_at: i64,
    pub updated_at: i64,
    pub revoked: bool,
    pub revoked_at: i64,
    pub bump: u8,
}

#[derive(Accounts)]
pub struct Initialize<'info> {
    #[account(init, payer = admin, space = 8 + Config::INIT_SPACE, seeds = [CONFIG_SEED], bump)]
    pub config: Account<'info, Config>,
    #[account(mut)]
    pub admin: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct Admin<'info> {
    #[account(mut, seeds = [CONFIG_SEED], bump = config.bump, has_one = admin @ RingsError::Unauthorized)]
    pub config: Account<'info, Config>,
    pub admin: Signer<'info>,
}

#[derive(Accounts)]
pub struct RecordBadge<'info> {
    #[account(mut, seeds = [CONFIG_SEED], bump = config.bump)]
    pub config: Account<'info, Config>,
    #[account(
        init_if_needed,
        payer = owner,
        space = 8 + Badge::INIT_SPACE,
        seeds = [BADGE_SEED, owner.key().as_ref()],
        bump
    )]
    pub badge: Account<'info, Badge>,
    #[account(mut)]
    pub owner: Signer<'info>,
    /// CHECK: address is constrained to the instructions sysvar.
    #[account(address = ix_sysvar::ID)]
    pub instructions: UncheckedAccount<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct Revoke<'info> {
    #[account(seeds = [CONFIG_SEED], bump = config.bump)]
    pub config: Account<'info, Config>,
    #[account(mut, seeds = [BADGE_SEED, badge.owner.as_ref()], bump = badge.bump)]
    pub badge: Account<'info, Badge>,
    pub authority: Signer<'info>,
}

#[derive(Accounts)]
pub struct BurnBadge<'info> {
    #[account(mut, seeds = [CONFIG_SEED], bump = config.bump)]
    pub config: Account<'info, Config>,
    #[account(mut, close = owner, seeds = [BADGE_SEED, owner.key().as_ref()], bump = badge.bump, has_one = owner)]
    pub badge: Account<'info, Badge>,
    #[account(mut)]
    pub owner: Signer<'info>,
}

#[derive(Accounts)]
pub struct Check<'info> {
    /// CHECK: any wallet; only used to derive the badge address.
    pub wallet: UncheckedAccount<'info>,
    /// CHECK: must be the badge PDA for `wallet`; may be empty (=> false).
    pub badge: UncheckedAccount<'info>,
}

#[event]
pub struct BadgeRecorded {
    pub owner: Pubkey,
    pub tier: u8,
    pub rings: u8,
    pub halvings: u8,
    pub expires_at: i64,
}
#[event]
pub struct BadgeRevoked {
    pub owner: Pubkey,
}
#[event]
pub struct AttesterChanged {
    pub attester: Pubkey,
}

#[error_code]
pub enum RingsError {
    #[msg("Program is paused")]
    Paused,
    #[msg("The previous instruction must be an Ed25519SigVerify instruction")]
    MissingEd25519,
    #[msg("Malformed Ed25519SigVerify instruction")]
    BadEd25519,
    #[msg("Attestation was not signed by the configured attester")]
    WrongAttester,
    #[msg("Malformed attestation")]
    BadAttestation,
    #[msg("Attestation is for a different wallet")]
    WrongWallet,
    #[msg("Attestation is expired or not yet valid")]
    Expired,
    #[msg("Attestation is older than the badge on chain")]
    StaleAttestation,
    #[msg("Not allowed")]
    Unauthorized,
    #[msg("Badge account is not the PDA for this wallet")]
    WrongBadgeAccount,
}
