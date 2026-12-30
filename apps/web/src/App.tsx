import { useEffect, useState } from "react";
import { GAME_NAME, PROTOCOL_VERSION } from "@infinite-realm/shared";
import { AssetShowcaseView } from "./components/AssetShowcaseView";
import { EntityShowcaseView } from "./components/EntityShowcaseView";
import { PlayerCharacterShowcaseView } from "./components/PlayerCharacterShowcaseView";
import {
  AuthScreen,
  CharacterSelectScreen,
  LoadingScreen,
} from "./components/AuthAndCharacterScreens";
import { GameCanvas } from "./components/GameCanvas";
import { GameHUD } from "./components/GameHUD";
import { MultiplayerTestPanel } from "./components/MultiplayerTestPanel";
import { playerApi } from "./services/playerApi";
import { useGameStore } from "./stores/useGameStore";

type AppView =
  | "game"
  | "multiplayer-test"
  | "asset-showcase"
  | "player-showcase"
  | "entity-showcase";

function resolveViewFromHash(): AppView {
  if (window.location.hash === "#mp-test") return "multiplayer-test";
  if (window.location.hash === "#asset-showcase") return "asset-showcase";
  if (window.location.hash === "#player-showcase") return "player-showcase";
  if (window.location.hash === "#entity-showcase") return "entity-showcase";
  return "game";
}

function App() {
  const [view, setView] = useState<AppView>(resolveViewFromHash);
  const [bootstrapping, setBootstrapping] = useState(true);

  const screenStage = useGameStore((s) => s.screenStage);
  const loadedCharacter = useGameStore((s) => s.loadedCharacter);
  const setAuthSession = useGameStore((s) => s.setAuthSession);
  const setCharacters = useGameStore((s) => s.setCharacters);
  const setScreenStage = useGameStore((s) => s.setScreenStage);
  const clearAuthSession = useGameStore((s) => s.clearAuthSession);

  useEffect(() => {
    const onHashChange = () => setView(resolveViewFromHash());
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  // Re-validate stored session token on page load (never trust stale token without GET /api/auth/me)
  useEffect(() => {
    let active = true;
    const savedToken = (() => {
      try {
        return sessionStorage.getItem("iro_auth_token");
      } catch {
        return null;
      }
    })();

    if (!savedToken) {
      setBootstrapping(false);
      return;
    }

    void (async () => {
      try {
        const [{ user }, { characters }] = await Promise.all([
          playerApi.getMe(savedToken),
          playerApi.listCharacters(savedToken),
        ]);
        if (!active) return;
        setAuthSession(user, savedToken);
        setCharacters(characters);
        setScreenStage("CHARACTER_SELECT");
      } catch {
        if (!active) return;
        clearAuthSession();
      } finally {
        if (active) setBootstrapping(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [setAuthSession, setCharacters, setScreenStage, clearAuthSession]);

  const switchView = (next: AppView) => {
    setView(next);
    window.location.hash =
      next === "multiplayer-test"
        ? "#mp-test"
        : next === "asset-showcase"
          ? "#asset-showcase"
          : next === "player-showcase"
            ? "#player-showcase"
            : next === "entity-showcase"
              ? "#entity-showcase"
              : "";
  };

  if (view === "entity-showcase") {
    return <EntityShowcaseView onBackToGame={() => switchView("game")} />;
  }

  if (view === "player-showcase") {
    return <PlayerCharacterShowcaseView onBackToGame={() => switchView("game")} />;
  }

  if (view === "asset-showcase") {
    return <AssetShowcaseView onBackToGame={() => switchView("game")} />;
  }

  if (view === "multiplayer-test") {
    return (
      <div className="app-shell">
        <header className="hero">
          <p className="eyebrow">Internal Verification · Protocol v{PROTOCOL_VERSION}</p>
          <h1>{GAME_NAME}</h1>
          <nav className="nav-tabs" aria-label="View switch">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => switchView("game")}
            >
              Quay lại thế giới 3D
            </button>
          </nav>
        </header>
        <main>
          <MultiplayerTestPanel />
        </main>
      </div>
    );
  }

  // Strict Gate: Game World NEVER mounts before character data is fully loaded from PostgreSQL backend!
  if (bootstrapping) {
    return <LoadingScreen label="Đang kiểm tra phiên đăng nhập..." />;
  }

  if (screenStage === "AUTH") {
    return <AuthScreen />;
  }

  if (screenStage === "CHARACTER_SELECT") {
    return <CharacterSelectScreen />;
  }

  if (screenStage === "LOADING_WORLD" || !loadedCharacter) {
    return <LoadingScreen label="Đang đồng bộ nhân vật, túi đồ, trang bị và nhiệm vụ..." />;
  }

  return (
    <main className="game-viewport">
      <GameCanvas key={loadedCharacter.id} />
      <GameHUD onOpenMultiplayerTest={() => switchView("multiplayer-test")} />
    </main>
  );
}

export default App;
