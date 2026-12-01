# How do end-to-end encrypted products share by email?

Research for [wayfinder research: how end-to-end encrypted products share by email (#2558)](https://github.com/FSM1/cipher-box/issues/2558), under the map [wayfinder: sharing by email like Google Drive, with no contact-code exchange (#2556)](https://github.com/FSM1/cipher-box/issues/2556).

Sources: vendor documentation, vendor source code, and peer-reviewed papers, read on 2026-12-01. Code links point at the default branch (`HEAD`, `main` or `master`) on that date. The section "Limits of this research" lists the sources that we could not read.

## Short answer

- For a recipient who **has** an account, every product gets the recipient key from a server directory. Only the sharer must be online. The products differ in the defence against key substitution: key transparency (Proton, for Mail only), a signed chain and a Merkle tree (Keybase), a fingerprint that a human compares (Bitwarden, MEGA), or no defence (Tresorit, Sync.com).
- For a recipient who has **no** account, no product that we read completes an identity-bound E2EE share with the sharer online one time only. The share waits. After the recipient signs up, a client that already holds the key (the sharer, an owner, or an admin) must come back online and wrap the key. Proton, MEGA, Bitwarden and Keybase document this step. Tresorit, Sync.com and Apple do not say who does it.
- A link secret in a URL fragment occurs only on anonymous public links (Proton, MEGA, Bitwarden Send, Tresorit). No product uses a link secret for an email invite.
- Key escrow occurs where a product leaves E2EE: Apple "anyone with the link" and iWork under Advanced Data Protection, and Sync.com email password reset.
- No product that we read uses a TEE for sharing.

## 1. Proton Drive and Proton Key Transparency

**Recipient key.** The Drive web client looks up the key on the Proton key server by email (`getAllPublicKeys({Email, InternalOnly: 1})`). If the main key list is empty, it uses the `Unverified` keys. The client wraps the share session key to the first key and signs the result with the inviter address key ([useAccount.ts](https://raw.githubusercontent.com/ProtonMail/WebClients/main/packages/drive/internal/useAccount.ts), [cryptoService.ts](https://raw.githubusercontent.com/ProtonDriveApps/sdk/main/client/js/src/internal/sharing/cryptoService.ts), [driveCrypto.ts](https://raw.githubusercontent.com/ProtonDriveApps/sdk/main/client/js/src/crypto/driveCrypto.ts)). Keys are also public through HKP and a lookup URL ([support](https://proton.me/support/download-public-private-key), [blog](https://proton.me/blog/address-verification-pgp-support)).

**No account.** An address with no keys counts as "no Proton account" (`hasProtonAccount` returns `keys.length > 0`). The inviter then makes an "external invitation". It holds **no wrapped key** and **no link secret**, only an inviter signature over `inviteeEmail|base64(shareSessionKey)` ([driveCrypto.ts](https://raw.githubusercontent.com/ProtonDriveApps/sdk/main/client/js/src/crypto/driveCrypto.ts)). The recipient must make a Proton account ([support](https://proton.me/support/drive-sharing-files-via-non-proton-email)). Then the client of an admin of the share checks the inviter signature, fetches the new user's key, and does the normal wrap (`autoConvertExternalInvitations` in [sharingManagement.ts](https://raw.githubusercontent.com/ProtonDriveApps/sdk/main/client/js/src/internal/sharing/sharingManagement.ts)). This step "occurs automatically if you are logged in to your Proton Drive account in your browser". If not, Proton sends an email to the owner and asks for a confirmation ([support](https://proton.me/support/drive-sharing-files-via-non-proton-email)). Invitations expire after 60 days ([support](https://proton.me/support/drive-how-to-share-files-via-email)).

**Who is online.** To a Proton user: the sharer at share time, then the recipient to accept. To a non-Proton email: the sharer, then the recipient to sign up, then an admin client to wrap, then the recipient to accept.

**What the server learns.** The inviter email, the invitee email, the role and the invitation state, in plaintext ([sharingManagement.ts](https://raw.githubusercontent.com/ProtonDriveApps/sdk/main/client/js/src/internal/sharing/sharingManagement.ts)). The server is the key directory, so it holds the email-to-key mapping. It holds only wrapped keys ([Drive security blog](https://proton.me/blog/protondrive-security)). The key lookup tells a logged-in sharer whether an email has an account.

**Key substitution.** The Key Transparency design follows CONIKS and SEEMless. It has a Merkle tree indexed by a VRF output, an epoch about every 4 hours (72 hours at most), and a chain hash of tree roots in a TLS certificate SAN, so that the roots appear in Certificate Transparency logs. Clients check inclusion, absence and freshness proofs. Owners self-audit at least one time every three months. External auditors check that the tree is append-only. The VRF stops enumeration through the tree, and rate limits stop enumeration through queries ([KT whitepaper](https://proton.me/files/proton_keytransparency_whitepaper.pdf)). KT is a beta in the Mail web app only ([support](https://proton.me/support/key-transparency)). We found no KT check in the Drive key lookup, and the lookup can fall back to `Unverified` keys. Manual "Address Verification" is documented for Mail contacts only ([support](https://proton.me/support/address-verification)). For a no-account invite, the inviter signature binds the email, not a key. The admin client wraps to the key that the lookup returns at conversion time.

## 2. Tresorit

**Recipient key.** The inviter client downloads the invitee public key in an X.509 certificate from the Tresorit servers, validates it against the Tresorit PKI, wraps the folder key, and uploads it ([Folder sharing architecture](https://support.tresorit.com/hc/en-us/articles/216114387-Folder-sharing-architecture)). Tresorit's own CA signs the certificate ([Hofmann and Truong, CCS 2024](https://brokencloudstorage.info/paper.pdf) §2.2.5).

**No account.** Access "is activated once they register", and invites are valid for 30 days ([Add members](https://support.tresorit.com/hc/en-us/articles/360003605334-Add-members-to-main-folders)). The recipient verifies the email with a code, signs up, and then accepts ([Accept invitations](https://support.tresorit.com/hc/en-us/articles/360004263454-Accept-or-decline-folder-invitations)). Who wraps the key after the sign-up: not stated. A link secret for invites: not stated. Our inference: a wrap needs the invitee key, and that key does not exist before the sign-up, so a key holder must do the wrap later.

**What the server learns.** It grants membership, so it knows who shares with whom. Folder names are plaintext ([paper](https://brokencloudstorage.info/paper.pdf) App. A.5). The "who shared" metadata has no authentication, so the server can forge it (§3.3.2).

**Key substitution.** "An adversary with access to Tresorit's servers will be able to sign arbitrary certificates" ([paper](https://brokencloudstorage.info/paper.pdf) §3.1.2), so the CA "provides no security" against a compromised server (§4.1). The vendor reply of December 2024 says that the Common Criteria client "requires out-of-band key authentication for folder sharing", and that the base product has it "on our 2025 roadmap" ([Tresorit blog](https://tresorit.com/blog/addressing-the-state-of-end-to-end-encrypted-cloud-storage-insights-from-tresorits-ceo-2)). Whether it shipped: not stated.

**Links.** The client makes a 16-byte secret and derives the link key and a lookup identifier from it ([paper](https://brokencloudstorage.info/paper.pdf) §2.2.5). Whether the secret is in the URL fragment: not stated.

## 3. Bitwarden organizations and Send

**Recipient key.** The member public key "is stored on Bitwarden servers at the time of account creation". At "Confirm", the admin client encrypts the organization key to that key ([security whitepaper](https://bitwarden.com/help/bitwarden-security-white-paper/)). The confirm dialog calls `getUserPublicKey(user.userId)` ([member-actions.service.ts](https://github.com/bitwarden/clients/blob/HEAD/apps/web/src/app/admin-console/organizations/members/services/member-actions/member-actions.service.ts)).

**No account.** The flow is Invite, Accept, Confirm. A new user makes an account at Accept. Email invites expire after 5 days ([managing users](https://bitwarden.com/help/managing-users/)). An admin must then Confirm, and this step does the wrap. The alternative is "automatic confirmation": "a background process executed by unlocked browser extensions" of admins who opt in. It is for Enterprise only, needs the single-organization policy, and has no fingerprint step ([automatic confirmation](https://bitwarden.com/help/automatic-confirmation/), [default-auto-confirm.service.ts](https://github.com/bitwarden/clients/blob/HEAD/libs/auto-confirm/src/services/default-auto-confirm.service.ts)). This is an always-on admin device.

**What the server learns.** Organization membership, invitee emails, each user public key, and each member's wrapped organization key. It never stores the organization key in the clear ([whitepaper](https://bitwarden.com/help/bitwarden-security-white-paper/)).

**Key substitution.** A fingerprint phrase, `HKDF-expand(publicKey, userId)` mapped to 5 words ([fingerprint.rs](https://sdk-api-docs.bitwarden.com/src/bitwarden_crypto/fingerprint.rs.html)). The admin compares it with the member "on a secondary form of communication" ([fingerprint phrase](https://bitwarden.com/en-gb/help/fingerprint-phrase.md)). The admin can turn the prompt off (`autoConfirmFingerPrints`). Bitwarden says that with auto-confirm, a person with database access can make and accept a fake invite, and no admin will stop it ([automatic confirmation](https://bitwarden.com/help/automatic-confirmation/)).

**Send.** The key is in the URL fragment, which "is not sent to the server". Only the sender must be online ([Send encryption](https://bitwarden.com/help/send-encryption/), [about Send](https://bitwarden.com/help/about-send/)).

## 4. MEGA

**Recipient key.** The client fetches the Cu25519 and Ed25519 keys from the API by user handle. The Ed25519 identity key signs the Cu25519 key ([Kloss 2015](https://ar5iv.arxiv.org/html/1606.04599)). The client wraps the share key only if `haveVerifiedKeyFor` passes ([keymgr.js](https://github.com/meganz/webclient/blob/HEAD/js/keymgr.js)).

**No account.** "If it doesn't have a MEGA account, the folder will be shared anyway and the user will be invited to register" ([megaapi.h](https://github.com/meganz/sdk/blob/HEAD/include/megaapi.h)). The share request carries the email and an all-zero placeholder key ([commands.cpp](https://github.com/meganz/sdk/blob/HEAD/src/commands.cpp)). The sharer client keeps the pending out-share in its encrypted `^!keys` attribute. Later, `completePendingOutShares` maps the email to a handle, wraps the share key and sends it. This runs at app start and when the recipient key arrives ([keymgr.js](https://github.com/meganz/webclient/blob/HEAD/js/keymgr.js), [authring.js](https://github.com/meganz/webclient/blob/HEAD/js/authring.js)). So the sharer must come back online after the recipient registers.

**What the server learns.** The share target email or handle, the access level, the public keys per handle, and the wrapped share keys ([commands.cpp](https://github.com/meganz/sdk/blob/HEAD/src/commands.cpp)).

**Key substitution.** A user can compare the Ed25519 fingerprint out of band ("verify credentials"). By default the client accepts a key that it has only "seen" (trust on first use). The `manualVerification` flag is false by default ([keymgr.js](https://github.com/meganz/webclient/blob/HEAD/js/keymgr.js), [megaapi.h](https://github.com/meganz/sdk/blob/HEAD/include/megaapi.h)). A code comment on the email-to-handle step says "FIXME: risk of crossover attacks".

**Links.** `mega.nz/file/<handle>#<key>`. The key is in the fragment and is optional ([megaclient.cpp](https://github.com/meganz/sdk/blob/HEAD/src/megaclient.cpp)).

## 5. Keybase

**Recipient key.** Each folder is backed by an implicit team. The team key is encrypted to each member's per-user key ([files details](https://book.keybase.io/docs/files/details), [teams details](https://book.keybase.io/docs/teams/details)). Public keys come from the user sigchain. The client checks the user's proofs itself and "does not trust the Keybase server" ([server](https://book.keybase.io/docs/server)).

**No account ("sharing before signup").** A folder can name a person who has not joined, for example `bob@twitter`. The app encrypts "just for you", then rekeys "when that Twitter user joins and announces a key" ([files](https://book.keybase.io/docs/files)). "Any admin can close the loop … once the user has signed up", and admins "check that the social media proofs were satisfactory before keying the team for the user" ([teams details](https://book.keybase.io/docs/teams/details)). In code, the client runs `ResolveThenIdentify2` on the assertion before `AddMemberBySBS`. For email and phone invites the code says "nothing to verify, need to trust the server" ([handler.go](https://raw.githubusercontent.com/keybase/client/master/go/teams/handler.go)).

**Who is online.** The device that does the wrap must already read the folder. The server gives the job to one admin at a time and prefers admins "currently online on a non-mobile device" ([clkr](https://book.keybase.io/docs/teams/clkr)). A reader cannot rekey. It sets a "rekey" bit for the next writer ([KBFS crypto](https://book.keybase.io/docs/crypto/kbfs)).

**What the server learns.** Folder names (with the pending assertion), access timing, approximate size, and who can read which data ([files](https://book.keybase.io/docs/files)). It holds no key material and cannot "inject any public keys".

**Key substitution.** Signed, hash-chained sigchains; client checks against a global Merkle tree with rollback detection; signed "following" snapshots; social proofs ([server](https://book.keybase.io/docs/server)). The Merkle root went to Bitcoin, now to Stellar ([merkle root](https://book.keybase.io/docs/server/merkle-root-in-bitcoin-blockchain)).

## 6. Apple Advanced Data Protection

Apple documents who can see shared content, not how a share key moves.

- E2EE holds "as long as all participants have Advanced Data Protection enabled", for shared folders, Shared Photo Library, Notes and Freeform ([support 102651](https://support.apple.com/en-us/102651), [support 108756](https://support.apple.com/en-us/108756)).
- iWork collaboration, Shared Albums and "anyone with the link" are not E2EE. Their keys "are securely uploaded to Apple data centers" ([support 102651](https://support.apple.com/en-us/102651), [Platform Security](https://support.apple.com/guide/security/advanced-data-protection-for-icloud-sec973254c5f/web)). This is key escrow.
- The server receives participant names and Apple Accounts. "Apple servers are used only to establish sharing".
- How the sharer gets the recipient key, a recipient with no account, who must be online, and a defence against key substitution for iCloud sharing: not stated. Contact Key Verification and its KT log are documented for iMessage only ([Apple security blog](https://security.apple.com/blog/imessage-contact-key-verification/)).

## 7. Sync.com

**Recipient key.** The sharer wraps a new share key to the recipient RSA key, "which A obtains by querying the server" ([paper](https://brokencloudstorage.info/paper.pdf) §2.2.1; [2015 whitepaper, third-party mirror](https://akib.org.tr/files/downloads/2023/02/sync-privacy-whitepaper.pdf)).

**No account.** The email has a "Create Account" button, and the new user joins the share ([joining a shared folder](https://help.sync.com/hc/en-us/articles/38275613345939-Joining-or-leaving-a-shared-folder)). The owner can resend the invite. Who wraps the key after the sign-up, and whether the owner must come back online: not stated. For links, a "Failed Decryption" error goes away when the link owner signs in, which "will trigger the encryption process to complete" ([help](https://help.sync.com/hc/en-us/articles/45658877057555-Why-am-I-seeing-a-Failed-Decryption-error)). This shows an owner-online step for links.

**What the server learns.** It sends the invite email and holds the email-to-account mapping. It knows the full file tree ([paper](https://brokencloudstorage.info/paper.pdf) App. A.1). With email password reset on, "a copy of your account encryption key is securely stored server-side" ([Privacy Center](https://help.sync.com/hc/en-us/articles/49420853395603-What-is-the-Privacy-Center)). This is key escrow.

**Key substitution.** None: "A malicious server can always replace public keys supplied to the client when permanently sharing folders" ([paper](https://brokencloudstorage.info/paper.pdf) §3.1.2).

## 8. Patterns

| Pattern                                                           | Products                                                                                                     | Who-shares-with-whom at the server  | Email-to-key mapping at the server | Key material at a server or enclave | Owner must come back                                   | Works with no account    | Defence against key substitution                                                                           |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | ----------------------------------- | ---------------------------------- | ----------------------------------- | ------------------------------------------------------ | ------------------------ | ---------------------------------------------------------------------------------------------------------- |
| **A. Directory with key transparency**                            | Proton (Mail only), Keybase (sigchain and Merkle tree), Apple iMessage                                       | Yes                                 | Yes, but logged and audited        | No                                  | No, if the recipient has an account                    | No, needs pattern B or C | Strong if clients check proofs. Needs auditors, epochs, and a root anchor. Proton Drive does not check it. |
| **A'. Directory with a trusted server**                           | Tresorit (own CA), Sync.com, MEGA (trust on first use), Bitwarden (no fingerprint check)                     | Yes                                 | Yes                                | No                                  | No, if the recipient has an account                    | No, needs pattern B or C | None, or trust on first use                                                                                |
| **B. Pending invite bound to an email; a key holder wraps later** | Proton external invite, MEGA pending out-share, Bitwarden Accept then Confirm, Keybase sharing before signup | Yes, the invitee email in plaintext | Yes, at wrap time                  | No                                  | **Yes**, a key holder must come back after the sign-up | Yes                      | The same as the directory at wrap time. Keybase adds a client check of the identity proof.                 |
| **C. Link secret in a URL fragment**                              | Proton public link, MEGA link, Bitwarden Send, Tresorit link                                                 | No recipient identity               | No                                 | No                                  | No                                                     | Yes                      | Not applicable: a bearer secret, not an identity                                                           |
| **D. Owner-online confirm step with a fingerprint**               | Bitwarden Confirm, MEGA "verify credentials"                                                                 | Yes                                 | Yes                                | No                                  | Yes, and a human compares a phrase                     | Yes, with pattern B      | Strong if the human does the check. Both products let the user skip it.                                    |
| **E. Key escrow**                                                 | Apple "anyone with the link" and iWork under ADP, Sync.com password reset                                    | Yes                                 | Yes                                | **Yes**, at the server              | No                                                     | Yes                      | Not applicable: the server reads the data                                                                  |
| **F. TEE**                                                        | Not found in the seven products. No source read.                                                             | Not applicable                      | Not applicable                     | At an enclave                       | Not applicable                                         | Not applicable           | Not applicable                                                                                             |

Bitwarden automatic confirmation is pattern B with an always-on admin device. It removes the human from pattern D, and Bitwarden itself says that it then has no defence against a server that makes fake invites.

## 9. Verdict for CipherBox

- **CipherBox already has patterns B and C together.** The invite link is a link secret in a fragment (pattern C). A link holder reads at once from the link blob (ADR 0024), which no product that we read does for a pending invite. Conversion is the key-holder wrap of pattern B. It runs on the tick of any owner device, with no approve step (ADR 0023 D1). For a recipient with no account, the map already says that the owner sends the invite link out of band. The prior art does not show a better no-account path.
- **Conversion is not an always-on device.** It needs one owner device to come back one time before the deadline. Proton, MEGA and Keybase use the same rule. Bitwarden automatic confirmation needs an unlocked admin extension all the time. Do not copy it.
- **Only pattern A or A' completes an identity-bound E2EE share with the sharer online one time.** This needs a directory from email to contact code. A directory reopens the "no people directory" ruling (cipher-box-next#34 D6, finding F-6). The options brief turns on this fact.
- **A directory without a defence against key substitution repeats the Sync.com and Tresorit findings.** The real choices are key transparency (as Proton and Keybase do) or a fingerprint or trust-on-first-use check (as MEGA and Bitwarden do). Note that Proton Drive does not check its own KT for sharing.
- **Patterns E and F do not fit.** Security rule 3 closes pattern E. No product that we read uses a TEE for sharing, so a TEE has no prior art here and stays a last resort.

## 10. Open questions for the options brief

1. **Directory trust.** Key transparency (who audits; where the root anchor goes, for example IPNS or a public chain), or trust on first use with a fingerprint in the contact book, or both?
2. **Email-to-identity binding.** We did not read how a CipherBox identity relates to the login email. Can the auth provider give a signed claim that binds a verified email to the identity key, as a Keybase proof does?
3. **Enumeration.** A Proton lookup tells a logged-in sharer whether an email has an account. What rate limits and enumeration limits does a CipherBox lookup need, and can a VRF index hide the email set from auditors? This is the map item "rate limits and enumeration limits of an email lookup".
4. **Pending share bound to an email.** When the recipient signs up later, does conversion bind to the typed email (as Proton does, through the directory) or stay a bearer claim from the invite link? What does a claim prove about the email?
5. **Expiry of a pending share.** Proton uses 60 days, Tresorit 30 days, Bitwarden 5 days. How does the link deadline map to a pending email share, and how does the owner revoke it? This is the map item "expiry and revocation of a share that waits for a recipient key".
6. **Who-shares-with-whom.** A directory lookup tells the server that the sharer asked for an email. Is that cost acceptable, or must the lookup be private?

## Limits of this research

- MEGA's own websites refused the fetcher. The MEGA findings come from MEGA source code and the 2015 MEGA key-authentication paper. We read only the abstract of [Backendal, Haller and Paterson](https://eprint.iacr.org/2022/959).
- We did not read the Tresorit whitepaper. It is behind a vendor link.
- The 2015 Sync.com whitepaper is a third-party mirror. Sync.com removed the original.
- The five-provider paper is by Hofmann and Truong (ETH Zurich, CCS 2024), not by the authors of the Nextcloud paper.
- The search for a KT check in the Proton Drive code was not exhaustive.
- We did not open the Bitwarden server file `UsersController.cs`. The route comes from a code-search hit.
- The Keybase "following" page returned 403.
