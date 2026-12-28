import { defineCloudflareConfig } from "@opennextjs/cloudflare";
import staticAssetsIncrementalCache from "@opennextjs/cloudflare/overrides/incremental-cache/static-assets-incremental-cache";

// Les pages qui lisent la base sont dynamiques : aucun cache ISR payant n'est nécessaire.
export default defineCloudflareConfig({
  incrementalCache: staticAssetsIncrementalCache,
});
