// Public directory, controlled by repository review. No admin credentials or live status.
const servers = Object.freeze([]); // Add verified public game addresses only after deployment.
export function officialServers() {
  return { schemaVersion: 1, servers: servers.map(({ id, name, address, mc }) => ({ id, name, address, mc })) };
}
