import { useEffect, useState } from "react";
import { GAME_NAME, PROTOCOL_VERSION } from "@infinite-realm/shared";
import { GameCanvas } from "./components/GameCanvas";
import { GameHUD } from "./components/GameHUD";
import { MultiplayerTestPanel } from "./components/MultiplayerTestPanel";

type AppView = "game" | "multiplayer-test";

function resolveViewFromHash(): AppView {
  return window.location.hash === "#mp-test" ? "multiplayer-test" : "game";
}

function App() {
  const [view, setView] = useState<AppView>(resolveViewFromHash);

  useEffect(() => {
    const onHashChange = () => setView(resolveViewFromHash());
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  const switchView = (next: AppView) => {
    setView(next);
    window.location.hash = next === "multiplayer-test" ? "#mp-test" : "";
  };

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

  return (
    <main className="game-viewport">
      <GameCanvas />
      <GameHUD onOpenMultiplayerTest={() => switchView("multiplayer-test")} />
    </main>
  );
}

export default App;
