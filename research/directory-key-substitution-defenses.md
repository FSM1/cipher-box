# Defenses against key substitution in an email directory

Research for FSM1/cipher-box issue 2559, under the wayfinder map in issue 2556.
Date: 2026-12-01.

## Question

If CipherBox resolves an email to a key through a directory, which defense
against key substitution (FSM1/cipher-box-next#34 F-6) fits a browser client
best? What does each defense cost?

## The attack, in CipherBox terms

The directory answers "email → `{identityPk, encSubkey, bindingSig}`". The
binding signature proves only that the subkey belongs to the identity key. It
does not prove that the identity key belongs to the email. An attacker who
controls the directory makes a key pair, signs a correct binding, and returns
it for `bob@example.com`. The owner engine seals the grant blob to the
attacker subkey. The attacker reads the scope. The real Bob sees nothing.

Two CipherBox facts change the analysis:

1. **The first seal is the loss.** A grant seals the scope seed. A defense
   that detects the substitution after the seal tells the owner about a leak.
   It does not stop the leak. Each defense below has a "when it acts" column
   for this reason.
2. **A binding is stable.** The subkey derives from the login secret
   (`blueprint/core.md`, KDF edge `enc-subkey`). An account keeps one binding
   unless its login secret changes. Thus a second version for an email is
   almost always an attack or an account reset, and the owner of the email can
   check its history with a very simple rule.

The API is NestJS, and all crypto must be Rust (`AGENTS.md` rule 4). The API
doctrine also says that the API "holds no state a client cannot rebuild"
(`blueprint/api.md` "Doctrine"). A directory with a proof log breaks that
doctrine: the log is durable server state that only the operator holds. That
cost applies to each server-side defense below.

## Summary

| Defense                                                                  | When it acts                                     | What a hostile directory can still do                                                                           | Client verifies                                                                       | Proof size (native figures)                         | Operator work                                                    |
| ------------------------------------------------------------------------ | ------------------------------------------------ | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- | --------------------------------------------------- | ---------------------------------------------------------------- |
| A. Key transparency (akd, Proton, KEYTRANS)                              | After the seal, when the email owner next checks | Insert a key for an email; serve a split view if no auditor or gossip exists; refuse a lookup; lie "no account" | Lookup proof against a root; root against an auditor or a public channel; own history | Lookup about 1.2–4.9 KB; verify about 0.1 ms native | Rust prover, log storage, epoch publication, third-party auditor |
| B. Login network check (issue 2557)                                      | Before the seal, if it works                     | Depends on issue 2557. An attacker who controls a threshold of the login network nodes can substitute           | Depends on issue 2557                                                                 | Depends on issue 2557                               | Depends on issue 2557                                            |
| C. Fingerprint check after the share (Signal, WhatsApp QR, MEGA default) | After the seal, only if both people compare      | Everything, for each pair that does not compare                                                                 | 80-bit fingerprint (ADR 0027 D7), compared by people                                  | None                                                | None                                                             |
| C'. Share held until a fingerprint check (MEGA manual flag)              | Before the seal                                  | Delay or refuse; it cannot substitute                                                                           | As C, then the engine seals                                                           | None                                                | None, but each share needs an out-of-band step                   |

The rows are layers, not alternatives. Key transparency does not decide whether
a binding is authorized. Only the owner of the email decides that, when it
checks its own history (KEYTRANS architecture draft, see Sources).

## A. Key transparency

### How it works

The operator keeps a log-backed map from a private index of the label (a VRF
of the email) to the versions of its key. Each epoch, the operator commits to
the map with one root. A client that looks up a label gets a value and a proof
that the value is at that version in that root, and that no newer version
exists. The label owner checks its own history. An auditor checks that each
root extends the one before it. One of three things must stop the operator when it
shows two people two different roots (a split view): a trusted third party,
anonymous queries, or gossip between clients (KEYTRANS architecture draft).

### What a hostile directory can do

- **Insert a key for an email.** Key transparency does not prevent this. The
  log records it, and the real owner's client sees it at its next check.
  Proton states that its system detects these attacks and does not prevent
  them, and that without self-audits it gives no security (Proton whitepaper
  §4.3, §4.4). Signal says that tampering "will eventually be detected" (Signal
  blog, 2026). The KEYTRANS draft says that misbehavior "is always detected
  within a bounded amount of time", given non-collusion, completed monitors,
  and clients that keep their state.
- **Show a split view.** The operator shows the owner a root that has the fake
  key and shows Bob a root that does not. Without an auditor, gossip, or a
  public broadcast of each root, nobody detects this. CONIKS requires the
  operator to keep a split view for ever, or auditors catch it (CONIKS §2,
  goal G1).
- **Refuse a lookup, or answer "no account".** A proof of absence covers the
  map only. The operator can still keep a real registration out of the map, or
  delay it. Proton allows 72 hours before a promised key must appear
  (whitepaper §3.10). Apple allows 48 hours (Apple blog).
- **Hit an owner who does not check.** A user who does not log in within the
  monitor window does not see the fake version. KEYTRANS says that an owner
  offline longer than the maximum entry lifetime can miss a bad version, and
  that an owner who loses local state must start again (protocol draft §8.3,
  §9).

### What the client must verify

For akd (WhatsApp, Messenger), the lookup proof holds the commitment nonce,
membership and VRF proof that version n is fresh, non-membership and VRF proof
that version n is stale, and membership of the marker version m (the largest
power of 2 not above n). A history proof holds one update proof per version
plus marker proofs. An audit proof lets a verifier rebuild root N and root N+1
(akd_core `lib.rs` docs). The client then checks the root itself: against an
auditor signature (WhatsApp and Cloudflare), or against a public broadcast
(Proton puts a chain hash of the roots in a TLS certificate that a CA logs in
public Certificate Transparency logs; whitepaper §3.6).

The email owner's client checks its own history. With a stable binding, the
CipherBox rule is short: "the history for my email has exactly the versions
that I published". Any other version is an alarm.

### Proof size and latency

No source gives a WASM figure. All figures below are native.

| Source               | Lookup proof                     | Client verify                        | Notes                                                  |
| -------------------- | -------------------------------- | ------------------------------------ | ------------------------------------------------------ |
| OPTIKS (USENIX 2024) | 2.10–2.67 KB at 2^20–2^26 keys   | about 103–105 µs                     | Owner check of an unchanged key costs O(1)             |
| OPTIKS comparison    | 4.88 KB at 2^24 keys             | —                                    | SEEMless: 8.40 KB at 10M keys                          |
| CONIKS (USENIX 2015) | about 1216 B at about 2^32 users | 159 µs path + about 400 µs signature | Owner check: about 17.6–19.1 KB a day at 1-hour epochs |
| KEYTRANS protocol-06 | logarithmic; no byte totals      | —                                    | VRF proof 80 B (Ed25519 suite) or 81 B (P-256 suite)   |

Browser evidence:

- Proton runs its key transparency checks in the web client today. The package
  is `@proton/key-transparency` (ProtonMail/WebClients). It does the VRF with
  `@noble/ed25519` and SHA-512, the tree hashes with SHA-256, and the
  certificate checks with pkijs. The client starts a self-audit at app start
  and repeats it every 4 hours.
- akd has a `nostd` feature, and CI tests `akd_core` with it. The browser
  client is `examples/src/wasm_client`. It is "for demonstration purposes
  only", its build command names a feature that does not exist, and CI builds
  no wasm32 target. The last published `akd_client` (0.8.x) had a `wasm`
  feature and a build of about 191 KB with the VRF.
- Latency: the proof can ride the lookup response, so the cost is one round
  trip plus the verify. The WASM verify time is an open question below.

### Operator work

- **A Rust prover service.** The NestJS API cannot hold the tree or the VRF
  key, because TypeScript has no crypto (`AGENTS.md` rule 4). akd is a library
  with a storage trait. The operator must add a storage back end for Postgres
  or run a separate store.
- **A VRF secret key** on the server. A leak of this key lets an attacker test
  emails against the log. It does not let an attacker substitute keys.
- **Epoch publication.** Proton targets one epoch every 4 hours. Messenger
  reports about 2 minutes per publish. WhatsApp v1 ran epochs 1 to 2,026,881
  between 2023-02-14 and 2026-03-13 (akd `whatsapp_kt_auditor` example).
- **Audit proofs and an auditor.** WhatsApp publishes audit proofs to public
  storage. Cloudflare checks each epoch with Plexi and cross-signs it
  (Cloudflare blog, 2024-09-24). Signal uses Cloudflare and Trail of Bits.
  Proton requires at least one honest external auditor; an audit of about 50
  million leaves took about 15 minutes and 8 GB (whitepaper §3.11). For a small
  operator, the auditor is the hardest part to get.
- **A cheaper root broadcast.** Proton's method needs only one certificate per
  epoch and no partner. It moves the split-view check to the public CT
  ecosystem. Two conflicts exist in the Proton sources: the whitepaper requires
  SCTs from two CT operators, but the web client code has `SCT_THRESHOLD = 1`;
  and the support page says the directory is "on a private blockchain", which
  the whitepaper does not say.

### Fit to the fixed primitives

The fit has two parts.

- **Tree hash: akd fits, the others do not.** akd uses BLAKE3 only.
  `WhatsAppV1Configuration` calls `blake3::hash` with no domain tag, and
  `ExperimentalConfiguration` hashes `domain_label || item` (akd_core
  `configuration/`). Proton uses SHA-256. Both KEYTRANS suites
  (`KT_128_SHA256_P256`, `KT_128_SHA256_Ed25519`) use SHA-256 and HMAC
  commitments. CONIKS uses SHA-256 and EC-Schnorr. A tree hash is not a KDF
  edge, so the KDF catalog does not change. But a SHA-256 tree hash is a new
  protocol hash in the suite table, where SHA-256 is today only inside HPKE.
- **VRF: new in every option.** akd, Proton, Signal and the KEYTRANS Ed25519
  suite all use ECVRF-EDWARDS25519-SHA512-TAI (RFC 9381). akd builds it on
  `ed25519-dalek` 2 and `curve25519-dalek` 4, which `crates/core` already
  depends on. A shared dependency does not make the VRF a fixed primitive. It
  needs a row in the `blueprint/core.md` suite table, an ADR, and KAT vectors.
- **Root signature.** An operator signature on a root fits as Ed25519.

## B. A check against the login network

Issue 2557 studies whether Web3Auth Core Kit can vouch for a key for an email.
That issue is open, with no result yet. This file does not repeat that work.
The row in the summary depends on issue 2557. Two points for the options brief:

- If it works, it is the only defense here that acts **before** the seal with
  no step by a person. It moves the trust root from the CipherBox operator to
  the login network. A threshold of the login network nodes can still
  substitute.
- It does not replace key transparency. It answers "which key does the email
  authority vouch for?". Key transparency answers "did the directory show the
  same answer to everyone, for all time?".

## C. A fingerprint check after the share

### How others do it

- **Signal safety numbers.** SHA-512 over `version || key || id || key`,
  iterated 5200 times, gives 30 digits per party and 60 digits in total
  (libsignal `fingerprint.rs`, Signal-Android). In 2026 Signal added automatic
  key verification on top of it, from a KEYTRANS draft (Signal blog).
- **WhatsApp.** The 60-digit number and the QR code stay. WhatsApp calls key
  transparency "a lightweight first-check" that needs no user action, and says
  that it "does not substitute QR code scanning" (Meta engineering blog, 2023).
- **Apple Contact Key Verification.** Short codes compared in person or on a
  secure call (Vaudenay SAS), plus a public code on a contact card, plus a
  CONIKS-like log (Apple security blog, 2023).
- **MEGA.** The SDK shows a fingerprint of the contact's Ed25519 key, and the
  user marks it verified. By default, MEGA sends the share key when the
  contact's key is only "seen" (trust on first use) and the Cu25519 key
  signature checks out. With the "Manual Verification" flag on, the share stays
  in `mPendingOutShares` until both sides verify (meganz/sdk `megaclient.cpp`).
  The flag default is false. Which value the shipped apps use is not confirmed.

### What a hostile directory can do

With the check after the share, the directory can substitute every key for
every pair that does not compare. The leak occurs before the comparison. Signal
and WhatsApp added automatic checks because few users compare by hand; their
blogs present key transparency as the step that needs no user action.

With the share held until the check (MEGA manual flag), the directory cannot
substitute. It can only delay or refuse. But the out-of-band comparison is the
contact-code exchange in another form, so this path does not reach the map
destination ("the share completes without a contact-code exchange").

CipherBox already has the parts: the fingerprint function (ADR 0027 D7, at
least 80 bits), and the contact code for the out-of-band path.

## Verdict

1. No single defense meets the map destination and stops F-6. Key
   transparency detects; it does not prevent. A fingerprint check prevents only
   if the share waits for it, and then it needs the exchange that the
   destination removes.
2. If CipherBox builds an email directory, it should be a key transparency log
   on **akd**. akd is Rust, uses BLAKE3, has `nostd`, and has two large
   deployments and an NCC Group audit (August 2023). The cost is one new
   primitive (ECVRF-EDWARDS25519-SHA512-TAI), a Rust prover service with
   durable state, and a root broadcast. The Proton CT-certificate method is the
   cheapest broadcast that needs no partner.
3. The stable binding makes owner checks cheap: one version per email, so any
   second version is an alarm.
4. The residual risk is the first seal to an email whose owner has not checked
   yet. Only a check before the seal closes it. That is the login network check
   (issue 2557), if it works, or a share that waits for a fingerprint check.
   The options brief should pair key transparency with one of these two, or
   accept the residual risk and show it.

## Open questions for the options brief

1. **Who audits?** A small operator may not get a Cloudflare-style auditor. Is
   the Proton CT-certificate broadcast enough? Or do CipherBox clients gossip
   roots inside sealed mailbox items and grant blobs, as Apple gossips log
   hashes inside messages?
2. **Does a share to a new email seal at once, or wait?** For example, wait
   until the binding is older than one monitor window, or until issue 2557
   gives a check, or until a fingerprint match. Each choice moves the line
   between the destination UX and F-6.
3. **What does a browser do when it loses its monitor state?** KEYTRANS says
   changes in the gap can go undetected. A stable binding helps, because the
   owner can check the full history of one email again. The cost of that full
   check is not measured.
4. **What does a false "no account" answer cost?** Proof of absence does not
   stop the operator when it keeps a real registration out of the map. Then the
   owner falls back to the invite link. Is that fail-safe?
5. **What is the WASM verify time and bundle size?** No source gives one.
   Measure the akd `nostd` verify on wasm32 in `crates/core` before the
   options brief quotes a figure.
6. **Does the log break the API doctrine?** It is durable server state that a
   client cannot rebuild. Where does the prover run: a separate Rust service,
   or a Rust module that the API calls?
7. **How public is the email-to-key map?** The VRF hides emails from log
   readers, but each lookup still tells the caller that an email has an
   account. This is the "not yet specified" enumeration item in the map.

## Sources

- Proton Key Transparency whitepaper (2024-04-17):
  <https://proton.me/files/proton_keytransparency_whitepaper.pdf>
- Proton support page: <https://proton.me/support/key-transparency>
- Proton web client package:
  <https://github.com/ProtonMail/WebClients/tree/main/packages/key-transparency>
- akd repository and crate sources: <https://github.com/facebook/akd>
  (`akd_core/Cargo.toml`, `akd_core/src/lib.rs`,
  `akd_core/src/configuration/whatsapp_v1.rs`,
  `akd_core/src/configuration/experimental.rs`, `akd_core/src/ecvrf/mod.rs`,
  `examples/src/wasm_client`, `examples/src/whatsapp_kt_auditor`, `CHANGELOG.md`)
- WhatsApp key transparency (Meta, 2023-04-13):
  <https://engineering.fb.com/2023/04/13/security/whatsapp-key-transparency/>
- Messenger key transparency (Meta, 2025-11-20):
  <https://engineering.fb.com/2025/11/20/security/key-transparency-comes-to-messenger/>
- Cloudflare as auditor (2024-09-24): <https://blog.cloudflare.com/key-transparency/>,
  Plexi: <https://github.com/cloudflare/plexi>
- Signal automatic key verification (2026-08-11):
  <https://signal.org/blog/automatic-key-verification/>; libsignal
  `rust/keytrans` and `rust/protocol/src/fingerprint.rs`:
  <https://github.com/signalapp/libsignal>
- CONIKS (Melara et al., USENIX Security 2015):
  <https://www.usenix.org/system/files/conference/usenixsecurity15/sec15-paper-melara.pdf>
- OPTIKS (Len et al., USENIX Security 2024):
  <https://usenix.org/system/files/usenixsecurity24-len.pdf>
- Parakeet (NDSS 2023):
  <https://www.ndss-symposium.org/wp-content/uploads/2023/02/ndss2023_f545_paper.pdf>
  (server costs only; no client proof sizes)
- SEEMless (CCS 2019): <https://eprint.iacr.org/2018/607>
- IETF KEYTRANS architecture draft (-12, in IESG evaluation):
  <https://datatracker.ietf.org/doc/draft-ietf-keytrans-architecture/>
- IETF KEYTRANS protocol draft (-06, draft of the working group):
  <https://datatracker.ietf.org/doc/draft-ietf-keytrans-protocol/>
- Google Key Transparency (archived 2024-10-11):
  <https://github.com/google/keytransparency>
- Apple iMessage Contact Key Verification (2023-10-27):
  <https://security.apple.com/blog/imessage-contact-key-verification/>,
  <https://support.apple.com/en-us/118246>
- MEGA SDK: <https://github.com/meganz/sdk> (`include/megaapi.h`,
  `src/megaclient.cpp`). The ETH Zurich MEGA paper
  (<https://mega-awry.io/pdf/mega-malleable-encryption-goes-awry.pdf>) does not
  claim public-key substitution by MEGA's server, so this file does not cite it
  for that.

Not confirmed: WhatsApp's own epoch cadence; whether WhatsApp clients check the
Cloudflare signatures; the MEGA flag values in the shipped apps; client proof
sizes in Parakeet and SEEMless.
