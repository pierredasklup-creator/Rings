//! Pure, dependency-free parsing for RINGS attestations and the native
//! Ed25519SigVerify instruction. Kept separate from Anchor glue so it can be
//! unit-tested on the host with `cargo test`.
//!
//! The 90-byte layout is mirrored exactly by `core/src/attest.ts`.

pub const ATTESTATION_LEN: usize = 90;
pub const MAGIC: &[u8; 6] = b"RINGS1";
pub const MAX_TIER: u8 = 4;
/// Allow small clock drift between the attester and the cluster.
pub const CLOCK_SKEW_SEC: i64 = 300;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ParseError {
    BadLength,
    BadMagic,
    BadTier,
    BadWindow,
    BadEd25519Header,
    Ed25519NotInline,
    Ed25519OutOfBounds,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Attestation {
    pub wallet: [u8; 32],
    pub tier: u8,
    pub rings: u8,
    pub halvings: u8,
    pub address_count: u8,
    pub commitment: [u8; 32],
    pub issued_at: i64,
    pub expires_at: i64,
}

fn arr32(b: &[u8]) -> [u8; 32] {
    let mut o = [0u8; 32];
    o.copy_from_slice(&b[..32]);
    o
}
fn i64le(b: &[u8]) -> i64 {
    let mut o = [0u8; 8];
    o.copy_from_slice(&b[..8]);
    i64::from_le_bytes(o)
}
fn u16le(b: &[u8], at: usize) -> usize {
    u16::from_le_bytes([b[at], b[at + 1]]) as usize
}

pub fn parse_attestation(b: &[u8]) -> Result<Attestation, ParseError> {
    if b.len() != ATTESTATION_LEN {
        return Err(ParseError::BadLength);
    }
    if &b[0..6] != MAGIC {
        return Err(ParseError::BadMagic);
    }
    let a = Attestation {
        wallet: arr32(&b[6..38]),
        tier: b[38],
        rings: b[39],
        halvings: b[40],
        address_count: b[41],
        commitment: arr32(&b[42..74]),
        issued_at: i64le(&b[74..82]),
        expires_at: i64le(&b[82..90]),
    };
    if a.tier > MAX_TIER {
        return Err(ParseError::BadTier);
    }
    if a.expires_at <= a.issued_at {
        return Err(ParseError::BadWindow);
    }
    Ok(a)
}

/// Parse a native Ed25519SigVerify instruction that carries exactly one
/// signature with pubkey, signature and message all inline (index 0xFFFF).
/// The runtime has already checked the signature if the transaction landed;
/// we only need to read *which* key signed *which* message.
/// Returns (public key, message).
pub fn parse_ed25519_ix(data: &[u8]) -> Result<([u8; 32], &[u8]), ParseError> {
    if data.len() < 16 || data[0] != 1 {
        return Err(ParseError::BadEd25519Header);
    }
    let sig_off = u16le(data, 2);
    let sig_ix = u16le(data, 4);
    let pk_off = u16le(data, 6);
    let pk_ix = u16le(data, 8);
    let msg_off = u16le(data, 10);
    let msg_len = u16le(data, 12);
    let msg_ix = u16le(data, 14);
    // Data must live in this same instruction, otherwise an attacker could
    // point the verifier at bytes in some other instruction.
    if sig_ix != 0xFFFF || pk_ix != 0xFFFF || msg_ix != 0xFFFF {
        return Err(ParseError::Ed25519NotInline);
    }
    if sig_off + 64 > data.len() || pk_off + 32 > data.len() || msg_off + msg_len > data.len() {
        return Err(ParseError::Ed25519OutOfBounds);
    }
    Ok((arr32(&data[pk_off..pk_off + 32]), &data[msg_off..msg_off + msg_len]))
}

/// Is an attestation usable right now?
pub fn time_ok(a: &Attestation, now: i64) -> bool {
    a.issued_at <= now + CLOCK_SKEW_SEC && now < a.expires_at
}

/// The eligibility rule behind `check`. Mirrors `qualifies` in core/src/calc.ts.
#[allow(clippy::too_many_arguments)]
pub fn meets(
    tier: u8,
    rings: u8,
    halvings: u8,
    expires_at: i64,
    revoked: bool,
    now: i64,
    min_tier: u8,
    min_rings: u8,
    min_halvings: u8,
) -> bool {
    !revoked && now < expires_at && tier >= min_tier && rings >= min_rings && halvings >= min_halvings
}

#[cfg(test)]
mod tests {
    use super::*;

    fn hex(s: &str) -> Vec<u8> {
        (0..s.len()).step_by(2).map(|i| u8::from_str_radix(&s[i..i + 2], 16).unwrap()).collect()
    }
    /// Read `"key": "value"` from the fixture written by the TypeScript tests.
    fn field<'a>(json: &'a str, key: &str) -> &'a str {
        let k = format!("\"{}\": \"", key);
        let start = json.find(&k).unwrap() + k.len();
        let end = json[start..].find('"').unwrap();
        &json[start..start + end]
    }
    const FIXTURE: &str = include_str!("../tests/fixtures/attestation.json");

    fn sample() -> Vec<u8> {
        let mut b = vec![0u8; ATTESTATION_LEN];
        b[0..6].copy_from_slice(MAGIC);
        b[6..38].copy_from_slice(&[5u8; 32]);
        b[38] = 2;
        b[39] = 11;
        b[40] = 3;
        b[41] = 1;
        b[42..74].copy_from_slice(&[9u8; 32]);
        b[74..82].copy_from_slice(&1_000i64.to_le_bytes());
        b[82..90].copy_from_slice(&2_000i64.to_le_bytes());
        b
    }

    #[test]
    fn parses_typescript_fixture_byte_for_byte() {
        let msg = hex(field(FIXTURE, "message"));
        let a = parse_attestation(&msg).unwrap();
        assert_eq!(a.tier, 2);
        assert_eq!(a.rings, 11);
        assert_eq!(a.halvings, 3);
        assert_eq!(a.address_count, 2);
        assert_eq!(a.commitment, [9u8; 32]);
        assert_eq!(a.issued_at, 1_766_000_000);
        assert_eq!(a.expires_at, 1_773_776_000);
    }

    #[test]
    fn parses_typescript_ed25519_instruction() {
        let ix = hex(field(FIXTURE, "ed25519_ix"));
        let (pk, msg) = parse_ed25519_ix(&ix).unwrap();
        assert_eq!(pk.to_vec(), hex(field(FIXTURE, "attester")));
        assert_eq!(msg.to_vec(), hex(field(FIXTURE, "message")));
        assert!(parse_attestation(msg).is_ok());
    }

    #[test]
    fn rejects_non_inline_ed25519_data() {
        let mut ix = hex(field(FIXTURE, "ed25519_ix"));
        ix[14] = 0; // message_instruction_index = 0 (points at another instruction)
        ix[15] = 0;
        assert_eq!(parse_ed25519_ix(&ix).unwrap_err(), ParseError::Ed25519NotInline);
    }

    #[test]
    fn rejects_out_of_bounds_and_multi_sig() {
        let mut ix = hex(field(FIXTURE, "ed25519_ix"));
        let len = ix.len();
        ix[12] = 0xFF; // message length way past the end
        assert_eq!(parse_ed25519_ix(&ix).unwrap_err(), ParseError::Ed25519OutOfBounds);
        let mut ix2 = hex(field(FIXTURE, "ed25519_ix"));
        ix2[0] = 2;
        assert_eq!(parse_ed25519_ix(&ix2).unwrap_err(), ParseError::BadEd25519Header);
        assert!(parse_ed25519_ix(&ix2[..10]).is_err());
        assert!(len > 16);
    }

    #[test]
    fn rejects_bad_attestations() {
        assert_eq!(parse_attestation(&sample()[..89]).unwrap_err(), ParseError::BadLength);
        let mut b = sample();
        b[0] = b'X';
        assert_eq!(parse_attestation(&b).unwrap_err(), ParseError::BadMagic);
        let mut b = sample();
        b[38] = 5;
        assert_eq!(parse_attestation(&b).unwrap_err(), ParseError::BadTier);
        let mut b = sample();
        b[82..90].copy_from_slice(&500i64.to_le_bytes());
        assert_eq!(parse_attestation(&b).unwrap_err(), ParseError::BadWindow);
    }

    #[test]
    fn time_window() {
        let a = parse_attestation(&sample()).unwrap();
        assert!(time_ok(&a, 1_000));
        assert!(time_ok(&a, 1_999));
        assert!(!time_ok(&a, 2_000));
        assert!(time_ok(&a, 1_000 - CLOCK_SKEW_SEC));
        assert!(!time_ok(&a, 1_000 - CLOCK_SKEW_SEC - 1));
    }

    #[test]
    fn eligibility_rule() {
        // tier, rings, halvings, expires, revoked, now, min_tier, min_rings, min_halvings
        assert!(meets(2, 3, 1, 100, false, 50, 2, 3, 1));
        assert!(!meets(1, 3, 1, 100, false, 50, 2, 3, 1));
        assert!(!meets(2, 2, 1, 100, false, 50, 2, 3, 1));
        assert!(!meets(2, 3, 0, 100, false, 50, 2, 3, 1));
        assert!(!meets(2, 3, 1, 100, true, 50, 0, 0, 0));
        assert!(!meets(4, 30, 4, 100, false, 100, 0, 0, 0)); // expired
    }
}
