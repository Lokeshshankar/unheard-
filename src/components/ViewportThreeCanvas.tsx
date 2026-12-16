import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { useComfort } from '../context/ComfortContext';
import { detectSoftwareWebGL, ViewportSceneController } from '../three/sharedThreeUtils';

export interface SceneFactoryContext {
  renderer: THREE.WebGLRenderer;
  isSoftwareGl: boolean;
  isMobile: boolean;
}

export interface ViewportThreeCanvasProps<T extends ViewportSceneController> {
  createScene: (ctx: SceneFactoryContext) => T;
  className?: string;
  ariaLabel?: string;
  interactive?: boolean;
  onPointerMoveCanvas?: (ndcX: number, ndcY: number, controller: T) => void;
  onClickCanvas?: (ndcX: number, ndcY: number, controller: T) => void;
  onControllerReady?: (controller: T | null) => void;
  fallbackClassName?: string;
}

/**
 * Reusable viewport-aware Three.js canvas wrapper.
 * - Lazy-initializes WebGL only when scrolled near the viewport.
 * - Immediately disposes the WebGLRenderer when scrolled far off-screen.
 * - Honors ComfortContext settings (disable3DBackgrounds, reduceMotion, simplifiedMode).
 */
export function ViewportThreeCanvas<T extends ViewportSceneController>({
  createScene,
  className = '',
  ariaLabel,
  interactive = false,
  onPointerMoveCanvas,
  onClickCanvas,
  onControllerReady,
  fallbackClassName = 'bg-universe-fallback',
}: ViewportThreeCanvasProps<T>) {
  const { settings } = useComfort();
  const hostRef = useRef<HTMLDivElement>(null);
  const [inRange, setInRange] = useState(false);
  const [webglFailed, setWebglFailed] = useState(false);

  const createSceneRef = useRef(createScene);
  createSceneRef.current = createScene;
  const onPointerMoveRef = useRef(onPointerMoveCanvas);
  onPointerMoveRef.current = onPointerMoveCanvas;
  const onClickRef = useRef(onClickCanvas);
  onClickRef.current = onClickCanvas;
  const onReadyRef = useRef(onControllerReady);
  onReadyRef.current = onControllerReady;

  const syncLoopRef = useRef<(() => void) | null>(null);
  const comfortMotionRef = useRef(settings.reduceMotion || settings.simplifiedMode);
  comfortMotionRef.current = settings.reduceMotion || settings.simplifiedMode;

  useEffect(() => {
    syncLoopRef.current?.();
  }, [settings.reduceMotion, settings.simplifiedMode]);

  useEffect(() => {
    if (settings.disable3DBackgrounds) {
      setInRange(false);
      return;
    }
    const el = hostRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setInRange(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          setInRange(entry.isIntersecting);
        }
      },
      { rootMargin: '260px 0px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [settings.disable3DBackgrounds]);

  useEffect(() => {
    const container = hostRef.current;
    if (!container || !inRange || webglFailed || settings.disable3DBackgrounds) {
      onReadyRef.current?.(null);
      return;
    }

    const isSoftwareGl = detectSoftwareWebGL();
    const isMobile = window.innerWidth < 768;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl && !isMobile,
        alpha: true,
        preserveDrawingBuffer: isSoftwareGl,
        powerPreference: isMobile ? 'default' : 'high-performance',
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.setClearColor(0x130b26, 0);
    const maxPixelRatio = isSoftwareGl ? 1 : isMobile ? 1.5 : 2;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxPixelRatio));
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const width = container.clientWidth || 320;
    const height = container.clientHeight || 240;
    renderer.setSize(width, height, false);

    const controller = createSceneRef.current({ renderer, isSoftwareGl, isMobile });
    controller.resize(width, height);
    if (!isSoftwareGl) {
      renderer.compile(controller.scene, controller.camera);
    }
    onReadyRef.current?.(controller);

    const pointerTarget = { x: 0, y: 0 };
    const pointerSmooth = { x: 0, y: 0 };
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
            timeoutId = window.setTimeout(poll, 6);
          } else {
            if (activeSync === sync) activeSync = null;
            if (sync) gl.deleteSync(sync);
            timeoutId = window.setTimeout(() => {
              timeoutId = 0;
              cb();
            }, 85);
          }
        };
        timeoutId = window.setTimeout(poll, 6);
      } else {
        timeoutId = window.setTimeout(() => {
          timeoutId = 0;
          cb();
        }, 85);
      }
    }

    function requestSingleRender() {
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
        controller.update(elapsed, delta, pointerSmooth, isReducedNow());
        renderer.render(controller.scene, controller.camera);
        const done = () => {
          renderBusy = false;
          if (renderDirty && !isDisposed && !contextLost) {
            requestSingleRender();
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
      const dt = Math.min(Math.max(delta, 0.001), 0.1);
      pointerSmooth.x = THREE.MathUtils.damp(pointerSmooth.x, pointerTarget.x, 5.2, dt);
      pointerSmooth.y = THREE.MathUtils.damp(pointerSmooth.y, pointerTarget.y, 5.2, dt);

      controller.update(elapsed, dt, pointerSmooth, false);
      renderer.render(controller.scene, controller.camera);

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
        if (isLoopRunning || frameId !== 0 || timeoutId !== 0) {
          cancelScheduledWork();
        }
        requestSingleRender();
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
    syncLoopRef.current = startLoopOrRender;

    const getNdcFromEvent = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      const nx = ((clientX - rect.left) / Math.max(rect.width, 1)) * 2 - 1;
      const ny = -((clientY - rect.top) / Math.max(rect.height, 1)) * 2 + 1;
      return {
        nx: THREE.MathUtils.clamp(nx, -1, 1),
        ny: THREE.MathUtils.clamp(ny, -1, 1),
      };
    };

    const handlePointerMove = (e: PointerEvent) => {
      const { nx, ny } = getNdcFromEvent(e.clientX, e.clientY);
      pointerTarget.x = nx;
      pointerTarget.y = ny;
      onPointerMoveRef.current?.(nx, ny, controller);
      if (isReducedNow()) requestSingleRender();
    };

    const handleClick = (e: MouseEvent) => {
      const { nx, ny } = getNdcFromEvent(e.clientX, e.clientY);
      pointerTarget.x = nx;
      pointerTarget.y = ny;
      onClickRef.current?.(nx, ny, controller);
      if (isReducedNow()) requestSingleRender();
    };

    const handleResize = () => {
      if (isDisposed) return;
      const nw = container.clientWidth || 320;
      const nh = container.clientHeight || 240;
      const ratioCap = isSoftwareGl ? 1 : window.innerWidth < 768 ? 1.5 : 2;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, ratioCap));
      renderer.setSize(nw, nh, false);
      controller.resize(nw, nh);
      if (isReducedNow()) requestSingleRender();
      else renderer.render(controller.scene, controller.camera);
    };

    const resizeObserver =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(handleResize) : null;
    resizeObserver?.observe(container);

    const handleVisibility = () => {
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

    const canvasEl = renderer.domElement;
    if (interactive) {
      canvasEl.addEventListener('pointermove', handlePointerMove, { passive: true });
      canvasEl.addEventListener('click', handleClick);
    }
    window.addEventListener('resize', handleResize, { passive: true });
    document.addEventListener('visibilitychange', handleVisibility);
    motionQuery.addEventListener('change', handleMotionChange);
    canvasEl.addEventListener('webglcontextlost', handleContextLost);
    canvasEl.addEventListener('webglcontextrestored', handleContextRestored);

    startLoopOrRender();

    return () => {
      isDisposed = true;
      syncLoopRef.current = null;
      cancelScheduledWork();
      timer.dispose();
      resizeObserver?.disconnect();
      if (interactive) {
        canvasEl.removeEventListener('pointermove', handlePointerMove);
        canvasEl.removeEventListener('click', handleClick);
      }
      window.removeEventListener('resize', handleResize);
      document.removeEventListener('visibilitychange', handleVisibility);
      motionQuery.removeEventListener('change', handleMotionChange);
      canvasEl.removeEventListener('webglcontextlost', handleContextLost);
      canvasEl.removeEventListener('webglcontextrestored', handleContextRestored);
      onReadyRef.current?.(null);
      controller.dispose();
      renderer.dispose();
      if (canvasEl.parentNode === container) {
        container.removeChild(canvasEl);
      }
    };
  }, [inRange, interactive, webglFailed, settings.disable3DBackgrounds]);

  return (
    <div
      ref={hostRef}
      role={interactive && ariaLabel ? 'img' : undefined}
      aria-label={ariaLabel}
      aria-hidden={!ariaLabel}
      className={`relative overflow-hidden ${fallbackClassName} ${className}`}
    />
  );
}
