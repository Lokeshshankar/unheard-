import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ambientSoundEngine } from '../audio/ambientSoundEngine';
import { useComfort } from '../context/ComfortContext';
import {
  createListeningUniverseScene,
  detectSoftwareWebGL,
  ListeningUniverseController,
  UniversePointerState,
} from '../three/listeningUniverseScene';

export default function ListeningUniverse3D() {
  const { settings } = useComfort();
  const containerRef = useRef<HTMLDivElement>(null);
  const [webglUnavailable, setWebglUnavailable] = useState(false);

  const universeRef = useRef<ListeningUniverseController | null>(null);
  const syncVisualsRef = useRef<(() => void) | null>(null);
  const comfortMotionRef = useRef(settings.reduceMotion || settings.simplifiedMode);
  const comfortOptionsRef = useRef({
    disableParticles: settings.disableParticles,
    simplifiedMode: settings.simplifiedMode,
  });

  comfortMotionRef.current = settings.reduceMotion || settings.simplifiedMode;
  comfortOptionsRef.current = {
    disableParticles: settings.disableParticles,
    simplifiedMode: settings.simplifiedMode,
  };

  useEffect(() => {
    universeRef.current?.setVisualOptions(comfortOptionsRef.current);
    syncVisualsRef.current?.();
  }, [settings.reduceMotion, settings.disableParticles, settings.simplifiedMode]);

  useEffect(() => {
    if (settings.disable3DBackgrounds) {
      return;
    }

    const container = containerRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const isMobile = window.innerWidth < 768;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl && !isMobile,
        alpha: false,
        preserveDrawingBuffer: isSoftwareGl,
        powerPreference: isMobile ? 'default' : 'high-performance',
      });
    } catch {
      setWebglUnavailable(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    const maxPixelRatio = isSoftwareGl ? 1 : isMobile ? 1.5 : 2;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxPixelRatio));
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    renderer.setSize(width, height, false);

    const universe = createListeningUniverseScene(renderer, { isSoftwareGl, isMobile });
    universeRef.current = universe;
    universe.setVisualOptions(comfortOptionsRef.current);
    universe.resize(width, height);

    let composer: EffectComposer | null = null;
    if (!isSoftwareGl && !isMobile) {
      composer = new EffectComposer(renderer);
      composer.addPass(new RenderPass(universe.scene, universe.camera));
      const bloomPass = new UnrealBloomPass(
        new THREE.Vector2(width, height),
        0.34,
        0.52,
        0.84
      );
      composer.addPass(bloomPass);
      composer.addPass(new OutputPass());
    }

    if (!isSoftwareGl) {
      renderer.compile(universe.scene, universe.camera);
    }

    const pointer: UniversePointerState = {
      targetX: 0,
      targetY: 0,
      currentX: 0,
      currentY: 0,
      pulseStrength: 0,
    };

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const isReducedNow = () => motionQuery.matches || comfortMotionRef.current;

    let isDisposed = false;
    let contextLost = false;
    let frameId = 0;
    let timeoutId = 0;
    let activeSync: WebGLSync | null = null;
    let isLoopRunning = false;
    let renderBusy = false;
    let renderDirty = false;
    const timer = new THREE.Timer();
    timer.connect(document);

    const getScrollProgress = (): number => {
      const maxScroll = Math.max(
        document.documentElement.scrollHeight - window.innerHeight,
        1
      );
      return THREE.MathUtils.clamp(window.scrollY / maxScroll, 0, 1);
    };

    const drawFrame = () => {
      if (composer && !comfortOptionsRef.current.simplifiedMode) {
        composer.render();
      } else {
        renderer.render(universe.scene, universe.camera);
      }
    };

    const cancelScheduledWork = () => {
      if (frameId !== 0) {
        window.cancelAnimationFrame(frameId);
        frameId = 0;
      }
      if (timeoutId !== 0) {
        window.clearTimeout(timeoutId);
        timeoutId = 0;
      }
      if (activeSync) {
        const gl = renderer.getContext();
        if (typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext) {
          gl.deleteSync(activeSync);
        }
        activeSync = null;
      }
      renderBusy = false;
      renderDirty = false;
      isLoopRunning = false;
    };

    function afterDraw(cb: () => void) {
      if (isDisposed || contextLost) return;
      const gl = renderer.getContext();
      if (typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext) {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        activeSync = sync;
        gl.flush();
        const poll = () => {
          timeoutId = 0;
          if (isDisposed || contextLost) {
            if (activeSync === sync) activeSync = null;
            if (sync) gl.deleteSync(sync);
            return;
          }
          const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
          if (state === gl.UNSIGNALED) {
            timeoutId = window.setTimeout(poll, 5);
          } else {
            if (activeSync === sync) activeSync = null;
            if (sync) gl.deleteSync(sync);
            timeoutId = window.setTimeout(() => {
              timeoutId = 0;
              cb();
            }, 80);
          }
        };
        timeoutId = window.setTimeout(poll, 5);
      } else {
        timeoutId = window.setTimeout(() => {
          timeoutId = 0;
          cb();
        }, 80);
      }
    }

    function requestRender() {
      if (isDisposed || contextLost) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = window.requestAnimationFrame(() => {
        frameId = 0;
        if (isDisposed || contextLost) {
          renderBusy = false;
          return;
        }
        renderDirty = false;
        timer.update();
        const delta = timer.getDelta();
        const elapsed = timer.getElapsed();
        const audioMetrics = ambientSoundEngine.sampleMetrics();
        universe.update(
          elapsed,
          delta,
          getScrollProgress(),
          pointer,
          audioMetrics,
          isReducedNow()
        );
        pointer.pulseStrength = THREE.MathUtils.damp(
          pointer.pulseStrength,
          0,
          2.8,
          Math.min(Math.max(delta, 0.001), 0.1)
        );
        drawFrame();
        const done = () => {
          renderBusy = false;
          if (renderDirty && !isDisposed && !contextLost) {
            requestRender();
          }
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    }

    function tick() {
      frameId = 0;
      if (isDisposed || contextLost || !isLoopRunning || isReducedNow()) {
        isLoopRunning = false;
        return;
      }
      timer.update();
      const delta = timer.getDelta();
      const elapsed = timer.getElapsed();
      const audioMetrics = ambientSoundEngine.sampleMetrics();
      universe.update(elapsed, delta, getScrollProgress(), pointer, audioMetrics, false);
      pointer.pulseStrength = THREE.MathUtils.damp(
        pointer.pulseStrength,
        0,
        2.8,
        Math.min(Math.max(delta, 0.001), 0.1)
      );
      drawFrame();
      if (isDisposed || contextLost || !isLoopRunning) return;
      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = window.requestAnimationFrame(tick);
      }
    }

    const startLoopOrRender = () => {
      if (isDisposed || contextLost || document.hidden) {
        cancelScheduledWork();
        return;
      }
      if (isReducedNow()) {
        const wasLoopRunning = isLoopRunning;
        if (wasLoopRunning || frameId !== 0 || timeoutId !== 0) {
          cancelScheduledWork();
        }
        requestRender();
        return;
      }
      if (isLoopRunning) {
        return;
      }
      cancelScheduledWork();
      isLoopRunning = true;
      timer.reset();
      tick();
    };
    syncVisualsRef.current = startLoopOrRender;

    const triggerPulse = (nx?: number, ny?: number, strength = 1.0, burst = false) => {
      if (typeof nx === 'number' && Number.isFinite(nx)) {
        pointer.targetX = THREE.MathUtils.clamp(nx, -1, 1);
      }
      if (typeof ny === 'number' && Number.isFinite(ny)) {
        pointer.targetY = THREE.MathUtils.clamp(ny, -1, 1);
      }
      pointer.pulseStrength = Math.min(1.4, Math.max(pointer.pulseStrength, strength));
      if (burst) {
        universe.triggerSphereBurst(pointer.targetX, pointer.targetY);
      }
      if (isReducedNow()) {
        requestRender();
      }
    };

    const updatePointerFromClient = (clientX: number, clientY: number) => {
      const nx = (clientX / Math.max(window.innerWidth, 1)) * 2 - 1;
      const ny = -(clientY / Math.max(window.innerHeight, 1)) * 2 + 1;
      pointer.targetX = THREE.MathUtils.clamp(nx, -1, 1);
      pointer.targetY = THREE.MathUtils.clamp(ny, -1, 1);
      return { nx: pointer.targetX, ny: pointer.targetY };
    };

    const handleResize = () => {
      if (isDisposed) return;
      const nw = container.clientWidth || window.innerWidth;
      const nh = container.clientHeight || window.innerHeight;
      const ratioCap = isSoftwareGl ? 1 : nw < 768 ? 1.5 : 2;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, ratioCap));
      renderer.setSize(nw, nh, false);
      composer?.setSize(nw, nh);
      universe.resize(nw, nh);
      if (isReducedNow()) requestRender();
      else drawFrame();
    };

    const handlePointerMove = (event: PointerEvent) => {
      if (isReducedNow()) return;
      const { nx, ny } = updatePointerFromClient(event.clientX, event.clientY);
      if (window.scrollY < window.innerHeight * 1.15) {
        const hovered = universe.checkHeroSphereHover(nx, ny);
        window.dispatchEvent(
          new CustomEvent('unheard:hero-sphere-hover', { detail: { hovered } })
        );
      }
    };

    const handlePointerDown = (event: PointerEvent) => {
      if (isReducedNow()) return;
      const { nx, ny } = updatePointerFromClient(event.clientX, event.clientY);
      const target = event.target as HTMLElement | null;
      const isInteractiveUi = Boolean(
        target?.closest('button, a, input, textarea, select, label, header, aside')
      );
      const inStage = Boolean(target?.closest('[data-diorama-stage]'));
      const hitSphere =
        window.scrollY < window.innerHeight * 1.15 && universe.checkHeroSphereHover(nx, ny);

      if (!isInteractiveUi && (hitSphere || inStage)) {
        triggerPulse(nx, ny, 1.25, true);
      } else {
        triggerPulse(nx, ny, 0.75, false);
      }
    };

    const handleTouchStart = (event: TouchEvent) => {
      if (isReducedNow() || event.touches.length === 0) return;
      const t = event.touches[0];
      const { nx, ny } = updatePointerFromClient(t.clientX, t.clientY);
      const target = event.target as HTMLElement | null;
      const inStage = Boolean(target?.closest('[data-diorama-stage]'));
      triggerPulse(nx, ny, 1.0, inStage);
    };

    const handleTouchMove = (event: TouchEvent) => {
      if (isReducedNow() || event.touches.length === 0) return;
      const t = event.touches[0];
      updatePointerFromClient(t.clientX, t.clientY);
    };

    const handleLivePulse = (event: Event) => {
      const detail = (
        event as CustomEvent<{ x?: number; y?: number; strength?: number; burst?: boolean }>
      ).detail;
      triggerPulse(detail?.x, detail?.y, detail?.strength ?? 1.0, Boolean(detail?.burst));
    };

    const handleScroll = () => {
      if (isReducedNow()) requestRender();
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        cancelScheduledWork();
      } else {
        startLoopOrRender();
      }
    };

    const handleMotionChange = () => {
      startLoopOrRender();
    };

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      contextLost = true;
      cancelScheduledWork();
    };

    const handleContextRestored = () => {
      contextLost = false;
      startLoopOrRender();
    };

    window.addEventListener('resize', handleResize, { passive: true });
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerdown', handlePointerDown, { passive: true });
    window.addEventListener('touchstart', handleTouchStart, { passive: true });
    window.addEventListener('touchmove', handleTouchMove, { passive: true });
    window.addEventListener('unheard:live-pulse', handleLivePulse);
    window.addEventListener('scroll', handleScroll, { passive: true });
    document.addEventListener('visibilitychange', handleVisibilityChange);
    motionQuery.addEventListener('change', handleMotionChange);
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    startLoopOrRender();

    return () => {
      isDisposed = true;
      syncVisualsRef.current = null;
      universeRef.current = null;
      cancelScheduledWork();
      timer.dispose();
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('touchstart', handleTouchStart);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('unheard:live-pulse', handleLivePulse);
      window.removeEventListener('scroll', handleScroll);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      motionQuery.removeEventListener('change', handleMotionChange);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
      composer?.dispose();
      universe.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [settings.disable3DBackgrounds]);

  if (webglUnavailable || settings.disable3DBackgrounds) {
    return (
      <div
        aria-hidden="true"
        className="bg-universe-fallback fixed inset-0 z-0 pointer-events-none"
      />
    );
  }

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="fixed inset-0 z-0 pointer-events-none overflow-hidden bg-[#130B26]"
    />
  );
}
