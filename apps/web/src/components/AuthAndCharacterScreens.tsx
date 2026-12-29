import { useState, type FormEvent } from "react";
import { GAME_NAME } from "@infinite-realm/shared";
import { ApiRequestError, playerApi } from "../services/playerApi";
import { useGameStore } from "../stores/useGameStore";

const CHARACTER_CLASSES = [
  { id: "Adventurer", label: "Adventurer", desc: "Cân bằng công thủ, thích ứng mọi tầng Aethelgard." },
  { id: "Swordsman", label: "Swordsman", desc: "Kiếm sĩ cận chiến tuyến đầu giàu sát thương." },
  { id: "Arcanist", label: "Arcanist", desc: "Pháp sư linh lực tinh thông kỹ năng Aether." },
  { id: "Guardian", label: "Guardian", desc: "Hộ vệ kiên cường bảo vệ đồng đội trước Boss." },
] as const;

export function ErrorNotification() {
  const authError = useGameStore((s) => s.authError);
  const setAuthError = useGameStore((s) => s.setAuthError);

  if (!authError) {
    return null;
  }

  return (
    <div className="auth-error-toast" data-testid="auth-error-notification" role="alert">
      <span>⚠ {authError}</span>
      <button type="button" onClick={() => setAuthError(null)} aria-label="Đóng thông báo lỗi">
        ✕
      </button>
    </div>
  );
}

export function LoadingScreen({ label = "Đang tải dữ liệu nhân vật từ PostgreSQL..." }: { readonly label?: string }) {
  return (
    <div className="auth-viewport" data-testid="world-loading-screen">
      <div className="auth-card loading-card">
        <div className="loading-spinner" aria-hidden="true" />
        <span className="auth-eyebrow">AETHELGARD REALM · FLOOR 1</span>
        <h2>{GAME_NAME}</h2>
        <p className="auth-sub">{label}</p>
      </div>
    </div>
  );
}

export function AuthScreen() {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [emailOrUsername, setEmailOrUsername] = useState("");
  const [password, setPassword] = useState("");

  const authLoading = useGameStore((s) => s.authLoading);
  const setAuthLoading = useGameStore((s) => s.setAuthLoading);
  const setAuthError = useGameStore((s) => s.setAuthError);
  const setAuthSession = useGameStore((s) => s.setAuthSession);
  const setCharacters = useGameStore((s) => s.setCharacters);
  const setScreenStage = useGameStore((s) => s.setScreenStage);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setAuthError(null);
    setAuthLoading(true);
    try {
      const session =
        mode === "register"
          ? await playerApi.register({ email, username, password })
          : await playerApi.login({ emailOrUsername, password });

      setAuthSession(session.user, session.token);
      const list = await playerApi.listCharacters(session.token);
      setCharacters(list.characters);
      setScreenStage("CHARACTER_SELECT");
    } catch (err) {
      const message =
        err instanceof ApiRequestError
          ? err.message
          : "Không thể xác thực tài khoản. Vui lòng thử lại.";
      setAuthError(message);
    } finally {
      setAuthLoading(false);
    }
  };

  return (
    <div className="auth-viewport" data-testid={mode === "login" ? "login-screen" : "register-screen"}>
      <ErrorNotification />
      <div className="auth-card">
        <span className="auth-eyebrow">MMORPG 3D ANIME FANTASY · FLOOR 1</span>
        <h1 className="auth-title">{GAME_NAME}</h1>
        <p className="auth-sub">
          {mode === "login"
            ? "Đăng nhập tài khoản để tiếp tục hành trình tại Aethelgard."
            : "Tạo tài khoản mới — dữ liệu nhân vật được lưu bền vững trên PostgreSQL."}
        </p>

        <div className="auth-mode-tabs" role="tablist">
          <button
            type="button"
            className={`auth-tab ${mode === "login" ? "auth-tab-active" : ""}`}
            data-testid="tab-login"
            onClick={() => {
              setMode("login");
              setAuthError(null);
            }}
          >
            Đăng nhập
          </button>
          <button
            type="button"
            className={`auth-tab ${mode === "register" ? "auth-tab-active" : ""}`}
            data-testid="tab-register"
            onClick={() => {
              setMode("register");
              setAuthError(null);
            }}
          >
            Đăng ký
          </button>
        </div>

        <form className="auth-form" onSubmit={handleSubmit}>
          {mode === "register" ? (
            <>
              <label className="auth-field">
                <span>Email</span>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="adventurer@aethelgard.io"
                  data-testid="register-email-input"
                />
              </label>
              <label className="auth-field">
                <span>Tên tài khoản (Username)</span>
                <input
                  type="text"
                  required
                  minLength={3}
                  maxLength={32}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="kirito_floor1"
                  data-testid="register-username-input"
                />
              </label>
            </>
          ) : (
            <label className="auth-field">
              <span>Email hoặc Tên tài khoản</span>
              <input
                type="text"
                required
                value={emailOrUsername}
                onChange={(e) => setEmailOrUsername(e.target.value)}
                placeholder="adventurer@aethelgard.io"
                data-testid="login-identifier-input"
              />
            </label>
          )}

          <label className="auth-field">
            <span>Mật khẩu (tối thiểu 8 ký tự)</span>
            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              data-testid={mode === "login" ? "login-password-input" : "register-password-input"}
            />
          </label>

          <button
            type="submit"
            className="dungeon-btn-primary auth-submit-btn"
            disabled={authLoading}
            data-testid={mode === "login" ? "login-submit-btn" : "register-submit-btn"}
          >
            {authLoading
              ? "Đang xác thực..."
              : mode === "login"
                ? "Đăng nhập vào Aethelgard"
                : "Tạo tài khoản & Bắt đầu"}
          </button>
        </form>
      </div>
    </div>
  );
}

