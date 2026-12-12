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
| Local source hashes and non-overlapping roots | verify and plan_preparation | unit coverage; real inputs pending |
| Complete resource preparation | prepare_local returns successful validated output | pending local integration |
| Schema 7, recorded output SHA-256 and bounded resource trees | validate_generated on real output | pending local integration |
| Authorized Java gameplay | local evidence of startup and orderly shutdown | pending |
| Authorized Horizon gameplay | local evidence of startup and orderly shutdown | pending |

Run the existing credential-free checks from the repository root:

```sh
cargo test --locked --manifest-path native/Cargo.toml
cargo run --locked --manifest-path native/Cargo.toml -- smoke-horizon-download
cargo run --locked --manifest-path native/Cargo.toml -- smoke-horizon-install
```

The full resource preparation API is native-only; these CLI smoke commands do not
invoke it or prove gameplay. Do not substitute fixture files for official inputs.
Record only platform, commit, pinned version, test result, and sanitized failure
category. Do not publish generated game assets. Preserve source files and verify
their integrity after the local test. No automatic fallback or release approval.

Phase 3 remains open until real integration and gameplay evidence is recorded.
