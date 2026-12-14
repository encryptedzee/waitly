import { defineCloudflareConfig } from "@opennextjs/cloudflare";
import staticAssetsIncrementalCache from "@opennextjs/cloudflare/overrides/incremental-cache/static-assets-incremental-cache";

// Read-only cache for pre-rendered pages; no R2 or paid resources provisioned.
// Dynamic, owner-specific routes retain their existing no-store policies.
export default defineCloudflareConfig({
  incrementalCache: staticAssetsIncrementalCache,
});
