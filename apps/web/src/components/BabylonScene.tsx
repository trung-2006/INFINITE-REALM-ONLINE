import { useEffect, useRef } from "react";
import {
  ArcRotateCamera,
  Color3,
  Color4,
  DirectionalLight,
  Engine,
  HemisphericLight,
  MeshBuilder,
  Scene,
  StandardMaterial,
  Vector3,
} from "@babylonjs/core";
import { useGameStore } from "../store/useGameStore";

export function BabylonScene() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const setEngineStatus = useGameStore((state) => state.setEngineStatus);
  const setSceneInfo = useGameStore((state) => state.setSceneInfo);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return undefined;
    }

    let engine: Engine | null = null;
    let scene: Scene | null = null;

    try {
      engine = new Engine(canvas, true, {
        preserveDrawingBuffer: true,
        stencil: true,
        antialias: true,
      });

      scene = new Scene(engine);
      scene.clearColor = new Color4(0.04, 0.05, 0.12, 1);

      const camera = new ArcRotateCamera(
        "camera",
        -Math.PI / 2,
        Math.PI / 3.2,
        9,
        Vector3.Zero(),
        scene,
      );
      camera.attachControl(canvas, true);
      camera.lowerRadiusLimit = 4;
      camera.upperRadiusLimit = 20;
      camera.wheelPrecision = 30;

      const hemiLight = new HemisphericLight("hemiLight", new Vector3(0, 1, 0), scene);
      hemiLight.intensity = 0.85;
      hemiLight.diffuse = new Color3(0.75, 0.85, 1);
      hemiLight.groundColor = new Color3(0.15, 0.12, 0.25);

      const dirLight = new DirectionalLight("dirLight", new Vector3(-1, -2, -1), scene);
      dirLight.position = new Vector3(5, 10, 5);
      dirLight.intensity = 0.7;

      const ground = MeshBuilder.CreateGround(
        "ground",
        { width: 14, height: 14, subdivisions: 2 },
        scene,
      );
      const groundMat = new StandardMaterial("groundMat", scene);
      groundMat.diffuseColor = new Color3(0.12, 0.16, 0.28);
      groundMat.specularColor = new Color3(0.05, 0.05, 0.08);
      ground.material = groundMat;

      const pedestal = MeshBuilder.CreateCylinder(
        "pedestal",
        { height: 0.6, diameter: 2.4, tessellation: 24 },
        scene,
      );
      pedestal.position.y = 0.3;
      const pedestalMat = new StandardMaterial("pedestalMat", scene);
      pedestalMat.diffuseColor = new Color3(0.2, 0.22, 0.35);
      pedestal.material = pedestalMat;

      const crystal = MeshBuilder.CreatePolyhedron("crystal", { type: 1, size: 1.1 }, scene);
      crystal.position.y = 1.6;
      const crystalMat = new StandardMaterial("crystalMat", scene);
      crystalMat.diffuseColor = new Color3(0.35, 0.65, 1);
      crystalMat.emissiveColor = new Color3(0.15, 0.35, 0.75);
      crystalMat.specularColor = new Color3(0.9, 0.95, 1);
      crystal.material = crystalMat;

      const ring = MeshBuilder.CreateTorus(
        "ring",
        { diameter: 3.2, thickness: 0.08, tessellation: 48 },
        scene,
      );
      ring.position.y = 1.6;
      const ringMat = new StandardMaterial("ringMat", scene);
      ringMat.emissiveColor = new Color3(0.3, 0.75, 1);
      ringMat.alpha = 0.75;
      ring.material = ringMat;

      setSceneInfo({ meshCount: scene.meshes.length });

      scene.onBeforeRenderObservable.add(() => {
        const dt = engine?.getDeltaTime() ?? 16;
        crystal.rotation.y += dt * 0.0008;
        crystal.position.y = 1.6 + Math.sin(performance.now() * 0.002) * 0.15;
        ring.rotation.x += dt * 0.0004;
        ring.rotation.z += dt * 0.0006;
      });

      engine.runRenderLoop(() => {
        scene?.render();
      });

      const handleResize = () => {
        engine?.resize();
      };
      window.addEventListener("resize", handleResize);

      setEngineStatus("ready");

      return () => {
        window.removeEventListener("resize", handleResize);
        scene?.dispose();
        engine?.dispose();
      };
    } catch (error) {
      console.error("[web] Babylon.js engine initialization failed:", error);
      setEngineStatus("error", error instanceof Error ? error.message : "Unknown error");
      scene?.dispose();
      engine?.dispose();
      return undefined;
    }
  }, [setEngineStatus, setSceneInfo]);

  return (
    <div className="scene-wrapper">
      <canvas ref={canvasRef} className="babylon-canvas" aria-label="Babylon.js 3D test scene" />
    </div>
  );
}
