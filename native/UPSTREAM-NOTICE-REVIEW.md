# Upstream notice review — phase 3

Evidence: run 48937864642, artifact 16601148111, commit 5fb796e. All 33 recovered text SHA-256 values matched the artifact records. This is a documentary review, not a release approval.

## Reviewed full license grants (7 crate/version pairs)

| Crate | Version | License option | Upstream revision | SHA-256 |
|---|---|---|---|---|
| alloc-stdlib | 0.3.0 | BSD-3-Clause | 0a81fd6928ea3b33c8cd484aa4575d50ffb98012 | c0c56f26d9c051cac4d200c34c84e7ae9aaa853e01a982a1df08b09931e518ae |
| dlopen2 | 0.8.2 | MIT | cc80e4a0a90d499b677fdf7743699b4b3a43a989 | 39fa265207450e77c62e90c5594a06c085b655d8374c7ced4bf7894b6bd95dd2 |
| dlopen2_derive | 0.4.3 | MIT | cc80e4a0a90d499b677fdf7743699b4b3a43a989 | 39fa265207450e77c62e90c5594a06c085b655d8374c7ced4bf7894b6bd95dd2 |
| jni-sys-macros | 0.4.1 | MIT | 64d77b7a5f119d7b55b4e2c169a4668067ff59e6 | 1d85bd754b04ceec93e98e890edd1fa3c6a22e81bcb32135806beeccefa51cd1 |
| webview2-com | 0.39.1 | MIT | edc2caf886175ccaebe86078c9cfe1ae2a187328 | 0dcf41516e608bbcb6cdc5229feb7b86fe4a643b85e7df251133c93408fdac73 |
| webview2-com-macros | 0.8.1 | MIT | dffa41a8a46d3f5565eefbff2de57d38d399f158 | 0dcf41516e608bbcb6cdc5229feb7b86fe4a643b85e7df251133c93408fdac73 |
| webview2-com-sys | 0.39.1 | MIT | edc2caf886175ccaebe86078c9cfe1ae2a187328 | 0dcf41516e608bbcb6cdc5229feb7b86fe4a643b85e7df251133c93408fdac73 |

## Remaining review

19 objc2-family crates: upstream LICENSE.md is a policy statement, not a full grant. It also explicitly raises uncertainty about redistribution of Apple SDK-derived bindings. Preserve that statement and review applicable Apple terms, copyright and actual shipped scope. Do not clear these entries automatically.

3 NDK crates: upstream MIT text lacks a copyright attribution; Apache text also recovered. Confirm attribution and Android SDK/NDK-derived materials before clearance.

7 crates/packages with no upstream file: checksum, lazy-val, tr46, libappindicator-sys, selectors, winapi-i686-pc-windows-gnu, winapi-x86_64-pc-windows-gnu. Keep open.

Total 29 remain after the 7 reviewed grants are incorporated and validated. Actual distribution obligations and gameplay acceptance remain separate.
