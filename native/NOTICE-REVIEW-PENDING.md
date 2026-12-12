# Phase 3 — Outstanding notice review

Evidence: distribution review run 48932233654, artifact 16598661636, commit a7c26fc. This is a review register, not a distribution license grant.

The npm collector reported missing notices for assert-plus 1.0.0, checksum 0.1.1, lazy-val 1.0.5 and tr46 0.0.3. The Rust reports contain 35 unique unresolved crate/version pairs (r-efi 7.2.0 occurs in both native and desktop reports).

| Crate | Version |
| --- | --- |
| alloc-stdlib | 0.3.0 |
| block2 | 0.6.2 |
| dispatch2 | 0.3.1 |
| dlopen2_derive | 0.4.3 |
| dlopen2 | 0.8.2 |
| jni-sys-macros | 0.4.1 |
| libappindicator-sys | 0.10.0 |
| ndk-context | 0.1.1 |
| ndk-sys | 0.6.0+11769913 |
| ndk | 0.9.0 |
| objc2-app-kit | 0.3.2 |
| objc2-cloud-kit | 0.3.2 |
| objc2-core-data | 0.3.2 |
| objc2-core-foundation | 0.3.2 |
| objc2-core-graphics | 0.3.2 |
| objc2-core-image | 0.3.2 |
| objc2-core-location | 0.3.2 |
| objc2-core-text | 0.3.2 |
| objc2-encode | 4.1.0 |
| objc2-exception-helper | 0.1.1 |
| objc2-foundation | 0.3.2 |
| objc2-io-surface | 0.3.2 |
| objc2-quartz-core | 0.3.2 |
| objc2-ui-kit | 0.3.2 |
| objc2-user-notifications | 0.3.2 |
| objc2-web-kit | 0.3.2 |
| objc2 | 0.6.5 |
| r-efi | 5.3.0 |
| r-efi | 7.2.0 |
| selectors | 0.41.0 |
| webview2-com-macros | 0.8.1 |
| webview2-com-sys | 0.39.1 |
| webview2-com | 0.39.1 |
| winapi-i686-pc-windows-gnu | 0.4.0 |
| winapi-x86_64-pc-windows-gnu | 0.4.0 |

Recovery must preserve version-specific upstream copyright and license texts, source identifiers and hashes. A generic SPDX license template is not sufficient to clear missing notices. Registry archives or exact upstream revisions must be inspected. Target-specific dependency reachability and actual shipped binaries must be reviewed separately. No unresolved item is waived by green development CI.

Phase 3 remains open; no gameplay acceptance or release approval is implied.
