import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { CAMERA_PRESETS, getCameraPreset, type CameraPresetId } from '../three/cameraPresets';
import {
  createInitialFlushState,
  stepFlushState,
  stopFlush,
  triggerPostUseFlush,
  type FlushConfig,
  type FlushState,
} from '../three/flushSimulation';
import { ProceduralFlushAudio } from '../three/flushAudio';
import {
  exportUrinalToGlb,
  type GlbExportOptions,
  type GlbExportResult,
} from '../three/glbExporter';
import { buildUrinalModel, type BuiltUrinalModel } from '../three/urinalGeometry';
import { createUrinalMaterials } from '../three/urinalMaterials';
import { buildWaterFlushSystem, type BuiltWaterSystem } from '../three/waterSystem';

export interface ModelStats {
  meshCount: number;
  triangleCount: number;
}

export interface UrinalViewportHandle {
  triggerPostUseFlush: () => void;
  stopFlush: () => void;
  setCameraPreset: (presetId: CameraPresetId) => void;
  exportGlb: (options: GlbExportOptions) => Promise<GlbExportResult>;
}

interface UrinalViewportProps {
  flushConfig: FlushConfig;
  showStudioWall: boolean;
  showWallSensor: boolean;
  wireframe: boolean;
  audioEnabled: boolean;
  onFlushStateChange: (state: FlushState) => void;
  onModelStatsReady: (stats: ModelStats) => void;
  onCameraUserOrbit?: () => void;
}

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

/**
 * Generates a subtle radial soft contact shadow texture for studio floor grounding.
 */
