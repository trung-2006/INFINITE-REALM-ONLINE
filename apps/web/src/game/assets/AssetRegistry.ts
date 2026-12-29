import { DEFAULT_ASSET_MANIFEST } from "./config/AssetManifest";
import type { AssetCategory, AssetManifestEntry } from "./types/Asset.types";

/**
 * Central registry mapping assetId -> verified AssetManifestEntry.
 * Rejects duplicate IDs and supports category / zone queries for Zone-based streaming.
 */
export class AssetRegistry {
  private readonly entries = new Map<string, AssetManifestEntry>();

  constructor(initialEntries: readonly AssetManifestEntry[] = DEFAULT_ASSET_MANIFEST) {
    for (const entry of initialEntries) {
      this.register(entry);
    }
  }

  public register(entry: AssetManifestEntry, overwrite = false): void {
    if (!overwrite && this.entries.has(entry.id)) {
      throw new Error(`[AssetRegistry] Duplicate assetId "${entry.id}"`);
    }
    this.entries.set(entry.id, entry);
  }

  public get(assetId: string): AssetManifestEntry | undefined {
    return this.entries.get(assetId);
  }

  public getRequired(assetId: string): AssetManifestEntry {
    const entry = this.entries.get(assetId);
    if (!entry) {
      throw new Error(`[AssetRegistry] Unknown assetId "${assetId}"`);
    }
    return entry;
  }

  public has(assetId: string): boolean {
    return this.entries.has(assetId);
  }

  public listAll(): readonly AssetManifestEntry[] {
    return Array.from(this.entries.values());
  }

  public listByCategory(category: AssetCategory): readonly AssetManifestEntry[] {
    return this.listAll().filter((e) => e.category === category);
  }

  public listByZone(zoneId: string): readonly AssetManifestEntry[] {
    return this.listAll().filter((e) => e.zones.includes(zoneId));
  }

  public getCount(): number {
    return this.entries.size;
  }
}
