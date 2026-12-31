import type { BoxCollider, CylinderCollider, WalkablePlatform } from "../physics/GroundPhysics";

export type CityDistrictId =
  | "CENTRAL_PLAZA"
  | "GATE_DISTRICT"
  | "CRAFTING_DISTRICT"
  | "COMMERCIAL_DISTRICT"
  | "GUILD_DISTRICT"
  | "RESIDENTIAL_DISTRICT"
  | "CATHEDRAL_DISTRICT"
  | "ROYAL_DISTRICT";

export type CityBuildingArchetype =
  | "MEDIEVAL_HOUSE"
  | "MULTI_FLOOR_TOWNHOUSE"
  | "SHOP"
  | "INN"
  | "BLACKSMITH_WORKSHOP"
  | "GUILD_HALL"
  | "WATCH_TOWER"
  | "CASTLE_KEEP"
  | "RELIGIOUS_CHAPEL"
  | "WAREHOUSE";

export type CityRoofStyle =
  | "GABLE"
  | "HIPPED"
  | "SPIRE"
  | "DOME"
  | "BATTLEMENT"
  | "SHED";

export type CityMaterialKey =
  | "limestone_ivory"
  | "plaster_timber"
  | "stone_dark"
  | "cobble_plaza"
  | "cobble_road"
  | "roof_crimson"
  | "roof_royal_blue"
  | "roof_ochre"
  | "roof_emerald"
  | "roof_slate"
  | "timber_dark"
  | "gold_trim"
  | "window_warm"
  | "stained_glass"
  | "magic_cyan"
  | "water_fountain"
  | "forge_brick"
  | "forge_ember"
  | "awning_crimson"
  | "awning_gold"
  | "banner_royal"
  | "clock_face"
  | "foliage_city"
  | "blossom_city";

export type CityLODLevel = 0 | 1 | 2;

export interface CityBounds2D {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
}

export interface CityDistrictDef {
  readonly id: CityDistrictId;
  readonly name: string;
  readonly displayName: string;
  readonly role: string;
  readonly bounds: CityBounds2D;
  readonly centerX: number;
  readonly centerZ: number;
  readonly primaryRoofMat: CityMaterialKey;
  readonly secondaryRoofMat: CityMaterialKey;
  readonly wallMat: CityMaterialKey;
  readonly isPlayableCore: boolean;
}

export interface CityBuildingSpec {
  readonly id: string;
  readonly districtId: CityDistrictId;
  readonly archetype: CityBuildingArchetype;
  readonly x: number;
  readonly z: number;
  readonly width: number;
  readonly depth: number;
  readonly floors: number;
  readonly floorHeight: number;
  readonly rotY: number;
  readonly roofStyle: CityRoofStyle;
  readonly roofMat: CityMaterialKey;
  readonly wallMat?: CityMaterialKey;
  readonly hasAwning?: boolean;
  readonly hasBalcony?: boolean;
  readonly hasChimney?: boolean;
  readonly hasDormers?: boolean;
  readonly hasTowerAnnex?: boolean;
  readonly hasButtresses?: boolean;
  readonly castShadow?: boolean;
  readonly registerCollider?: boolean;
  readonly colliderId?: string;
}

export type CityLandmarkKind =
  | "GRAND_CASTLE"
  | "CATHEDRAL"
  | "CLOCK_TOWER"
  | "SUN_FOUNTAIN"
  | "MAIN_MARKET_HALL"
  | "NORTH_GATE"
  | "DEFENSIVE_WALLS"
  | "OVERLOOK_TERRACE"
  | "CITY_HALL"
  | "DAWN_OBELISK";

export interface CityLandmarkSpec {
  readonly id: string;
  readonly name: string;
  readonly kind: CityLandmarkKind;
  readonly districtId: CityDistrictId;
  readonly x: number;
  readonly z: number;
  readonly rotY?: number;
  readonly scale?: number;
  readonly isPlayableCore?: boolean;
}

export interface CityStreetSpec {
  readonly id: string;
  readonly kind: "GRAND_AVENUE" | "DISTRICT_ROAD" | "ALLEY" | "PLAZA" | "STAIRS" | "BRIDGE";
  readonly districtId: CityDistrictId;
  readonly x: number;
  readonly z: number;
  readonly width: number;
  readonly length: number;
  readonly y?: number;
  readonly rotY?: number;
  readonly radius?: number;
  readonly mat?: CityMaterialKey;
}

export interface CityInteriorSlot {
  readonly id: string;
  readonly buildingId: string;
  readonly districtId: CityDistrictId;
  readonly displayName: string;
  readonly doorX: number;
  readonly doorY: number;
  readonly doorZ: number;
  readonly facingYaw: number;
  readonly interiorType: "GUILD" | "INN" | "FORGE" | "LIBRARY" | "MARKET" | "CATHEDRAL" | "CASTLE";
  readonly enabledInRuntime: boolean;
}

export interface CityColliderSpec {
  readonly playableBoxes: readonly BoxCollider[];
  readonly playableCylinders: readonly CylinderCollider[];
  readonly playablePlatforms: readonly WalkablePlatform[];
  readonly plannedOuterColliderCount: number;
}

export interface CityDefinition {
  readonly id: string;
  readonly floorId: string;
  readonly mapId: string;
  readonly name: string;
  readonly seed: number;
  readonly footprintWidth: number;
  readonly footprintDepth: number;
  readonly bounds: CityBounds2D;
  readonly lodDistances: { readonly lod0: number; readonly lod1: number };
  readonly districts: readonly CityDistrictDef[];
  readonly landmarks: readonly CityLandmarkSpec[];
  readonly buildings: readonly CityBuildingSpec[];
  readonly streets: readonly CityStreetSpec[];
  readonly interiors: readonly CityInteriorSlot[];
  readonly colliders: CityColliderSpec;
}

export interface CityDistrictStats {
  readonly id: CityDistrictId;
  readonly name: string;
  readonly buildingCount: number;
  readonly meshCount: number;
  readonly activeLod: CityLODLevel;
}

export interface CityStats {
  readonly cityId: string;
  readonly name: string;
  readonly footprintWidth: number;
  readonly footprintDepth: number;
  readonly districtCount: number;
  readonly landmarkCount: number;
  readonly buildingCount: number;
  readonly streetCount: number;
  readonly interiorSlotCount: number;
  readonly meshCount: number;
  readonly instanceCount: number;
  readonly materialCount: number;
  readonly textureCount: number;
  readonly playableColliderCount: number;
  readonly plannedOuterColliderCount: number;
  readonly activeLodCounts: { readonly lod0: number; readonly lod1: number; readonly lod2: number };
  readonly districts: readonly CityDistrictStats[];
}