function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 120);
    grad.addColorStop(0, 'rgba(30, 41, 59, 0.24)');
    grad.addColorStop(0.52, 'rgba(30, 41, 59, 0.1)');
    grad.addColorStop(1, 'rgba(30, 41, 59, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export const UrinalViewport = forwardRef<UrinalViewportHandle, UrinalViewportProps>(
  function UrinalViewport(
    {
      flushConfig,
      showStudioWall,
      showWallSensor,
      wireframe,
      audioEnabled,
      onFlushStateChange,
      onModelStatsReady,
      onCameraUserOrbit,
    },
    ref,
  ) {
    const mountRef = useRef<HTMLDivElement | null>(null);
    const [contextLost, setContextLost] = useState(false);

    // Keep latest props & callbacks in refs so WebGLRenderer mounts once and never resets
    const configRef = useRef<FlushConfig>(flushConfig);
    configRef.current = flushConfig;

    const callbacksRef = useRef({
      onFlushStateChange,
      onModelStatsReady,
      onCameraUserOrbit,
    });
    callbacksRef.current = {
      onFlushStateChange,
      onModelStatsReady,
      onCameraUserOrbit,
    };

    const sceneApiRef = useRef<{
      triggerFlush: () => void;
      stopFlush: () => void;
      setCameraPreset: (id: CameraPresetId) => void;
      setShowWall: (show: boolean) => void;
      setShowSensor: (show: boolean) => void;
      setWireframe: (wf: boolean) => void;
      setAudioEnabled: (en: boolean) => void;
      exportGlb: (opts: GlbExportOptions) => Promise<GlbExportResult>;
    } | null>(null);

    // Sync view toggles cleanly without remounting WebGL
    useEffect(() => {
      sceneApiRef.current?.setShowWall(showStudioWall);
    }, [showStudioWall]);

    useEffect(() => {
      sceneApiRef.current?.setShowSensor(showWallSensor);
    }, [showWallSensor]);

    useEffect(() => {
      sceneApiRef.current?.setWireframe(wireframe);
    }, [wireframe]);

    useEffect(() => {
      sceneApiRef.current?.setAudioEnabled(audioEnabled);
    }, [audioEnabled]);

    useImperativeHandle(
      ref,
      () => ({
        triggerPostUseFlush: () => sceneApiRef.current?.triggerFlush(),
        stopFlush: () => sceneApiRef.current?.stopFlush(),
        setCameraPreset: (presetId) => sceneApiRef.current?.setCameraPreset(presetId),
        exportGlb: async (options) => {
          if (!sceneApiRef.current) {
            throw new Error('Scene 3D belum siap untuk diekspor.');
          }
          return sceneApiRef.current.exportGlb(options);
        },
      }),
      [],
    );

    useEffect(() => {
      const container = mountRef.current;
      if (!container) return;

      const isSoftwareGl = detectSoftwareWebGL();
      const width = container.clientWidth || window.innerWidth;
      const height = container.clientHeight || window.innerHeight;

      // 1. Renderer setup following Three.js studio PBR & software-WebGL standards
      const renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.06;
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
      renderer.setSize(width, height);
      renderer.shadowMap.enabled = !isSoftwareGl;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;

      container.innerHTML = '';
      container.appendChild(renderer.domElement);

      const handleContextLost = (e: Event) => {
        e.preventDefault();
        setContextLost(true);
      };
      const handleContextRestored = () => {
        setContextLost(false);
      };
      renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

      // 2. Scene, studio background & horizon-matched fog (matching bright neutral studio of mockups)
      const studioBgColor = 0xe3e7ee;
      const scene = new THREE.Scene();
      scene.background = new THREE.Color(studioBgColor);
      scene.fog = new THREE.Fog(studioBgColor, 3.8, 9.5);

      const pmremGenerator = new THREE.PMREMGenerator(renderer);
      const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = envTex;
      pmremGenerator.dispose();

      // 3. Camera & OrbitControls
      const heroPreset = CAMERA_PRESETS[0];
      const camera = new THREE.PerspectiveCamera(34, width / height, 0.05, 25);
      camera.position.set(...heroPreset.position);

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.target.set(...heroPreset.target);
      controls.enableDamping = !isSoftwareGl;
      controls.dampingFactor = 0.07;
      controls.minDistance = 0.42;
      controls.maxDistance = 3.2;
      controls.maxPolarAngle = Math.PI * 0.94;
      controls.minPolarAngle = 0.06;
      controls.update();

      // 4. Studio 3-point warm/cool lighting rig (+ softbox RectAreaLight on GPUs)
      const hemiLight = new THREE.HemisphereLight(0xf6f9ff, 0xcad3e0, 0.92);
      scene.add(hemiLight);

      const keyLight = new THREE.DirectionalLight(0xfffaf2, 1.55);
      keyLight.position.set(-1.35, 2.2, 1.85);
      keyLight.castShadow = !isSoftwareGl;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 0.4;
      keyLight.shadow.camera.far = 6.0;
      keyLight.shadow.camera.left = -0.8;
      keyLight.shadow.camera.right = 0.8;
      keyLight.shadow.camera.top = 1.2;
      keyLight.shadow.camera.bottom = -0.4;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
      scene.add(keyLight);

      const fillLight = new THREE.DirectionalLight(0xdce8fa, 0.68);
      fillLight.position.set(1.6, 0.9, 1.2);
      scene.add(fillLight);

      const rimLight = new THREE.DirectionalLight(0xffffff, 0.72);
      rimLight.position.set(0.2, 1.3, -1.7);
      scene.add(rimLight);

      if (!isSoftwareGl) {
        RectAreaLightUniformsLib.init();
        const softbox = new THREE.RectAreaLight(0xffffff, 1.4, 1.1, 1.5);
        softbox.position.set(-0.95, 0.95, 1.25);
        softbox.lookAt(0, 0.4, 0.12);
        scene.add(softbox);
      }

      // 5. Architectural studio backdrop wall (toggleable) & soft contact shadow grounding
      const wallGeo = new THREE.PlaneGeometry(4.4, 3.6);
      const wallMat = new THREE.MeshStandardMaterial({
        color: 0xe6e9ef,
        roughness: 0.92,
        metalness: 0.0,
        side: THREE.FrontSide,
      });
      const studioWallMesh = new THREE.Mesh(wallGeo, wallMat);
      studioWallMesh.position.set(0, 0.45, -0.003);
      studioWallMesh.receiveShadow = true;
      studioWallMesh.visible = false;
      scene.add(studioWallMesh);

      const shadowTex = createContactShadowTexture();
      const shadowPlaneGeo = new THREE.PlaneGeometry(0.95, 0.95);
      shadowPlaneGeo.rotateX(-Math.PI / 2);
      const shadowPlaneMat = new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.52,
      });
      const contactShadowMesh = new THREE.Mesh(shadowPlaneGeo, shadowPlaneMat);
      contactShadowMesh.position.set(0, -0.14, 0.14);
      scene.add(contactShadowMesh);

      // 6. Build the detailed Urinal 3D model & Water Flush System
      const maxAniso = renderer.capabilities.getMaxAnisotropy();
      const materials = createUrinalMaterials(isSoftwareGl, maxAniso);
      const urinalModel: BuiltUrinalModel = buildUrinalModel(materials);
      const waterSystem: BuiltWaterSystem = buildWaterFlushSystem(materials);
      urinalModel.root.add(waterSystem.group);
      scene.add(urinalModel.root);

      const audioSynth = new ProceduralFlushAudio();

      callbacksRef.current.onModelStatsReady(urinalModel.stats);

      if (!isSoftwareGl) {
        renderer.compile(scene, camera);
      }

      // 7. Mutable animation & camera glide state (zero React state churn at 60Hz)
      let flushState: FlushState = createInitialFlushState();
      let lastHudPushMs = 0;

      let cameraTransitionActive = false;
      const targetCamPos = new THREE.Vector3(...heroPreset.position);
      const targetLookAt = new THREE.Vector3(...heroPreset.target);

      let frameId = 0;
      let renderBusy = false;
      let renderDirty = false;
      let disposed = false;
      let lastTimestamp = performance.now();

      const updateSensorLed = (state: FlushState) => {
        if (state.sensorLedMode === 'detecting') {
          materials.sensorLed.emissive.setHex(0xf59e0b);
          materials.sensorLed.emissiveIntensity = 1.6;
          materials.sensorLed.color.setHex(0xfbbf24);
        } else if (state.sensorLedMode === 'flushing') {
          materials.sensorLed.emissive.setHex(0x0ea5e9);
          materials.sensorLed.emissiveIntensity = 1.85;
          materials.sensorLed.color.setHex(0x38bdf8);
        } else {
          materials.sensorLed.emissive.setHex(0x000000);
          materials.sensorLed.emissiveIntensity = 0.0;
          materials.sensorLed.color.setHex(0x18202c);
        }
      };

      const pushHudState = (force = false) => {
        const now = performance.now();
        if (force || now - lastHudPushMs >= 110) {
          lastHudPushMs = now;
          callbacksRef.current.onFlushStateChange({ ...flushState });
        }
      };

      const isContinuousActive = () =>
        flushState.phase !== 'idle' || cameraTransitionActive;

      // Software-WebGL fence pacing helper (exact pattern from threejs skill)
      const afterDraw = (cb: () => void) => {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      };

      const stepSceneFrame = (now: number) => {
        const dt = Math.min(0.28, Math.max(0.001, (now - lastTimestamp) / 1000));
        lastTimestamp = now;

        // Smooth camera preset glide with exponential damping
        if (cameraTransitionActive) {
          const dampLambda = isSoftwareGl ? 12 : 7.5;
          camera.position.x = THREE.MathUtils.damp(
            camera.position.x,
            targetCamPos.x,
            dampLambda,
            dt,
          );
          camera.position.y = THREE.MathUtils.damp(
            camera.position.y,
            targetCamPos.y,
            dampLambda,
            dt,
          );
          camera.position.z = THREE.MathUtils.damp(
            camera.position.z,
            targetCamPos.z,
            dampLambda,
            dt,
          );

          controls.target.x = THREE.MathUtils.damp(
            controls.target.x,
            targetLookAt.x,
            dampLambda,
            dt,
          );
          controls.target.y = THREE.MathUtils.damp(
            controls.target.y,
            targetLookAt.y,
            dampLambda,
            dt,
          );
          controls.target.z = THREE.MathUtils.damp(
            controls.target.z,
            targetLookAt.z,
            dampLambda,
            dt,
          );

          if (
            camera.position.distanceTo(targetCamPos) < 0.004 &&
            controls.target.distanceTo(targetLookAt) < 0.004
          ) {
            camera.position.copy(targetCamPos);
            controls.target.copy(targetLookAt);
            cameraTransitionActive = false;
          }
        }

        // Advance flush simulation when active
        if (flushState.phase !== 'idle') {
          const prevPhase = flushState.phase;
          flushState = stepFlushState(flushState, configRef.current, dt);
          waterSystem.update(flushState, configRef.current);
          updateSensorLed(flushState);
          audioSynth.update(
            flushState.flowIntensity,
            flushState.poolLevel,
            configRef.current.flowSpeed,
          );
          pushHudState(prevPhase !== flushState.phase);
        }

        controls.update();
        renderer.render(scene, camera);
      };

      const requestRender = () => {
        if (disposed) return;
        if (renderBusy) {
          renderDirty = true;
          return;
        }
        renderBusy = true;
        frameId = requestAnimationFrame((now) => {
          if (disposed) return;
          renderDirty = false;
          stepSceneFrame(now);
          const done = () => {
            if (disposed) return;
            renderBusy = false;
            if (renderDirty || isContinuousActive()) {
              requestRender();
            }
          };
          if (isSoftwareGl) afterDraw(done);
          else done();
        });
      };

      const onControlsStart = () => {
        if (cameraTransitionActive) {
          cameraTransitionActive = false;
        }
        callbacksRef.current.onCameraUserOrbit?.();
      };
      const onControlsChange = () => {
        requestRender();
      };

      controls.addEventListener('start', onControlsStart);
      controls.addEventListener('change', onControlsChange);

      const handleResize = () => {
        if (!container || disposed) return;
        const w = container.clientWidth || window.innerWidth;
        const h = container.clientHeight || window.innerHeight;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
        requestRender();
      };
      window.addEventListener('resize', handleResize);

      // Expose imperative methods to React parent
      sceneApiRef.current = {
        triggerFlush: () => {
          flushState = triggerPostUseFlush(flushState, configRef.current);
          lastTimestamp = performance.now();
          waterSystem.update(flushState, configRef.current);
          updateSensorLed(flushState);
          pushHudState(true);
          requestRender();
        },
        stopFlush: () => {
          flushState = stopFlush();
          waterSystem.update(flushState, configRef.current);
          updateSensorLed(flushState);
          audioSynth.update(0, 0, configRef.current.flowSpeed);
          pushHudState(true);
          requestRender();
        },
        setCameraPreset: (id: CameraPresetId) => {
          const preset = getCameraPreset(id);
          targetCamPos.set(...preset.position);
          targetLookAt.set(...preset.target);
          cameraTransitionActive = true;
          lastTimestamp = performance.now();
          requestRender();
        },
        setShowWall: (show: boolean) => {
          studioWallMesh.visible = show;
          requestRender();
        },
        setShowSensor: (show: boolean) => {
          urinalModel.sensorGroup.visible = show;
          requestRender();
        },
        setWireframe: (wf: boolean) => {
          materials.ceramicGlaze.wireframe = wf;
          materials.ceramicBackUnglazed.wireframe = wf;
          materials.ceramicBackCavity.wireframe = wf;
          requestRender();
        },
        setAudioEnabled: (en: boolean) => {
          audioSynth.setEnabled(en);
        },
        exportGlb: async (options: GlbExportOptions) => {
          return exportUrinalToGlb(urinalModel, waterSystem, options);
        },
      };

      // Initial first-paint render
      requestRender();

      return () => {
        disposed = true;
        cancelAnimationFrame(frameId);
        window.clearTimeout(frameId);
        window.removeEventListener('resize', handleResize);
        controls.removeEventListener('start', onControlsStart);
        controls.removeEventListener('change', onControlsChange);
        controls.dispose();
        renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
        renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);

        audioSynth.dispose();
        waterSystem.dispose();
        urinalModel.dispose();
        materials.dispose();
        wallGeo.dispose();
        wallMat.dispose();
        shadowPlaneGeo.dispose();
        shadowPlaneMat.dispose();
        shadowTex.dispose();
        envTex.dispose();
        renderer.dispose();
        sceneApiRef.current = null;
      };
    }, []);

    return (
      <div
        className="relative w-full h-full select-none"
        data-testid="urinal-3d-viewport"
      >
        <div
          ref={mountRef}
          className="w-full h-full cursor-grab active:cursor-grabbing"
        />
        {contextLost && (
          <div className="absolute inset-0 flex items-center justify-center bg-[#e3e7ee] text-slate-800 p-6">
            <div className="max-w-sm text-center space-y-2">
              <p className="text-base font-semibold">Konteks WebGL terhenti sementara</p>
              <p className="text-sm text-slate-600">
                Muat ulang halaman jika tampilan 3D tidak pulih otomatis.
              </p>
            </div>
          </div>
        )}
      </div>
    );
  },
);
