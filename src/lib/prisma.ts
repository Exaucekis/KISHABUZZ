import { getCloudflareContext } from "@opennextjs/cloudflare";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

const globalForPrisma = globalThis as unknown as {
  __kishaBuzzPrisma?: PrismaClient;
};

function withConnectionParams(url: string) {
  if (!url) return url;
  const extra: string[] = [];
  if (!url.includes("connect_timeout=")) extra.push("connect_timeout=15");
  if (!url.includes("pool_timeout=")) extra.push("pool_timeout=30");
  if (url.includes("pooled.") && !url.includes("pgbouncer=")) extra.push("pgbouncer=true");
  if (!extra.length) return url;
  return `${url}${url.includes("?") ? "&" : "?"}${extra.join("&")}`;
}

function createClient() {
  const connectionString = withConnectionParams(process.env.DATABASE_URL || "");
  return new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
    // Workers limite à 6 les connexions sortantes simultanées par requête.
    adapter: new PrismaPg({ connectionString, max: 5 }),
  });
}

/**
 * Cloudflare Workers : une connexion ouverte pendant une requête ne peut pas servir à une autre.
 * Un client est donc créé par requête (clé : ExecutionContext). Ailleurs (next dev, scripts) :
 * singleton global. L'export `prisma` garde la même forme pour tous les appelants.
 */
const perRequestClients = new WeakMap<object, PrismaClient>();

function currentWorkersRequest(): object | undefined {
  if (process.env.NODE_ENV === "development") return undefined;
  try {
    return getCloudflareContext().ctx as object | undefined;
  } catch {
    return undefined;
  }
}

function getClient(): PrismaClient {
  const request = currentWorkersRequest();
  if (!request) return (globalForPrisma.__kishaBuzzPrisma ??= createClient());
  let client = perRequestClients.get(request);
  if (!client) {
    client = createClient();
    perRequestClients.set(request, client);
  }
  return client;
}

export const prisma = new Proxy({} as PrismaClient, {
  get(_target, property) {
    const client = getClient();
    const value = Reflect.get(client, property, client);
    return typeof value === "function" ? value.bind(client) : value;
  },
});
