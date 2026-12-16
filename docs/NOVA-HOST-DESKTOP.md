# NOVA Host in Desktop 2.0 (experimental)

The Tauri preview can administer a single local Nova Server instance using the
host-mode API introduced in [Nova Server PR #3](https://github.com/javierroman94/Nova-Server/pull/3).
No engine, server JAR, Python installation, external tunnel or deployment is bundled.

## Development setup

1. Obtain the Nova Server review branch and create a local instance following its
   `docs/nova-host.md`. The operator must review Minecraft's EULA independently.
2. Create a private text file outside the repository with a random 32–256-character
   printable ASCII token (no spaces). On Unix use file mode 0600; on Windows
   restrict access to your own user using the filesystem ACL. Do not commit it,
   share it, or place it in an instance folder. A newline at the end is permitted.
3. In the Nova Server shell, set its documented host-mode configuration and
   `NOVA_TOKEN` to that file's content. Bind only to 127.0.0.1. Start server.py.
4. In the launcher development shell, set `NOVA_HOST_ADMIN_TOKEN_FILE` to the
   absolute private file path. Set `NOVA_HOST_ADMIN_PORT` only if you changed
   the management port from 8080. Do not place the token itself in launcher
   environment variables or command arguments.
5. Run `cargo run --locked --manifest-path native-desktop/Cargo.toml`.
   Open Nova Host and select Connect / refresh (“Conectar / actualizar”).
   Explicitly confirm each start, stop or restart.

The bridge uses a fixed IPv4 loopback destination, no proxy, no redirects,
bounded response bodies, strict action validation and an authenticated
host-mode capability check. It reads the credential only inside the native
process. A local machine under hostile control is outside this security model;
do not run untrusted JARs or binaries. Do not forward the management port.
The UI only shows process status, memory, cumulative CPU time and bounded
read-only logs; it does not verify readiness to accept Minecraft connections.
Stop timeouts are not retried automatically; the operator must inspect status.

## Verification and outstanding gates

- Native fixture tests check invalid input and refusal to follow a redirect.
- Desktop UI smoke checks navigation, literal logs, state-dependent controls
  and unconfirmed actions. No automatic request is sent on startup or in smoke.
- Real Java server validation remains pending; use an independently trusted
  server JAR, correct Java runtime and the host operator's EULA acceptance.
- Future: local instance creation and selection, tested backups and opt-in
  game-only tunnels. Android remains a separate proposal; investigate open
  upstream engines and their licenses before selecting a base. No Android
  code or third-party UI/assets have been imported.
