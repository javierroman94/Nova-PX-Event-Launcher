# Phase 3 — Outstanding notice review

Current evidence: commit e731726, distribution run 48974627751, artifact 16616792431. Supersedes the original 39-entry register. No release approval implied.

## Accepted documentary notices (10 of original 39)
assert-plus 1.0.0; r-efi 5.3.0 and 7.2.0; alloc-stdlib 0.3.0; dlopen2 0.8.2; dlopen2_derive 0.4.3; jni-sys-macros 0.4.1; webview2-com 0.39.1; webview2-com-macros 0.8.1; webview2-com-sys 0.39.1. Evidence: runs 48937027232 and 48970460317.

## Two additional original notices

- `selectors 0.41.0`: the published crate's MPL-2.0 header matches the [exact Stylo revision](https://github.com/servo/stylo/blob/34d25f741765a0bdb894f8271852e633299352d8/selectors/lib.rs). The report includes the original header and the corresponding crate source URL.
- `libappindicator-sys 0.10.0`: the packaged Cargo VCS revision points to an [original MIT grant](https://github.com/tauri-apps/libappindicator-rs/blob/d9cfa26a20f9f1f91869d0253acd7d5adeda9999/LICENSE-MIT) with copyright attribution. The existing upstream review pipeline verifies its SHA-256.

## Android Rust wrappers

The exact upstream revisions for `ndk 0.9.0` and `ndk-context 0.1.1`
provide the Apache-2.0 text as a declared license option. The review pipeline
includes that original text for both crates. The separate `ndk-sys` crate
contains generated SDK bindings and remains in scope review.

## Local npm replacements

The repository now supplies independent MIT implementations for
`checksum` and `lazy-val`. Both are installed from the tracked `vendor/`
directories, and their licenses are included in the installed packages.
MCLC keeps its callback checksum API, and Electron's updater and builder
keep the lazy-value getter, setter and retry behavior.

## Remaining 23 entries
- npm: tr46 0.0.3. whatwg-url 5 uses tr46's legacy positional API in the Microsoft authentication dependency chain.
- Other Rust: winapi-i686-pc-windows-gnu 0.4.0, winapi-x86_64-pc-windows-gnu 0.4.0. The Rust source headers identify the dual license. Scope for the bundled GNU import libraries remains to be confirmed.
- SDK family: block2 0.6.2, dispatch2 0.3.1, objc2 0.6.5, objc2-encode 4.1.0, objc2-exception-helper 0.1.1; objc2-app-kit, objc2-cloud-kit, objc2-core-data, objc2-core-foundation, objc2-core-graphics, objc2-core-image, objc2-core-location, objc2-core-text, objc2-foundation, objc2-io-surface, objc2-quartz-core, objc2-ui-kit, objc2-user-notifications, objc2-web-kit (all 0.3.2).
- Android: ndk-sys 0.6.0+11769913.

## Distribution boundary
Electron package.json files list does not explicitly include native-desktop or native. Tauri preview is private (publish=false); its redistribution is not approved. Do not equate Electron unpacked inspection with Tauri binary inspection. Windows x64 and Linux x64 filtered Cargo resolutions have zero objc2/NDK dependencies; macOS ARM64 has 12 objc2 and zero NDK. Ten SDK entries are outside these three resolved targets, not cleared for other targets or source redistribution. macOS x64 is configured for Electron packaging and has not been covered by the Rust target scope report. Retain the 23 unresolved entries in full-source review until evidence supports narrower clearance.

## Acceptance boundary
Issue #99 requires real authorized Java and Horizon startup, resource ownership and artifact/license verification. Green CI alone cannot satisfy these criteria. No release, merge, or phase 4 advancement authorized here.
