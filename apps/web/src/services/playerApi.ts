import type {
  AuthSessionResponse,
  AuthUserDTO,
  CharacterSummaryDTO,
  CharacterTutorialProgressDTO,
  EquipmentSlotDTO,
  FullCharacterSnapshotDTO,
  UpdateTutorialProgressPayloadDTO,
} from "@infinite-realm/shared";

const API_BASE = (import.meta.env.VITE_API_URL as string | undefined) ?? "http://localhost:3001";

export class ApiRequestError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "ApiRequestError";
    this.status = status;
    this.code = code;
  }
}

async function requestJson<T>(
  path: string,
  options: {
    readonly method?: string;
    readonly token?: string | null;
    readonly body?: unknown;
  } = {},
): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method: options.method ?? "GET",
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  } catch {
    throw new ApiRequestError(
      0,
      "NETWORK_ERROR",
      "Không thể kết nối máy chủ API (http://localhost:3001). Vui lòng kiểm tra backend.",
    );
  }

  const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) {
    throw new ApiRequestError(
      response.status,
      typeof data.error === "string" ? data.error : "API_ERROR",
      typeof data.message === "string" ? data.message : `Lỗi máy chủ (${response.status}).`,
    );
  }

  return data as T;
}

export const playerApi = {
  register(payload: { email: string; username: string; password: string }): Promise<AuthSessionResponse> {
    return requestJson<AuthSessionResponse>("/api/auth/register", {
      method: "POST",
      body: payload,
    });
  },

  login(payload: { emailOrUsername: string; password: string }): Promise<AuthSessionResponse> {
    return requestJson<AuthSessionResponse>("/api/auth/login", {
      method: "POST",
      body: payload,
    });
  },

  logout(token: string): Promise<{ status: string }> {
    return requestJson<{ status: string }>("/api/auth/logout", {
      method: "POST",
      token,
    });
  },

  getMe(token: string): Promise<{ user: AuthUserDTO }> {
    return requestJson<{ user: AuthUserDTO }>("/api/auth/me", {
      method: "GET",
      token,
    });
  },

  listCharacters(token: string): Promise<{ characters: CharacterSummaryDTO[] }> {
    return requestJson<{ characters: CharacterSummaryDTO[] }>("/api/characters", {
      method: "GET",
      token,
    });
  },

  createCharacter(
    token: string,
    payload: { name: string; className?: string },
  ): Promise<{ character: FullCharacterSnapshotDTO }> {
    return requestJson<{ character: FullCharacterSnapshotDTO }>("/api/characters", {
      method: "POST",
      token,
      body: payload,
    });
  },

  loadCharacter(token: string, characterId: string): Promise<{ character: FullCharacterSnapshotDTO }> {
    return requestJson<{ character: FullCharacterSnapshotDTO }>(`/api/characters/${characterId}`, {
      method: "GET",
      token,
    });
  },

  deleteCharacter(token: string, characterId: string): Promise<{ status: string }> {
    return requestJson<{ status: string }>(`/api/characters/${characterId}`, {
      method: "DELETE",
      token,
    });
  },

  savePositionAndVitals(
    token: string,
    characterId: string,
    payload: {
      mapId: string;
      zoneId: string;
      posX: number;
      posY: number;
      posZ: number;
      rotationY: number;
      currentHp: number;
      currentMp: number;
    },
  ): Promise<{ character: FullCharacterSnapshotDTO }> {
    return requestJson<{ character: FullCharacterSnapshotDTO }>(`/api/characters/${characterId}`, {
      method: "PATCH",
      token,
      body: payload,
    });
  },

  allocateAttribute(
    token: string,
    characterId: string,
    attribute: "str" | "vit" | "agi" | "dex",
  ): Promise<{ character: FullCharacterSnapshotDTO }> {
    return requestJson<{ character: FullCharacterSnapshotDTO }>(
      `/api/characters/${characterId}/attributes/allocate`,
      { method: "POST", token, body: { attribute } },
    );
  },

  removeInventoryItem(
    token: string,
    characterId: string,
    slotIndex: number,
    quantity: number,
  ): Promise<{ character: FullCharacterSnapshotDTO }> {
    return requestJson<{ character: FullCharacterSnapshotDTO }>(
      `/api/characters/${characterId}/inventory/remove`,
      { method: "POST", token, body: { slotIndex, quantity } },
    );
  },

  useInventoryItem(
    token: string,
    characterId: string,
    slotIndex: number,
    requestId?: string,
  ): Promise<{ character: FullCharacterSnapshotDTO }> {
    const generatedId =
      requestId ??
      (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `rest_pot_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`);
    return requestJson<{ character: FullCharacterSnapshotDTO }>(
      `/api/characters/${characterId}/inventory/use`,
      { method: "POST", token, body: { slotIndex, requestId: generatedId } },
    );
  },

  equipItem(
    token: string,
    characterId: string,
    itemId: string,
    slot?: EquipmentSlotDTO,
  ): Promise<{ character: FullCharacterSnapshotDTO }> {
    return requestJson<{ character: FullCharacterSnapshotDTO }>(
      `/api/characters/${characterId}/equipment/equip`,
      { method: "POST", token, body: { itemId, slot } },
    );
  },

  unequipSlot(
    token: string,
    characterId: string,
    slot: EquipmentSlotDTO,
  ): Promise<{ character: FullCharacterSnapshotDTO }> {
    return requestJson<{ character: FullCharacterSnapshotDTO }>(
      `/api/characters/${characterId}/equipment/unequip`,
      { method: "POST", token, body: { slot } },
    );
  },

  acceptQuest(
    token: string,
    characterId: string,
    questId: string,
  ): Promise<{ character: FullCharacterSnapshotDTO }> {
    return requestJson<{ character: FullCharacterSnapshotDTO }>(
      `/api/characters/${characterId}/quests/${questId}/accept`,
      { method: "POST", token },
    );
  },

  claimQuestReward(
    token: string,
    characterId: string,
    questId: string,
  ): Promise<{ character: FullCharacterSnapshotDTO }> {
    return requestJson<{ character: FullCharacterSnapshotDTO }>(
      `/api/characters/${characterId}/quests/${questId}/claim`,
      { method: "POST", token },
    );
  },

  claimDungeonReward(
    token: string,
    characterId: string,
    instanceId: string,
  ): Promise<{ character: FullCharacterSnapshotDTO }> {
    return requestJson<{ character: FullCharacterSnapshotDTO }>(
      `/api/characters/${characterId}/dungeon/claim`,
      { method: "POST", token, body: { instanceId } },
    );
  },

  getTutorialProgress(
    token: string,
    characterId: string,
  ): Promise<{ tutorialProgress: CharacterTutorialProgressDTO }> {
    return requestJson<{ tutorialProgress: CharacterTutorialProgressDTO }>(
      `/api/characters/${characterId}/tutorial`,
      { method: "GET", token },
    );
  },

  updateTutorialProgress(
    token: string,
    characterId: string,
    payload: UpdateTutorialProgressPayloadDTO,
  ): Promise<{ tutorialProgress: CharacterTutorialProgressDTO }> {
    return requestJson<{ tutorialProgress: CharacterTutorialProgressDTO }>(
      `/api/characters/${characterId}/tutorial`,
      { method: "PATCH", token, body: payload },
    );
  },
};
