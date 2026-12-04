import {
  Color3,
  FreeCamera,
  HemisphericLight,
  ImportMeshAsync,
  MeshBuilder,
  StandardMaterial,
  Texture,
  Tools,
  Vector2,
  Vector3,
} from "@babylonjs/core";
import { Engine } from "@babylonjs/core/Engines/engine.js";
import { Scene } from "@babylonjs/core/scene.js";
import { WaterMaterial } from "@babylonjs/materials/water/waterMaterial";
import "@babylonjs/loaders/glTF/index.js";
import { useEffect, useRef, useState } from "react";

const models = [
  "513573_dem_6697",
  "51357370_bldg_6697_op",
  "51357371_bldg_6697_op",
  "51357380_bldg_6697_op",
  "51357381_bldg_6697_op",
  "51357370_frn_6697_op",
  "51357380_frn_6697_op",
];

type CameraPosition = { x: number; y: number; z: number };

export function ExpoApp() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sceneRef = useRef<Scene | null>(null);
  const [initializationFailed, setInitializationFailed] = useState(false);
  const [cameraPosition, setCameraPosition] = useState<CameraPosition | null>(
    null,
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    return initialize(
      canvas,
      sceneRef,
      () => setInitializationFailed(true),
      setCameraPosition,
    );
  }, []);

  return (
    <>
      <canvas
        ref={canvasRef}
        className="canvas"
        tabIndex={0}
        hidden={initializationFailed}
      />
      {!initializationFailed && cameraPosition && (
        <div className="camera-position" aria-label="カメラの現在座標（m）">
          <div>X: {cameraPosition.x.toFixed(2)}</div>
          <div>Y: {cameraPosition.y.toFixed(2)}</div>
          <div>Z: {cameraPosition.z.toFixed(2)}</div>
        </div>
      )}
      {initializationFailed && (
        <div className="webgl-error" role="alert">
          <h2>3D 表示を開始できませんでした</h2>
          <p>
            WebGL の初期化に失敗しました。ブラウザーの設定でハードウェア
            アクセラレーションを有効にして、ブラウザーを再起動してください。
            解決しない場合は、別のブラウザーでお試しください。
          </p>
          <button type="button" onClick={() => window.location.reload()}>
            再読み込み
          </button>
        </div>
      )}
    </>
  );
}

