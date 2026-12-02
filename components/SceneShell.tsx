"use client";

import { Canvas, useFrame } from "@react-three/fiber";
import { Component, Suspense, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { ReactNode } from "react";

const QUERY = "(prefers-reduced-motion: reduce)";

function subscribeMotion(callback: () => void) {
  const media = window.matchMedia(QUERY);
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
}

export function useReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeMotion,
    () => window.matchMedia(QUERY).matches,
    () => false,
  );
}

export const easeOutBack = (x: number) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
};

export const easeOutCubic = (x: number) => 1 - Math.pow(1 - x, 3);

/** Держит камеру направленной на точку (0, y, 0). */
export function Aim({ y }: { y: number }) {
  useFrame(({ camera }) => {
    camera.lookAt(0, y, 0);
  });
  return null;
}

function CupFallback() {
  return (
    <div className="flex h-full w-full items-center justify-center" role="img" aria-label="Чашка кофе">
      <svg viewBox="0 0 200 200" className="h-2/3 max-h-72 w-auto text-crema" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M48 92h92v26a46 46 0 0 1-92 0z" />
        <path d="M140 100h10a17 17 0 0 1 0 34h-13" />
        <path d="M34 172h120" />
        <path d="M74 70c-8-10 8-16 0-28M96 70c-8-10 8-16 0-28M118 70c-8-10 8-16 0-28" opacity="0.6" />
      </svg>
    </div>
  );
}

class SceneBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.warn("[3d] сцена недоступна, показан запасной вариант", error);
  }

  render() {
    return this.state.failed ? <CupFallback /> : this.props.children;
  }
}

type SceneShellProps = {
  className?: string;
  camera: { position: [number, number, number]; fov: number };
  interactive?: boolean;
  children: ReactNode;
};

export function SceneShell({ className, camera, interactive = false, children }: SceneShellProps) {
  const host = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(true);

  // Не тратим батарею на сцену, которую пользователь не видит.
  useEffect(() => {
    const node = host.current;
    if (!node || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { rootMargin: "120px" });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={host} className={className}>
      <SceneBoundary>
        <Canvas
          frameloop={visible ? "always" : "never"}
          dpr={[1, 1.75]}
          camera={{ position: camera.position, fov: camera.fov, near: 0.1, far: 50 }}
          gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
          style={{ touchAction: "pan-y", pointerEvents: interactive ? "auto" : "none" }}
        >
          <Suspense fallback={null}>{children}</Suspense>
        </Canvas>
      </SceneBoundary>
    </div>
  );
}