export function CharacterSelectScreen() {
  const [creating, setCreating] = useState(false);
  const [charName, setCharName] = useState("");
  const [charClass, setCharClass] = useState<string>("Adventurer");

  const authUser = useGameStore((s) => s.authUser);
  const authToken = useGameStore((s) => s.authToken);
  const authLoading = useGameStore((s) => s.authLoading);
  const characters = useGameStore((s) => s.characters);
  const setAuthLoading = useGameStore((s) => s.setAuthLoading);
  const setAuthError = useGameStore((s) => s.setAuthError);
  const setCharacters = useGameStore((s) => s.setCharacters);
  const setLoadedCharacter = useGameStore((s) => s.setLoadedCharacter);
  const setScreenStage = useGameStore((s) => s.setScreenStage);
  const clearAuthSession = useGameStore((s) => s.clearAuthSession);

  const handleEnterWorld = async (characterId: string) => {
    if (!authToken) return;
    setAuthError(null);
    setScreenStage("LOADING_WORLD");
    try {
      const { character } = await playerApi.loadCharacter(authToken, characterId);
      setLoadedCharacter(character);
      setScreenStage("IN_GAME");
    } catch (err) {
      setScreenStage("CHARACTER_SELECT");
      setAuthError(
        err instanceof ApiRequestError ? err.message : "Không thể tải dữ liệu nhân vật.",
      );
    }
  };

  const handleCreate = async (event: FormEvent) => {
    event.preventDefault();
    if (!authToken) return;
    setAuthError(null);
    setAuthLoading(true);
    try {
      await playerApi.createCharacter(authToken, { name: charName, className: charClass });
      const list = await playerApi.listCharacters(authToken);
      setCharacters(list.characters);
      setCharName("");
      setCreating(false);
    } catch (err) {
      setAuthError(err instanceof ApiRequestError ? err.message : "Không thể tạo nhân vật mới.");
    } finally {
      setAuthLoading(false);
    }
  };

  const handleDelete = async (characterId: string) => {
    if (!authToken) return;
    setAuthError(null);
    setAuthLoading(true);
    try {
      await playerApi.deleteCharacter(authToken, characterId);
      const list = await playerApi.listCharacters(authToken);
      setCharacters(list.characters);
    } catch (err) {
      setAuthError(err instanceof ApiRequestError ? err.message : "Không thể xóa nhân vật.");
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = async () => {
    if (authToken) {
      await playerApi.logout(authToken).catch(() => {});
    }
    clearAuthSession();
  };

  return (
    <div className="auth-viewport" data-testid="character-select-screen">
      <ErrorNotification />
      <div className="char-select-card">
        <header className="char-select-header">
          <div>
            <span className="auth-eyebrow">CHARACTER SELECTION · {authUser?.username}</span>
            <h2>Chọn Nhân Vật ({characters.length}/4)</h2>
          </div>
          <div className="char-select-header-actions">
            {characters.length < 4 ? (
              <button
                type="button"
                className="dungeon-btn-primary"
                data-testid="open-create-char-btn"
                onClick={() => setCreating((v) => !v)}
              >
                {creating ? "Đóng tạo mới" : "+ Tạo nhân vật"}
              </button>
            ) : null}
            <button
              type="button"
              className="dungeon-btn-secondary"
              data-testid="char-select-logout-btn"
              onClick={handleLogout}
            >
              Đăng xuất
            </button>
          </div>
        </header>

        {creating ? (
          <form className="char-create-form" data-testid="character-create-form" onSubmit={handleCreate}>
            <label className="auth-field">
              <span>Tên nhân vật (3–24 ký tự)</span>
              <input
                type="text"
                required
                minLength={3}
                maxLength={24}
                value={charName}
                onChange={(e) => setCharName(e.target.value)}
                placeholder="AethelHero"
                data-testid="create-char-name-input"
              />
            </label>
            <div className="char-class-grid">
              {CHARACTER_CLASSES.map((cls) => (
                <button
                  key={cls.id}
                  type="button"
                  className={`char-class-pill ${charClass === cls.id ? "char-class-pill-active" : ""}`}
                  onClick={() => setCharClass(cls.id)}
                >
                  <strong>{cls.label}</strong>
                  <span>{cls.desc}</span>
                </button>
              ))}
            </div>
            <button
              type="submit"
              className="dungeon-btn-gold"
              disabled={authLoading}
              data-testid="create-char-submit-btn"
            >
              {authLoading ? "Đang khởi tạo..." : "Xác nhận Tạo Nhân Vật"}
            </button>
          </form>
        ) : null}

        {characters.length === 0 ? (
          <div className="char-empty-box" data-testid="char-empty-state">
            <p>Tài khoản chưa có nhân vật nào. Hãy nhấn <strong>+ Tạo nhân vật</strong> để bước vào Floor 1 — Aethelgard!</p>
          </div>
        ) : (
          <div className="char-card-list" data-testid="character-list">
            {characters.map((ch) => (
              <div key={ch.id} className="char-item-card" data-testid={`character-card-${ch.name}`}>
                <div className="char-item-info">
                  <div className="char-item-top">
                    <strong>{ch.name}</strong>
                    <span className="char-lv-badge">LV.{ch.level}</span>
                    <span className="char-class-tag">{ch.className}</span>
                  </div>
                  <div className="char-item-meta">
                    <span>Khu vực: {ch.zoneId}</span>
                    <span>Gold: {ch.gold}</span>
                  </div>
                </div>
                <div className="char-item-actions">
                  <button
                    type="button"
                    className="dungeon-btn-primary"
                    data-testid={`enter-world-btn-${ch.name}`}
                    onClick={() => void handleEnterWorld(ch.id)}
                  >
                    Vào Thế Giới 3D
                  </button>
                  <button
                    type="button"
                    className="dungeon-mini-btn dungeon-mini-btn-danger"
                    data-testid={`delete-char-btn-${ch.name}`}
                    disabled={authLoading}
                    onClick={() => void handleDelete(ch.id)}
                  >
                    Xóa
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
