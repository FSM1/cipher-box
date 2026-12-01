# Can the login network give a key for an email, before and after sign-up

Research for FSM1/cipher-box#2557, under the wayfinder map FSM1/cipher-box#2556.

Date: 2026-12-01.

## Question

Can the Web3Auth / Torus login network give a third party a public key for an
email (a Web3Auth verifier id), before that person signs up and after? Can
CipherBox seal a grant to that key? What trust does that key give against key
substitution (cipher-box-next#34 F-6)?

## Method and sources

The SDK facts come from the SDK source at the versions that this repo pins. I
read the published package code. I did not call the live nodes, because a
lookup assigns a key (a write) and sends project identifiers to Web3Auth.

| Source                                                                                                           | Version   | What it shows                                                                                                                                |
| ---------------------------------------------------------------------------------------------------------------- | --------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `@toruslabs/torus.js`                                                                                            | 15.1.1    | `Torus.getPublicAddress`, `GetPubKeyOrKeyAssign`, `retrieveOrImportShare`, `getPostboxKey`, `getOrSetSapphireMetadataNonce`, `thresholdSame` |
| `@toruslabs/torus.js`                                                                                            | 15.1.1    | `GetOrSetTssDKGPubKey` (the TSS server share lookup)                                                                                         |
| `@tkey/tss`                                                                                                      | 15.1.0    | `TKeyTSS._initializeNewTSSKey`, `getTSSPub`, `importTssKey`, `getExtendedVerifierId`, `TorusServiceProvider.getTSSPubKey`                    |
| `@tkey/storage-layer-torus`                                                                                      | 15.1.0    | `TorusStorageLayer.setMetadata` / `getMetadata` (metadata encryption)                                                                        |
| `@web3auth/mpc-core-kit`                                                                                         | 3.5.0     | `handleNewUser`, `_UNSAFE_exportTssKey`, `getPubKey`, `_getPostBoxKey`, hashed factor key                                                    |
| `@toruslabs/fetch-node-details`                                                                                  | 14.2.0    | `NodeDetailManager.getNodeDetails` (node list source)                                                                                        |
| `@toruslabs/fnd-base`                                                                                            | 14.2.0    | Local Sapphire node list (fallback)                                                                                                          |
| `@toruslabs/constants`                                                                                           | 14.2.0    | `FND_SERVER`, metadata service URLs                                                                                                          |
| Web3Auth docs, [Wallet Pregeneration](https://docs.metamask.com/embedded-wallets/features/wallet-pregeneration/) | live page | The hosted pregeneration API returns "Core Kit/ SFA Key wallet addresses"                                                                    |
| Web3Auth docs, [Nodes and DKG](https://docs.metamask.com/embedded-wallets/infrastructure/nodes-and-dkg/)         | live page | Keys can be assigned before the owner logs in; retrieval needs more than half of the nodes honest                                            |

Repo sources: `packages/login/src/secret.ts`, `crates/engine/src/session.rs`,
`crates/core/src/kdf/mod.rs` (`enc_subkey`), `crates/core/src/suite/contact.rs`,
`apps/web/src/auth/coreKit.ts`, `apps/api/src/auth/services/identity-exchange.service.ts`,
`apps/api/src/auth/services/identity-subject.service.ts`, `blueprint/api.md`
("Identity and auth", "Contact exchange — no directory"), `CONTEXT.md`
("Contact code", "Encryption subkey"), ADR 0008, ADR 0058.

## Finding 1: CipherBox's verifier id is not the email

The Core Kit logs in with `loginWithJWT` against a CipherBox custom verifier.
CipherBox issues the JWT (ADR 0008 D1). The JWT `sub` is the `verifierId`.

`IdentitySubjectService.resolve(kind, identifier)` maps a provider identity to
a `subject_id`. At first sight it mints a random UUID. The map key is
`(kind, hash(identifier))`:

- For email OTP, the identifier is the email address.
- For Google, the identifier is the Google subject, not the email.
- For a wallet, the identifier is the wallet address.

Consequences:

- One email can map to two subjects: one for `email` and one for `google`.
  A method link (ADR 0058, ADR 0039 D1) points another provider identity at
  the same subject.
- A person who never signed in has no `subject_id`. So there is no verifier id
  to look up.
- A sharer cannot compute the verifier id from an email. Only the API can
  answer "email to subject". That answer is a people directory, and the API
  can substitute it. This is finding F-6 again, at the verifier id.

## Finding 2: the network lookup API, and what it returns

The API is `Torus.getPublicAddress(endpoints, nodePubs, {verifier, verifierId, extendedVerifierId?})`
in `@toruslabs/torus.js`. It sends the JSON-RPC method `GetPubKeyOrKeyAssign`
to every node. The call needs no token and no proof of identity.

- **Pre-generation works.** The nodes return the key, or assign one if the
  pair has none. The SDK relies on this: `TKeyTSS._initializeNewTSSKey` calls
  `getTSSPubKey(tag, 0)` for an extended verifier id that the nodes never saw,
  and uses the key that comes back. The response carries `is_new_key`. The
  Web3Auth "Nodes and DKG" page also states that the nodes can assign keys
  before the owner logs in, but that page describes the Torus network, not
  Sapphire by name.
- **Acceptance rule.** `thresholdSame` accepts a key when `floor(n/2) + 1`
  node responses are equal. The responses are plain JSON over HTTPS. They carry
  no signature that the client checks.
- **Two outputs.** The result has `oAuthKeyData` (the node DKG key) and
  `finalKeyData`. On Sapphire, `finalKeyData = oAuthKey + pubNonce`. The client
  takes `pubNonce` from the **first** node whose key matches the threshold key
  (one node), or else from the metadata service at `api.web3auth.io` (one
  party). No threshold covers the nonce.
- **The hosted pregeneration API** returns a wallet address ("Core Kit/ SFA
  Key wallet addresses"). The docs page shows no response schema. I did not
  confirm whether it also returns the public key coordinates. The SDK call
  above returns them.

With `extendedVerifierId = "<verifierId>\u0015<tssTag>\u0016<tssNonce>"`, the
same RPC returns the public key of the **TSS server share** for that tag and
nonce. For this lookup the client adds no nonce.

## Finding 3: no lookup returns the CipherBox identity key

`crates/engine/src/session.rs` adopts the Core Kit export
(`_UNSAFE_exportTssKey()`) directly as the secp256k1 identity key. The
encryption subkey derives from it through `kdf::enc_subkey`. So the
`identityPk` in a contact code is the Core Kit TSS public key.

How the TSS key forms (`TKeyTSS._initializeNewTSSKey`, called from Core Kit
`handleNewUser`):

1. At first login, the client makes a random device TSS share `tss2`.
2. The client fetches the server share public key `tss1Pub` (Finding 2,
   extended verifier id, nonce 0).
3. The TSS public key is the Lagrange combination of `tss1Pub` at index 1 and
   `tss2 * G` at index 2. The client stores it as `tssPolyCommits[tag][0]` in
   the tKey metadata.

Consequences:

- **Before sign-up**, the TSS key does not exist. Its value depends on a
  random share that the first login makes. The network cannot know it.
- **After sign-up**, the TSS public key lives only in the tKey metadata.
  `TorusStorageLayer.setMetadata` encrypts the metadata to the service provider
  key (the postbox key). A third party cannot read it. No node RPC returns it.
- So the network gives three keys, and none is the identity key:

| Key                                         | Before sign-up           | After sign-up        | Who holds the private key                                                                    |
| ------------------------------------------- | ------------------------ | -------------------- | -------------------------------------------------------------------------------------------- |
| Postbox (OAuth) key, `oAuthKeyData`         | Yes (assigned on lookup) | Yes, same key        | The user after login; a node threshold; any party that can mint a valid JWT for the verifier |
| SFA key, `finalKeyData`                     | Yes                      | Yes                  | As the postbox key; the nonce comes from one party                                           |
| TSS server share key (extended verifier id) | Yes                      | Yes                  | The nodes only; no user ever holds it                                                        |
| TSS key (CipherBox identity key)            | Does not exist           | No lookup returns it | The user (device share plus server share)                                                    |

## Finding 4: who can open a seal to the postbox key

`retrieveOrImportShare` returns the postbox key: `Torus.getPostboxKey` gives
the OAuth key for a v2 user. Core Kit keeps it in `state.postBoxKey`. Three
parties can get the private key:

1. **The user**, after any login.
2. **A majority of the nodes.** The nodes hold Shamir shares of it by design.
   The bundled fallback list has 5 Sapphire mainnet hosts, so 3 of 5; the live
   list is what the FND service returns.
3. **Any party that can mint a JWT the verifier accepts.** For CipherBox this
   is the CipherBox API, because the API signs the identity token with its own
   JWKS key (ADR 0008). The API mints a token for a subject, calls
   `retrieveShares`, and gets the postbox key.

So the CipherBox server can open a grant that a sharer seals direct to the
postbox key. The owner decides whether this conflicts with closed security
rule 3 of the map: Finding 5 shows that the same JWT mint already reaches the
login secret of an account with no recovery phrase. The difference is that a
postbox seal stays open to the API after a recovery phrase too. The torus.js SDK also exposes
`importPrivateKey(..., overrideExistingKey: true)` under a valid JWT. I did not
confirm the node policy for an override of an existing key.

## Finding 5: the login trust today, for comparison

Core Kit `handleNewUser` makes the first factor key as
`getHashedPrivateKey(postBoxKey, hashedFactorNonce)` (the hashed factor). The
CipherBox web client calls `enableMFA` only in `enrollRecoveryPhrase`. That
call deletes the hashed factor.

- **Before a recovery phrase**, the postbox key alone gives the factor key.
  The factor key plus the server signatures give `_UNSAFE_exportTssKey`. So any
  party in Finding 4 can rebuild the login secret. This includes the CipherBox
  API through its JWT mint.
- **After a recovery phrase**, the postbox key alone is not enough. A party
  also needs a device factor or the phrase.

This is a reading of SDK source. I did not test it live. It is a property of
the current login, not of the email share. The options brief must state it,
because the brief compares a network-anchored binding with this baseline.

## Finding 6: who can lie about the public key

| Party                                | What it can do                                                                                                                                                                                                                                                                                 |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| One node                             | Lie about `pubNonce`, so it can shift `finalKeyData`. It cannot shift `oAuthKeyData` alone.                                                                                                                                                                                                    |
| Metadata service (`api.web3auth.io`) | Lie about `pubNonce` when no node returns one.                                                                                                                                                                                                                                                 |
| A node majority (3 of 5)             | Return any `oAuthKeyData` they choose. They can also open any postbox key.                                                                                                                                                                                                                     |
| Web3Auth the company                 | `NodeDetailManager.getNodeDetails` reads the node list from `api.web3auth.io/fnd-service`. The local list is only a fallback on error. All five Sapphire mainnet hosts are `node-N.node.web3auth.io`. So the company alone can direct the client to nodes it controls, and substitute any key. |
| CipherBox API                        | Map an email to a subject it chooses (Finding 1). Mint a JWT and get the postbox private key (Finding 4).                                                                                                                                                                                      |

I found no primary source that names the Sapphire node operators. The node
operator list on the older Web3Auth infrastructure page describes the legacy
network, so this research does not use it.

A design that reads the network key must read `oAuthKeyData`, not
`finalKeyData`. Otherwise one node can shift the key.

## How CipherBox could use a network key

### Option A: a network-signed binding, after sign-up

At login, the recipient signs `{identityPk, encSubkey}` with the postbox key.
The API stores this binding as untrusted data. A sharer computes the verifier
id, reads `oAuthKeyData` from the nodes, fetches the binding, and verifies it.

- Needs a verifier id that the sharer can compute from the email (for example
  a normalized email, or a fixed hash of it). Today's random `subject_id` does
  not allow it.
- Gives a contact code with no out-of-band exchange.
- Substitution is open to the CipherBox API (JWT mint), a node majority, and
  Web3Auth (node list). This equals the login trust before a recovery phrase.
  It is weaker than the login trust after a recovery phrase.
- The postbox key is a secp256k1 key, and the signature is a new use of it.
  Rule 4 puts all crypto in `crates/core`, so the host must hand the postbox
  private key (Core Kit `state.postBoxKey`) to the engine, as it hands the
  login secret now. The verify side needs the node lookup inside the engine
  or a host seam.

### Option B: seal direct to the postbox key, before sign-up

The sharer seals a pending grant to `oAuthKeyData` of a pre-assigned key. The
recipient opens it after the first login.

- The CipherBox API can open it (Finding 4), also after a recovery phrase.
  Only a move to an external issuer that CipherBox does not control removes
  the API. Then Google (or the OIDC issuer) and Web3Auth can still open it.
- The postbox key is secp256k1. `blueprint/core.md` seals to a person with
  HPKE over X25519. The only secp256k1 seal is the in-repo ECIES that ADR 0015
  keeps for the device-approval factor seal alone. So this option needs a new
  seal primitive or an ADR 0015 amendment.
- The TSS server share key is no option: no user ever holds its private key.

## Verdict

Yes, the network gives a key for a verifier id, before and after sign-up, with
no token: `GetPubKeyOrKeyAssign` assigns one on lookup. But the key is the
postbox (OAuth) key, never the CipherBox identity key, which is the Core Kit
TSS key with a client-random share. Under the CipherBox custom verifier, the
API can mint a JWT and get the postbox private key, so the API can open a
direct seal to it, also after a recovery phrase. Before sign-up, the network has no key that only the
recipient can open. After sign-up, the network can anchor a binding signature,
but the CipherBox API and Web3Auth can both forge it. The verifier id is also
an API-random subject, so an email lookup needs the API as a directory unless
the verifier id design changes.

## Open questions for the options brief

1. Does the owner accept the CipherBox API (the JWT issuer) and Web3Auth (the
   node list) as parties that can substitute a recipient key? This is equal to
   the login trust before a recovery phrase.
2. Must the verifier id become a fixed function of the normalized email? What
   does that do to Google (keyed by the Google subject), wallet logins, method
   links, and every existing account key? (The map allows a break of all
   staging data.)
3. Before sign-up there is no recipient-only key. Which mechanism holds a
   pending share for an email with no account: the invite link, a mailbox
   item that waits for the first login, or another design?
4. Live test, not done here: does a lookup on the CipherBox verifier assign a
   key before sign-up, and what rate limits and enumeration signal
   (`is_new_key`) does it give? A lookup also tells Web3Auth which verifier id
   the sharer asked about.
5. Do the nodes accept `importPrivateKey` with `overrideExistingKey` for an
   existing verifier id? If yes, a JWT minter can also re-key the postbox key.
6. Finding 5 says the CipherBox API can rebuild the login secret of an account
   with no recovery phrase. Is this a known, accepted residual of ADR 0008, or
   does it need its own ticket?
