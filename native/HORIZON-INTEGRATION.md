# Horizon integration acceptance — phase 3

Status: experimental, not approved for gameplay. Java remains the default.
Reference baseline: 1bb5ed6 (six PR workflows and push security passed).

## Local prerequisites

- An authorized local Minecraft 26.3 installation and corresponding official server JAR.
- Pinned Horizon v0.2.97 archive for the supported platform (Windows/Linux x86_64 or macOS arm64).
- A private, exclusive output directory separate from the source installation and server JAR.
- Explicit consent for preparation; Java 25 JDK is required by the preparer.
- No account tokens, game files, generated resources or private paths in logs, commits or CI artifacts.

## Acceptance matrix

| Check | Evidence required | Status |
| --- | --- | --- |
| Archive SHA-256 and size | smoke-horizon-download | CI validated |
| Isolated installation and duplicate-install rejection | smoke-horizon-install | CI validated |
| Client and preparer help probes | NOVA_HORIZON_PROCESS PASS and NOVA_HORIZON_PREPARE_PROBE PASS | CI validated |
| Local source hashes and non-overlapping roots | verify and plan_preparation | Windows passed with the historical Mojang revision |
| Complete resource preparation | prepare_local returns successful validated output | Windows passed |
| Schema 7, recorded output SHA-256 and bounded resource trees | validate_generated on real output | Windows passed |
| Authorized Java gameplay | local evidence of startup and orderly shutdown | pending |
| Authorized Horizon gameplay | local evidence of startup and orderly shutdown | pending |

Run the existing credential-free checks from the repository root:

```sh
cargo test --locked --manifest-path native/Cargo.toml
cargo run --locked --manifest-path native/Cargo.toml -- smoke-horizon-download
cargo run --locked --manifest-path native/Cargo.toml -- smoke-horizon-install
```

The CLI exposes local preparation separately from the smoke tests. Run the
following only with inputs you are authorized to use, replacing the four
placeholders with absolute paths. Keep the existing Minecraft installation and
the official server JAR outside the private output directory.

```sh
cargo run --quiet --locked --manifest-path native/Cargo.toml -- prepare-horizon --confirmo-uso-local-autorizado ARCHIVE MINECRAFT_DIR SERVER_JAR PRIVATE_OUTPUT_DIR
```

Preparation reports a sanitized result and retains the workspace only after
validating schema 7 and generated hashes. Do not substitute fixture files for
official inputs or treat preparation as a gameplay test.
On Windows, use a short, private absolute output path. Deep paths can fail
the JDK launch probe inside the nested managed installation. Failure output
identifies the stage and error category without printing child output.
Record only platform, commit, pinned version, test result, and sanitized failure
category. Do not publish generated game assets. Preserve source files and verify
their integrity after the local test. No automatic fallback or release approval.

Phase 3 remains open until real integration and gameplay evidence is recorded.

## Windows local evidence — 2026-12-12

User-reported PowerShell results (exact tested commit not recorded):

- Electron and Tauri preview started; no fatal error in supplied console output.
- Java preflight, class fixture and Mojang arguments: PASS.
- Mojang 1.21.11 metadata, 75 libraries, native extraction and cache: PASS. Asset index contained 4593 unique entries; sample batch of 8 passed, not an exhaustive asset download.
- Minecraft 26.3 client SHA-1 matches pinned client. Official server download SHA-1 and size (62294556 bytes): PASS.
- Local version JSON SHA-1 matches the Mojang catalog entry reported by the user, but is not in the Horizon manifest allowlist. Upstream preparer compatibility remains unverified; do not relax pins based only on this observation.
- Real preparation, gameplay in both engines, exact tested commit and final distribution review remain pending. No release approval.

## Official manifest compatibility — 2026-12-12

The [Mojang catalog](https://piston-meta.mojang.com/mc/game/version_manifest_v2.json)
advertises SHA-1 `a49f7d618fe9028d0a983d6dc24c8194b0e5dfb7` for 26.3.
The downloaded bytes match that hash and the client and server hashes still
match Horizon's pins. The current asset index hash is
`4ae5e74d691076cb661cb15ddcc3f6a29cc231c1`.
[Horizon v0.2.97's preparer](https://github.com/horizon-rust/horizon/blob/v0.2.97/crates/horizon-prepare/src/artifacts.rs)
independently checks the exact manifest hash. In a fresh workspace it rejects
the current manifest. Nova reports this condition as `Unsupported` before
installation or execution.

Mojang still serves all five [pinned historical revisions](https://github.com/horizon-rust/horizon/blob/v0.2.97/research-lock.json).
Their bytes matched the pinned SHA-1 values and each declares the same client
and server hashes. A private, authorized 26.3 installation matching one of
these revisions is eligible for preparation preflight. Complete resource
preparation passed on Windows x64 using revision
`5df1795e16eea19d75b923d66ecca9ce183353c5` and its matching asset index
in an isolated copy. Nova validated schema 7, recorded output hashes and
resource trees. The exporter reported 21,489 resource files. The original
installation's manifest and client JAR retained their original SHA-1 values.
Authorized gameplay in both engines remains pending.

The pinned [Horizon account handoff](https://github.com/horizon-rust/horizon/blob/v0.2.97/docs/microsoft-account.md)
expects a temporary session file containing the Minecraft bearer token.
Nova's credential policy requires encrypted storage for bearer tokens. An
authenticated integration needs a handoff that keeps the token off disk or
accepts an encrypted session. Java remains the default with the existing
Microsoft flow in Electron.
