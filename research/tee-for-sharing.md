# What an attested TEE can do for sharing, as a last resort

Research for [wayfinder research: what an attested TEE can do for sharing, as a last resort (#2560)](https://github.com/FSM1/cipher-box/issues/2560), under the map [wayfinder: sharing by email like Google Drive, with no contact-code exchange (#2556)](https://github.com/FSM1/cipher-box/issues/2556).

Sources: `CONTEXT.md`, ADRs 0023, 0024, 0032 and 0083, `blueprint/core.md`, `blueprint/api.md` and `crates/core` on `main` at `7599d275b`; the decision threads [Design: record liveness and the republisher (cipher-box-next#24)](https://github.com/FSM1/cipher-box-next/issues/24) and [Design: API residual role and surface (cipher-box-next#34)](https://github.com/FSM1/cipher-box-next/issues/34); and the vendor and research pages that each section cites.

## Short answer

- **Conversion agent: not with today's formats.** Conversion signs with the owner identity key and derives tags with the owner encryption subkey. Both keys are account-wide. An agent that holds them holds the whole account, not one scope (section 3.1).
- **A wire change can limit the agent to the authority of one link.** A per-link admission key on the owner-signed link entry, plus read material from the link blob only, sets the agent's authority equal to the link URL (section 3.2).
- **The narrowest agent holds no scope key at all.** The claimant can seal its own personal blob, because it already reads through the link blob. The agent then only countersigns the admission. A TEE would guard only the cap counter and the spent claims. This makes a design with no TEE plausible for read conversion (section 3.3). Write access ("Editor") waits for an owner device in every variant.
- **Private directory: a TEE hides lookups, but it does not stop key substitution.** Query privacy is the one property that a TEE gives here and a plain server cannot. Integrity of the email-to-key mapping needs a proof of email control or a transparency log (section 2).
- **Physical attacks are out of scope for Intel and AMD.** TEE.fail (2025) took a TDX attestation key with an interposer under $1,000. Battering RAM (2025) broke SEV-SNP attestation with a $50 interposer. The operator's data center is in the trust base on every platform.
- **Phala lost its KMS root key in November 2026.** Phala states that "Migration does not revoke that copy." 2,169 apps depended on that key.
- **In a browser, the operator also serves the code that verifies the attestation.** Signal pins its enclave measurement in native client releases. A web client that the operator serves can skip the pin, because the operator controls that code (section 6).
- **The "no TEE" ruling (cipher-box-next#24 D4) does not rule on sharing.** Its D6 lesson does apply: an agent that needs enrollment must get it structurally, or it decays at the first rotation (section 7).

## 1. The gap that a TEE could fill

The map puts a TEE only on a gap that a design with no TEE leaves open. So this section first states what waits for an owner device today.

- **A link holder reads at once.** The link holder reads the scope through the link's grant blob, with no owner device online (ADR 0024 D1). Read access is therefore not the gap.
- **The personal row waits.** Conversion mints the claimant's personal row on an owner tick, or when the owner opens the share dialog (ADR 0023 D4). Until then, the claimant is a link holder: the owner cannot revoke the claimant alone, and the people list does not show the claimant by name. The link holder's read also stops at the link's deadline, and an owner sweep then cuts the link (`CONTEXT.md` "Deadline", ADR 0025 D2). So when no owner device returns before the deadline, the claimant loses read access and the claim never converts.
- **Write access waits.** A write-link holder reads through the link blob and cannot write. The owner engine mints the write material at conversion (ADR 0024 D4). The map's destination includes "Editor" for a recipient with no account. That recipient arrives through a link, so the Editor case waits for an owner device.
- **An email share to a person with an account needs a key.** The owner device can seal a grant blob at once when it has the recipient's encryption subkey. The gap is the email-to-key lookup, not a conversion. Today no directory exists (cipher-box-next#34 D6).
- **An email share to a person with no account waits for a key.** The map sends the invite link out-of-band for this case (#2556, "Recipient with no account"). So this case reduces to the link case above.

So the two TEE roles map to two gaps: the **private directory** fills the email-to-key gap, and the **conversion agent** fills "the personal row and write access wait for an owner device".

The **baseline** for the size of a conversion agent's authority is the bearer link itself. Any holder of the URL already reads the scope (ADR 0024 E4 and D1). An agent with less authority than a link holder adds no read exposure that the link does not add already, except that the agent's copy sits in operator hardware (see open question 1).

## 2. Role 1: a private directory

The role: the owner types an email, and the service returns the recipient's contact code (`{identityPk, encSubkey, bindingSig}`). The operator must not learn which email was looked up. A directory has two separate properties: **query privacy** and **mapping integrity**. A TEE helps with the first only.

### 2.1 Query privacy: the Signal CDSI reference

- **Attestation before the handshake.** libsignal verifies the DCAP chain from the quote to an Intel root key that the client compiles in, checks revocation, the Quoting Enclave, the TCB status, and then compares MRENCLAVE ([`dcap.rs`](https://github.com/signalapp/libsignal/blob/main/rust/attest/src/dcap.rs)). The client refuses TCB evaluation data numbers below 21 ([`constants.rs`](https://github.com/signalapp/libsignal/blob/main/rust/attest/src/constants.rs)).
- **The attestation fixes the channel key.** The evidence carries a claim `pk`, and that key becomes the responder static key of the Noise handshake. The server sends the evidence and the collateral ([`sgx_session.rs`](https://github.com/signalapp/libsignal/blob/main/rust/attest/src/sgx_session.rs), [`client_connection.rs`](https://github.com/signalapp/libsignal/blob/main/rust/attest/src/client_connection.rs)).
- **The measurement is a client constant.** Each MRENCLAVE is a hex constant in the client, so a new enclave version needs a client release. The builds are reproducible ([`constants.rs`](https://github.com/signalapp/libsignal/blob/main/rust/attest/src/constants.rs), [Signal: private contact discovery](https://signal.org/blog/private-contact-discovery/)).
- **Side channels force an oblivious design.** The CDSI README states that SGX "does not guard against memory access pattern or timing side-channels". So the table lives in Path ORAM, and the code is branchless ([CDSI README](https://github.com/signalapp/ContactDiscoveryService-Icelake/blob/main/c/README.md), [Signal: building faster ORAM](https://signal.org/blog/building-faster-oram/)).
- **Rate limits use an enclave token.** The enclave returns a token over the numbers already queried, and only new numbers count against the limit ([`cds2.proto`](https://github.com/signalapp/libsignal/blob/main/rust/net/src/proto/cds2.proto), [`ratelimit.h`](https://github.com/signalapp/ContactDiscoveryService-Icelake/blob/main/c/ratelimit/ratelimit.h)).
- **What the operator still sees.** The host authenticates the user and gets the token hashes and the request size. So the operator learns who queried, when, and how many entries, but not which entries ([`cds.edl`](https://github.com/signalapp/ContactDiscoveryService-Icelake/blob/main/c/cds.edl)).

For CipherBox, the email lookup has the same shape. The cost is an ORAM table and side-channel-hard code inside the enclave, plus everything in section 6.

### 2.2 Mapping integrity: a TEE does not fix F-6

cipher-box-next#34 D6 chose contact codes over any directory because a directory is a trust root for every seal to a person (finding F-6 of cipher-box-next#35): "a malicious directory returns an attacker identity key + self-consistent subkey and grants seal to the attacker". An enclave that hides lookups does not change this. Some party writes the email-to-key row, and the row is only as true as the proof that the writer checked.

- The map says that the server sends no email (#2556). So the enclave cannot run its own email check.
- The enclave can check a proof of email control that the login provider signs, at registration time. Then the operator cannot insert a row without a valid token, but the login provider and the enclave code join the trust base. A physical break of the enclave (section 5) restores substitution.
- A key transparency log is the integrity tool that needs no TEE. This research did not study it. It belongs in the options brief.

### 2.3 Directory state and enumeration

- **Rollback.** A host can roll back enclave state that lives on host storage. Phala's own security model lists disk rollback by the operator ([dstack security model](https://github.com/Dstack-TEE/dstack/blob/next/docs/security/security-model.md)). Signal keeps SVR2 state in memory and replicates it with Raft among enclaves ([SVR2 README](https://github.com/signalapp/SecureValueRecovery2/blob/main/README.md)). A rate limit that must survive a restart needs one of these designs, or the brief accepts a reset on restart.
- **Enumeration.** A lookup answers whether an email has an account. The map lists this as not yet specified. The mailbox already accepts an exact-pubkey existence oracle (cipher-box-next#34 D5); an email oracle is a larger leak, because emails have low entropy.

## 3. Role 2: a conversion agent

### 3.1 The keys that conversion uses today

The ADR 0023 D3 path mints a personal row, re-signs the commitment, publishes the scope root and posts the share pointer. The table lists each key it touches, from `blueprint/core.md` "Crypto suite", `CONTEXT.md` and `crates/core`.

| Step                                   | Key today                                                                | Breadth                                            | What else the key opens                                                                                                                    |
| -------------------------------------- | ------------------------------------------------------------------------ | -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Blinded tag of the new row             | X25519 ECDH with the owner encryption subkey (`kdf::blinded_tag`)        | Whole vault                                        | The owner blob of every scope root is sealed to this subkey. So the key reads every scope of the vault.                                    |
| Grant blob sealed to the claimant      | The scope read seed; for a write link, the write scope seed too          | One scope                                          | History links walk back from the current seed, so the seed reads every earlier epoch in the retained window (`CONTEXT.md` "History link"). |
| Masked recipient in the commitment     | `pointerReadKey` (ADR 0032 D3)                                           | One scope                                          | Every link holder holds it already.                                                                                                        |
| Ledger row signature                   | Owner identity key, secp256k1 ECDSA (ADR 0032 D1)                        | Whole account                                      | The same key signs the subkey binding, the re-point object and every mailbox sender signature. A holder can act as the owner everywhere.   |
| Commitment signature                   | Owner identity key (`seal::grant::verify_grant_set`)                     | Whole account                                      | As above.                                                                                                                                  |
| Structure signatures of the section    | Owner writer pseudonym, Ed25519, from `ownerPseudonymSeed` (ADR 0083 D1) | One key per scope; the seed covers the whole vault | The per-scope private key alone could go to an agent. The seed must not.                                                                   |
| Write-body seal and scope root publish | The scope write seed and the write name signer                           | One scope                                          | Full write authority on the scope.                                                                                                         |
| Share pointer post                     | Mailbox sender signature by the owner identity key                       | Whole account                                      | As above.                                                                                                                                  |

**Finding.** The ticket assumes that an agent gets "owner-equivalent read access to that scope". The current formats give it more. Conversion needs the owner identity key and the owner encryption subkey. Both are account-wide. An agent that converts with today's formats holds the whole account: it reads every scope and signs as the owner. No platform choice changes this. Only a wire change does.

### 3.2 Can a design limit the agent to a share-specific key?

Yes, with a wire change at the `crates/core` level. Each item below is a decision that needs an ADR.

1. **A per-link admission key on the link entry.** The owner mints a key pair per link and puts its public key on the link's commitment entry, under the owner signature, beside the deadline, the conversion permission and the admission cap (ADR 0023 D2, D9). The adoption gate accepts a personal row that this key signs only when the row's via-link reference names that link entry, the permission is `read`, the deadline has not passed, and the cap holds. This changes ADR 0083 D1, where the owner pseudonym is the only signer of a grant section.
2. **Tags from the admission key, not the owner encryption subkey.** The re-seal check of ADR 0032 D2 re-derives each committed tag from the owner subkey. It must accept a tag that the admission key derives. This adds a KDF edge or a new input to the `blinded-tag` edge.
3. **Read material from the link blob only.** The agent holds the invite secret and opens the link blob, as a link holder does. Its read exposure is then the link's read exposure, and a rotation that the owner runs re-seals the link blob as it does today.
4. **No write-plane key.** The agent publishes new personal blobs to a side record that its admission key owns, not to the scope root. The owner's next tick folds those rows into the scope root. A side record is a new IPNS name and a new KDF edge.
5. **Read conversion only.** A write upgrade needs the write scope seed, which is full write authority on the scope. The write upgrade stays on an owner device.

With items 1 to 5, a leak of the agent's keys equals a leak of the link URL plus the right to admit people up to the cap until the deadline. The recovery is the one that exists today: the owner sweep cuts the link (ADR 0025), and the cut is a rotation that re-seeds the scope (ADR 0025 D2, D4). A holder of the old seed still reads every epoch up to the cut through the history links, so the cut protects only later content.

### 3.3 A narrower variant that needs no scope key in the agent

The claim is already signed by the link's ephemeral identity key, which derives from the invite secret (ADR 0023 D2; `CONTEXT.md` "Claim"). Only a holder of the URL can sign it. And the claimant already holds the read seed through the link blob. So the claimant can seal its own personal grant blob, and the agent only countersigns the admission: it checks the claim signature, the deadline, the cap and the spent-claim set, then signs the row with the admission key.

In this variant the agent holds **no scope key**. A party that steals the admission key can admit only an identity that also holds the URL, because the row must carry the claim, and the gate checks its ephemeral-key signature against the link entry. So the TEE then guards only the admission state (the cap counter and the spent claims) against a host that rolls the state back.

What the countersign changes: the claimant gets a personal row before an owner device returns, so its read access survives the link deadline and the sweep cut. Without the countersign, the claimant reads only until the deadline.
This raises a question for the options brief (open question 2): if a server can enforce the cap well enough, does read conversion need a TEE at all? A host that rolls the state back can admit more URL holders than the cap, but no person without the URL.

### 3.4 Proxy re-encryption does not fill the gap

Proxy re-encryption lets a proxy convert a ciphertext from one key to another and see no plaintext ([Blaze, Bleumer, Strauss 1998](https://link.springer.com/content/pdf/10.1007/BFb0054122.pdf)). Umbral is its threshold form, but the owner must name the recipient's public key when it creates the re-encryption key fragments ([`umbral-pre`](https://docs.rs/umbral-pre/latest/umbral_pre/)). A link claimant's key is not known until the claim arrives, so the owner cannot make the fragments in advance.

## 4. Platforms

Prices are on-demand, Linux, compute only, 730 hours a month, read from the vendor price lists on 2026-12-01 unless marked.

### 4.1 AWS Nitro Enclaves

- **Attestation.** A COSE_Sign1 document (ES384) over CBOR. It carries the PCRs, a certificate, a CA bundle, and optional `public_key`, `user_data` and `nonce` fields. The chain ends at the AWS Nitro Enclaves Root-G1 certificate, which the verifier pins by its SHA-256 fingerprint ([verify-root](https://docs.aws.amazon.com/enclaves/latest/user/verify-root.html)). Six PCRs are defined: PCR0 to PCR2 measure the image, the kernel and the application; PCR3, PCR4 and PCR8 bind the IAM role, the parent instance and the signing certificate. A debug enclave reports zero PCRs ([set-up-attestation](https://docs.aws.amazon.com/enclaves/latest/user/set-up-attestation.html)).
- **Browser cost.** AWS publishes a Rust crate, [`aws-nitro-enclaves-cose`](https://github.com/awslabs/aws-nitro-enclaves-cose), and no official JS library. The verifier needs ECDSA P-384, X.509 and CBOR. No collateral fetch is needed.
- **Trust root.** AWS alone. AWS states that "the Nitro System has no operator access" ([AWS whitepaper](https://docs.aws.amazon.com/whitepapers/latest/security-design-of-aws-nitro-system/no-aws-operator-access.html)). The protection is hypervisor isolation; the Enclaves documents make no memory-encryption claim ([Nitro Enclaves](https://docs.aws.amazon.com/enclaves/latest/user/nitro-enclave.html), [side channels](https://docs.aws.amazon.com/whitepapers/latest/security-design-of-aws-nitro-system/the-ec2-approach-to-preventing-side-channels.html)). No chip vendor is in the trust base, and no second party checks AWS.
- **Attacks.** No published break was found. Trail of Bits lists time, entropy, PCR state and constant-time code as the risks ([Trail of Bits](https://blog.trailofbits.com/2024/09/24/notes-on-aws-nitro-enclaves-attack-surface/)).
- **Run cost.** No charge for the enclave itself. On x86 the parent must be `xlarge` or larger (4 vCPU), and the enclave takes at least one full core ([Nitro Enclaves](https://docs.aws.amazon.com/enclaves/latest/user/nitro-enclave.html)). About $110 a month for a `c6a.xlarge` (UNCONFIRMED, the pricing page did not load).
- **Recovery.** KMS key policies can require `kms:RecipientAttestation:ImageSha384` or a PCR value, so a new image gets new keys through a policy change ([KMS condition keys](https://docs.aws.amazon.com/kms/latest/developerguide/conditions-attestation.html)). A leak of the AWS root has no recovery short of AWS action.
- **Signal's use.** Signal's SVR3 used Nitro beside SGX and SEV-SNP. libsignal removed SVR3 on 2025-03-11, and its expected Nitro PCR list is now empty ([commit 6c06d83618](https://github.com/signalapp/libsignal/commit/6c06d83618), [`constants.rs`](https://github.com/signalapp/libsignal/blob/main/rust/attest/src/constants.rs)). The reason is UNCONFIRMED.

### 4.2 Intel TDX

- **Attestation.** A TD quote (v4, or v5 for TDX 1.5) with MRTD and RTMR0 to RTMR3 (SHA-384) and a 64-byte REPORTDATA field for a key hash. The quote carries an ECDSA P-256 signature and the PCK certificate chain in PEM ([Intel TDX DCAP Quoting Library API](https://download.01.org/intel-sgx/sgx-dcap/1.21/linux/docs/Intel_TDX_DCAP_Quoting_Library_API.pdf)).
- **Browser cost.** The verifier needs the PCK chain, CRLs, TCB Info and QE Identity, plus a trusted time and a TCB floor. The server can staple the Intel-signed collateral. Phala's [`dcap-qvl`](https://docs.rs/dcap-qvl) verifies TDX quotes in Rust with WASM and JS bindings. Its WASM packages carry CVE-2026-22696, a critical QE-identity bypass ([GHSA-796p-j2gh-9m2q](https://osv.dev/vulnerability/GHSA-796p-j2gh-9m2q)). Intel Trust Authority issues a JWT instead, but Intel states that "the RP must trust the verifier" ([Intel Trust Authority](https://docs.trustauthority.intel.com/main/articles/articles/ita/integrate-relying-party.html)).
- **Trust root.** Intel. On Azure, a Microsoft paravisor and vTPM also sit in the chain ([Azure guest attestation](https://learn.microsoft.com/en-us/azure/confidential-computing/guest-attestation-confidential-virtual-machines-design)). On GCP, Google-built firmware is in the measurement ([GCP firmware](https://docs.cloud.google.com/confidential-computing/confidential-vm/docs/verify-firmware)).
- **Run cost.** Azure DC2es_v5: $0.096 an hour, about $70 a month ([Azure retail prices](https://prices.azure.com/api/retail/prices)).
- **Recovery.** A TCB recovery re-provisions the PCK after a microcode or firmware fix, and a verifier then sees OutOfDate for a platform that did not update ([Intel TCB recovery](https://cdrdv2-public.intel.com/671176/intel-sgx-trusted-computing-base-recovery.pdf)). A key taken by a physical attack has no TCB recovery (section 5).

### 4.3 AMD SEV-SNP

- **Attestation.** A 1184-byte report with the launch measurement, signed with ECDSA P-384 by the per-chip VCEK, or by a VLEK that AMD issues to a cloud. The chain is ARK to ASK to VCEK, fetched from AMD's KDS ([AWS SNP attestation](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/snp-attestation.html), [AMD SNP attestation](https://www.amd.com/content/dam/amd/en/documents/developer/lss-snp-attestation.pdf)).
- **Browser cost.** The verifier needs P-384, RSA-PSS for the ARK and ASK, and X.509. On 2026-12-01, KDS answered with `Access-Control-Allow-Origin: *` and a 4.6 KB chain, so a browser can fetch the chain itself. The verifier must enforce a minimum TCB version, because the host can report a lower one ([AMD SNP attestation](https://www.amd.com/content/dam/amd/en/documents/developer/lss-snp-attestation.pdf)).
- **Trust root.** AMD; plus AWS for a VLEK; plus Microsoft on Azure (paravisor).
- **Run cost.** AWS `c6a.large`: $0.0765 an hour plus a 10% fee, about $62 a month, in two regions only ([AWS SEV-SNP](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/sev-snp.html)). Azure DC2as_v5: about $63 a month.
- **Recovery.** A firmware or microcode update raises the TCB version and yields a new VCEK. Example: AMD-SB-3005 requires `TCB[SNP] >= 0x14` ([AMD-SB-3005](https://www.amd.com/en/resources/product-security/bulletin/amd-sb-3005.html)).

### 4.4 Phala Cloud (dstack)

- **Attestation.** A TDX quote plus an RTMR3 event log that records the app id, the compose hash and the key provider. The compose hash binds the containers only when every image is pinned by digest ([dstack TDX attestation](https://github.com/Dstack-TEE/dstack/blob/next/docs/attestation-tdx.md)).
- **Browser cost.** Quote verification runs in pure JS (`@phala/dcap-qvl`). A full check also needs the RTMR3 replay, a rebuild of MRTD from the image source, and an on-chain allowlist read. The JS SDK does not export the replay ([Phala: verifying attestation](https://docs.phala.com/phala-cloud/attestation/verifying-attestation)). Phala's own Trust Center runs its verifier server-side ([Trust Center](https://docs.phala.com/dstack/trust-center-technical)).
- **Trust root.** Intel, the Phala KMS root key, the KMS allowlist policy, and the owner of the governance contract. Under the default Cloud KMS, "Phala controls what code runs" ([Cloud vs Onchain KMS](https://docs.phala.com/phala-cloud/key-management/cloud-vs-onchain-kms)). App keys derive from one root key that every KMS replica shares ([dstack KMS](https://github.com/Dstack-TEE/dstack/blob/next/dstack/kms/README.md)).
- **Incident.** In November 2026 the legacy KMS gave its root key to an attacker's replica seven times, because "we had left its allowlist check off on the legacy contract". Phala made a new root, and states: "Migration does not revoke that copy." 2,169 apps relied on the old root ([Phala incident report, 2026-11-23](https://phala.com/posts/phala-november-detailed-incident-report)). The entry points were software and operations faults, not hardware.
- **Run cost.** `tdx.small` (1 vCPU, 2 GB): $0.058 an hour, about $42 a month, plus storage ([instance types](https://cloud.phala.com/about/instance-types)).
- **Recovery.** The emergency rotation adds root epochs, but each KMS keeps the full root history, so an old root still opens data from before the rotation ([KMS emergency rotation](https://github.com/Dstack-TEE/dstack/blob/next/docs/kms-emergency-key-rotation-protocol.md)).

### 4.5 Summary

| Platform | Browser verify                            | Trust root added      | Physical attack status                   | Run cost a month         | After a key leak                              |
| -------- | ----------------------------------------- | --------------------- | ---------------------------------------- | ------------------------ | --------------------------------------------- |
| Nitro    | P-384, X.509, COSE; no collateral         | AWS alone             | No published break; AWS insider in scope | about $110 (UNCONFIRMED) | New image, new KMS policy                     |
| TDX      | P-256, X.509, CRLs; Intel collateral      | Intel (+ cloud)       | TEE.fail forges quotes; no fix           | about $70 (Azure)        | TCB recovery; none for physical theft         |
| SEV-SNP  | P-384, RSA-PSS, X.509; KDS allows CORS    | AMD (+ cloud)         | Battering RAM breaks attestation; no fix | about $62 (AWS)          | TCB bump, new VCEK                            |
| Phala    | TDX path plus RTMR3 replay and chain read | Intel + Phala KMS ops | As TDX; KMS root stolen in 2026          | about $42                | New root epoch; old root still opens old data |

## 5. Known attacks

Two classes matter. Attacks by a malicious hypervisor get CVEs and fixes. Attacks by a person with physical access are out of scope for Intel and AMD, and get no fix.

| Attack                      | Target              | Attacker                               | Result                                                                                                                                       | Vendor response                          | Source                                                                                                                                                                                                                                                              |
| --------------------------- | ------------------- | -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| TEE.fail (2025)             | TDX, SGX, SEV-SNP   | Physical, DDR5, under $1,000           | Extracts the Intel PCK; forged TDX quotes pass DCAP at the highest level. Extracts ECDSA keys inside an SNP guest. Names dstack as a target. | Out of scope for Intel and AMD; no fix   | [tee.fail](https://tee.fail/), [Intel 2025-10-28](https://www.intel.com/content/www/us/en/security-center/announcement/intel-security-announcement-2025-10-28-001.html), [AMD-SB-3040](https://www.amd.com/en/resources/product-security/bulletin/amd-sb-3040.html) |
| Battering RAM (2025)        | SGX, SEV-SNP (DDR4) | Physical, about $50                    | SGX plaintext read and write; SNP attestation broken on patched systems                                                                      | Out of scope for both                    | [batteringram.eu](https://batteringram.eu/), [AMD-SB-3024](https://www.amd.com/en/resources/product-security/bulletin/amd-sb-3024.html)                                                                                                                             |
| WireTap (2025)              | SGX (DDR4)          | Physical, about $1,000                 | Extracts the Quoting Enclave key; forges DCAP quotes                                                                                         | Out of scope; no CVE                     | [wiretap.fail](https://wiretap.fail/)                                                                                                                                                                                                                               |
| BadRAM (2024)               | SEV-SNP             | Physical, or root with an unlocked SPD | Breaks SNP integrity and attestation                                                                                                         | CVE-2024-21944; firmware fix             | [badram.eu](https://badram.eu/), [AMD-SB-3015](https://www.amd.com/en/resources/product-security/bulletin/amd-sb-3015.html)                                                                                                                                         |
| CacheWarp (2023)            | SEV-SNP             | Malicious hypervisor                   | Code execution in the guest                                                                                                                  | CVE-2023-20592; microcode                | [cachewarpattack.com](https://cachewarpattack.com/), [AMD-SB-3005](https://www.amd.com/en/resources/product-security/bulletin/amd-sb-3005.html)                                                                                                                     |
| Heracles (2025)             | SEV-SNP             | Malicious hypervisor                   | Leaks keys through page moves                                                                                                                | Guest policy; Ciphertext Hiding on Zen 5 | [heracles-attack.github.io](https://heracles-attack.github.io/), [AMD-SB-3021](https://www.amd.com/en/resources/product-security/bulletin/amd-sb-3021.html)                                                                                                         |
| Heckler, WeSee (2024)       | TDX, SEV-SNP        | Malicious hypervisor                   | Interrupt injection breaks confidentiality and integrity                                                                                     | Linux guest patches                      | [Heckler](https://ahoi-attacks.github.io/heckler/), [WeSee](https://ahoi-attacks.github.io/wesee/)                                                                                                                                                                  |
| TDXdown (2024)              | TDX                 | Malicious hypervisor                   | Single-steps a TD                                                                                                                            | TDX module 1.5.06                        | [Intel 2024-10-08](https://www.intel.com/content/www/us/en/security-center/announcement/intel-security-announcement-2024-10-08-001.html)                                                                                                                            |
| Foreshadow, SGAxe, Downfall | SGX                 | Local software                         | Attestation and sealing keys extracted                                                                                                       | TCB recoveries                           | [Foreshadow](https://foreshadowattack.eu/), [SGAxe](https://sgaxe.com/), [INTEL-SA-00828](https://www.intel.com/content/www/us/en/security-center/advisory/intel-sa-00828.html)                                                                                     |

What this means for CipherBox:

- **The operator's data center is in the trust base on every platform.** A cloud employee, a data-center technician or a court order can reach the memory bus. For a directory, a break leaks queries. For a conversion agent that holds scope keys, a break leaks content keys. This is the main reason to keep scope keys out of any agent (section 3.3).
- **A forged quote defeats the browser check.** TEE.fail and WireTap forge quotes that verify. A browser then sends its secret to a machine with no TEE. No client-side check detects this.
- **Nitro is the outlier.** It has no published break, but all of its protection depends on AWS, and no outside party can test it in the same way.

## 6. Browser verification in this repo

- **The verifier is Rust, in `crates/core`.** Security rule 4 puts all protocol-shaped crypto in Rust. A quote verifier decides whether a key gets released, so it is protocol-shaped. It cannot be a TS library, and WebCrypto does not qualify under the custody exception.
- **New primitives.** The core suite has XChaCha20-Poly1305, BLAKE3, X25519/HPKE, secp256k1 ECDSA and Ed25519 (`blueprint/core.md` "Crypto suite"). Nitro needs P-384, X.509 and COSE. TDX needs P-256, X.509 and CRL parsing. SEV-SNP needs P-384, RSA-PSS and X.509. Each adds a dependency, a KAT set and a code path that a fail-closed rule must cover. Signal's verifier is AGPL-3.0 Rust ([`nitro.rs`](https://github.com/signalapp/libsignal/blob/main/rust/attest/src/nitro.rs)), so a re-use needs a licence review.
- **Time.** Collateral and certificates expire. The verifier needs a trusted time, which `crates/core` takes as an injected parameter (code rule 3). A host that lies about time can pass expired collateral.
- **Where the measurement pin comes from.** Signal pins each MRENCLAVE in a client release. A web client is served by the operator on each load. So the operator who runs the enclave also ships the code that checks it, and a malicious operator can ship a bundle that skips the check. The desktop app does not have this problem. Two patterns reduce it: a transparency log of releases that the client checks, as in Apple Private Cloud Compute ([Apple PCC](https://security.apple.com/blog/private-cloud-compute/)) and Tinfoil, which verifies SEV-SNP and TDX in the browser against Sigstore ([Tinfoil](https://tinfoil.sh/blog/2025-12-18-browser-native-verification)). Neither stops the operator from serving a bad bundle once; both make it detectable.
- **The channel.** A browser cannot pin a TLS key. So the client must seal its request to a key that the attestation binds: Signal binds the Noise key, and Tinfoil seals with HPKE ([Tinfoil EHBP](https://docs.tinfoil.sh/resources/ehbp)). CipherBox already has HPKE in core, so this part needs no new primitive.

## 7. What the "no TEE" ruling says here

[cipher-box-next#24](https://github.com/FSM1/cipher-box-next/issues/24) D4 dropped the TEE for record liveness: "No enclave app, no Phala dependency, no key epochs, no wrapped-key enrollment in v2.0". Its reason was specific to liveness. Under 90-day EOLs the TEE's only role was the tail where every key holder stays offline for more than 90 days, and that tail costs availability, never data. So D4 does not rule on sharing, and the map is right to treat it as open.

Three parts of the thread still apply:

- **The seam.** D4 kept a "re-signer seam", a wrapped-key enrollment channel, as a later add-on (`blueprint/api.md` "Gone" table; `blueprint/engine.md`). A conversion agent is a second user of that same channel shape: an owner device seals key material to an attested enclave key.
- **Optional enrollment decays (D6).** v1 enrollment was an optional side-car that decayed silently at every edge: names that a rotation minted were never enrolled, and `requiresReEnroll` had no consumer. A conversion agent has the same risk. Each rotation, cut and name wave re-derives the link tag and changes the scope root name. If enrollment is a side-car, the agent goes stale at the first wave. The fix is the D6 rule: make coverage structural. In section 3.2, the admission key rides the owner-signed link entry, so every re-seal carries it and the server can audit it.
- **Operations cost.** The v1 TEE brought a CVM update ritual, a simulator, Phala compose files and their secrets (`blueprint/deploy.md`). All of them died with D4. A TEE for sharing brings that class of cost back.

## 8. Verdict

- **Do not put a TEE on the conversion path.** With today's formats, an agent holds the whole account. With the wire change of section 3.2, it holds one link's authority. With the variant of section 3.3, it holds no scope key, and the TEE then guards only a counter. At that point the TEE adds little value, and the options brief should first test the same delegated admission with no TEE. Write upgrades stay on an owner device in every variant, so the "Editor" case of the destination stays unmet while the owner is offline.
- **A TEE has one real use: a private email directory.** Query privacy is a property that a plain server cannot give. If the brief keeps an email lookup and requires that the operator cannot see lookups, a CDSI-shaped enclave is the reference design. It does not solve mapping integrity, which needs a proof of email control or a transparency log in any design.
- **If a TEE stays, it holds no key that opens content.** Every hardware platform excludes physical attacks, and TEE.fail and Battering RAM show that the attacks are cheap. A directory break leaks queries. A content-key break leaks files.
- **Platform order, if one is needed.** Nitro has the simplest browser check and no published break, but it trusts AWS alone. SEV-SNP is the most practical vendor-rooted choice for a browser, because KDS allows cross-origin fetches. TDX quotes are forgeable after TEE.fail by anyone with physical access, and Intel issued no fix. Phala adds its own KMS to the trust base, and that KMS lost its root key in November 2026. cipher-box-next#24 D4 already dropped the Phala dependency once.
- **The web client weakens every option.** The operator serves the verifier. Only a release transparency log, or verification in the desktop app, removes this gap.

## 9. Open questions for the options brief

1. **Security rule 3.** The map treats rule 3 as closed: the server never sees a plaintext or unencrypted key. Does a key inside an operator-run enclave count as "the server sees a key"? This research does not rule on it. Section 3.3 avoids the question for conversion; any design that puts a scope seed in an enclave needs the owner's ruling first.
2. **Delegated admission with no TEE.** Is it an accepted residual that a host that rolls back the admission state can admit more URL holders than the cap? If yes, read conversion needs no TEE (section 3.3). A competing fix with no wire change: a longer link deadline, so that the link holder reads until an owner device returns. Its cost is a bearer link that stays live for longer.
3. **Write upgrade while the owner is offline.** Is it acceptable that a write upgrade waits for an owner device, while read access is at once? If not, the "Editor" case of the destination needs write material outside an owner device, which is full write authority on the scope.
4. **Query privacy as a requirement.** Must the operator be blind to email lookups, or is an operator that sees lookups, but never keys, acceptable? Only the first needs a TEE.
5. **Mapping integrity.** Which proof binds an email to a key: a login-provider token checked in the client, in an enclave, or a key transparency log? This decides how F-6 is closed for a directory.
6. **Enumeration.** What rate limit and what padding apply to an email lookup, and does a reset on restart matter?
7. **Web verifier trust.** If a TEE stays, does the web client verify through a release transparency log, or does the brief accept that the operator serves the verifier?
8. **Platform and vendor count.** One vendor, or several as in Signal's SVR3 (removed in 2025 for reasons this research could not confirm)?