const initialize = (
  canvas: HTMLCanvasElement,
  sceneRef: React.RefObject<Scene | null>,
  onEngineError: () => void,
  onPositionChange: (position: CameraPosition) => void,
): (() => void) | undefined => {
  const engine = createEngine(canvas);
  if (!engine) {
    onEngineError();
    return;
  }
  const scene = new Scene(engine);

  // const camera = new ArcRotateCamera(
  //   "Camera",
  //   Tools.ToRadians(90),
  //   Tools.ToRadians(65),
  //   2000,
  //   Vector3.Zero(),
  //   scene,
  // );
  //const camera = new FreeCamera("Camera", new Vector3(100, 15, 20), scene);
  // 上のほうから見下ろすように初期設定
  const camera = new FreeCamera("Camera", new Vector3(0, 2000, -1000), scene);
  camera.rotation.set(Tools.ToRadians(65), 0, 0);
  camera.speed = 0.5;
  const positionTimer = window.setInterval(() => {
    const { x, y, z } = camera.position;
    onPositionChange({ x, y, z });
  }, 100);
  //camera.attachControl(true);
  new HemisphericLight("light", new Vector3(1, 1, 0), scene);

  sceneRef.current = scene;

  // Ground
  const ground = MeshBuilder.CreateGround(
    "ground",
    { width: 1800, height: 1800, subdivisions: 32 },
    scene,
  );

  const groundMaterial = new StandardMaterial("groundMaterial", scene);
  const groundTexture = new Texture(
    `${import.meta.env.BASE_URL}textures/ground.jpg`,
    scene,
  );
  groundTexture.uScale = groundTexture.vScale = 4;
  groundMaterial.diffuseTexture = groundTexture;
  ground.material = groundMaterial;

  // water
  const waterMesh = MeshBuilder.CreateGround(
    "WaterMesh",
    { width: 1800, height: 1800 },
    scene,
  );

  const water = new WaterMaterial("water", scene);
  water.bumpTexture = new Texture(
    `${import.meta.env.BASE_URL}textures/waterbump.png`,
    scene,
  );

  ground.position.y = -1;
  waterMesh.position.y = -0.1;

  // water properties
  water.windForce = -15;
  water.waveHeight = 0;
  water.windDirection = new Vector2(1, 1);
  water.waterColor = new Color3(0.1, 0.1, 0.6);
  water.colorBlendFactor = 0.3;
  water.bumpHeight = 0.1;
  water.waveLength = 0.1;

  // Add ground to the reflection and reflection
  water.addToRenderList(ground);

  // Assign the water material
  waterMesh.material = water;

  // 重力設定
  scene.gravity = new Vector3(0, -0.1, 0);

  // 衝突を有効に
  scene.collisionsEnabled = true;

  // カメラの衝突＆重力設定
  camera.checkCollisions = true;
  camera.applyGravity = false;

  camera.ellipsoid = new Vector3(0.1, 0.7, 0.1);
  camera.ellipsoidOffset = Vector3.Zero();

  ground.checkCollisions = true;

  // render
  engine.runRenderLoop(() => scene.render());

  const observer = new ResizeObserver(() => engine.resize());
  observer.observe(canvas);

  // plateau読み込み
  //loadModels(scene);

  initializeModels(canvas, scene, camera);

  return () => {
    window.clearInterval(positionTimer);
    observer.disconnect();
    engine.stopRenderLoop();
    scene.dispose();
    engine.dispose();
    if (sceneRef.current === scene) {
      sceneRef.current = null;
    }
  };
};

const createEngine = (canvas: HTMLCanvasElement): Engine | null => {
  const contextErrors: string[] = [];
  const onCreationError = (event: Event) => {
    contextErrors.push((event as WebGLContextEvent).statusMessage);
  };

  canvas.addEventListener("webglcontextcreationerror", onCreationError);
  try {
    // Babylon.js already falls back from WebGL 2 to WebGL 1.
    return new Engine(canvas, true);
  } catch (error) {
    console.error("WebGL engine initialization failed", {
      error,
      contextErrors,
    });
    return null;
  } finally {
    canvas.removeEventListener("webglcontextcreationerror", onCreationError);
  }
};

const loadModels = async (scene: Scene) => {
  const root = `${import.meta.env.BASE_URL}plateau/Expo/`;

  for (const name of models) {
    if (scene.isDisposed) return;
    try {
      const result = await ImportMeshAsync(`${root}${name}/${name}.glb`, scene);
      if (scene.isDisposed) return;
      for (const mesh of result.meshes) {
        if (mesh.getTotalVertices() > 0) {
          mesh.checkCollisions = true;
        }
      }
    } catch (error) {
      if (scene.isDisposed) return;
      console.error(`PLATEAU読み込み失敗: ${name}`, error);
    }
  }
};

const startWalking = async (
  canvas: HTMLCanvasElement,
  scene: Scene,
  camera: FreeCamera,
) => {
  await loadModels(scene);
  if (scene.isDisposed) return;

  // 西ゲートの位置、向きに調整
  camera.position.set(-480, 11, 480);
  camera.rotation.set(0, Tools.ToRadians(210), 0);

  // 重力設定
  scene.gravity.set(0, -0.1, 0);
  scene.collisionsEnabled = true;
  camera.checkCollisions = true;
  camera.applyGravity = true;
  camera.attachControl(true);
  canvas.focus({ preventScroll: true });
};

// モデルを読み込んでから歩行を開始
const initializeModels = async (
  canvas: HTMLCanvasElement,
  scene: Scene,
  camera: FreeCamera,
) => {
  await loadModels(scene);
  startWalking(canvas, scene, camera).catch((error) => {
    console.error("歩行の初期化に失敗しました", error);
  });
};
