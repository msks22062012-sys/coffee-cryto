"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { Bean, CappuccinoCup, Steam, StudioLights } from "./models";
import { Aim, SceneShell, easeOutBack, useReducedMotion } from "./SceneShell";

type BeanOrbit = {
  radius: number;
  height: number;
  phase: number;
  speed: number;
  bob: number;
  spin: number;
  lift: number;
  size: number;
};

function makeBeans(count: number): BeanOrbit[] {
  let seed = 1337;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  return Array.from({ length: count }, (_, i) => ({
    radius: 1.2 + random() * 0.95,
    height: -0.35 + random() * 1.9,
    phase: (i / count) * Math.PI * 2 + random(),
    speed: (0.12 + random() * 0.2) * (i % 2 === 0 ? 1 : -1),
    bob: 0.5 + random() * 0.8,
    spin: 0.3 + random() * 0.7,
    lift: -0.4 + random() * 1.6,
    size: 0.075 + random() * 0.06,
  }));
}

function HeroRig({ reduced }: { reduced: boolean }) {
  const cup = useRef<THREE.Group>(null);
  const beanNodes = useRef<Array<THREE.Group | null>>([]);
  const pointer = useRef({ x: 0, y: 0 });
  const smooth = useRef({ x: 0, y: 0, scroll: 0 });
  const viewport = useThree((state) => state.viewport);
  const compact = viewport.aspect < 0.95;
  const beans = useMemo(() => makeBeans(22), []);

  useEffect(() => {
    const onMove = (event: PointerEvent) => {
      pointer.current.x = (event.clientX / window.innerWidth) * 2 - 1;
      pointer.current.y = (event.clientY / window.innerHeight) * 2 - 1;
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => window.removeEventListener("pointermove", onMove);
  }, []);

  useFrame(({ clock }, delta) => {
    const time = reduced ? 4 : clock.elapsedTime;
    const scrollTarget = Math.min(Math.max(window.scrollY / Math.max(window.innerHeight, 1), 0), 1);
    const s = smooth.current;
    s.x = THREE.MathUtils.damp(s.x, reduced ? 0 : pointer.current.x, 3, delta);
    s.y = THREE.MathUtils.damp(s.y, reduced ? 0 : pointer.current.y, 3, delta);
    s.scroll = THREE.MathUtils.damp(s.scroll, scrollTarget, 5, delta);

    // Появление: чашка «падает» сверху и пружинит, зёрна разлетаются по орбитам.
    const intro = Math.min(Math.max((time - 0.15) / 1.5, 0), 1);
    const baseX = compact ? 0 : viewport.width * 0.22;
    const baseY = compact ? -0.5 : -0.1;
    const size = (compact ? 0.66 : 1.12) * Math.max(easeOutBack(intro), 0.001);

    if (cup.current) {
      cup.current.position.set(
        baseX,
        baseY + (1 - intro) * 1.4 + Math.sin(time * 0.9) * 0.05 + s.scroll * 0.55,
        0,
      );
      cup.current.rotation.set(
        0.14 + s.scroll * 0.55 - s.y * 0.08,
        time * 0.22 + s.x * 0.45,
        Math.sin(time * 0.6) * 0.03,
      );
      cup.current.scale.setScalar(size * (1 - s.scroll * 0.18));
    }

    beans.forEach((bean, i) => {
      const node = beanNodes.current[i];
      if (!node) return;
      const angle = bean.phase + time * bean.speed;
      const radius = bean.radius * (1 + s.scroll * 0.7) * (compact ? 0.6 : 1) * (0.3 + intro * 0.7);
      // Орбиты сплюснуты по горизонтали: зёрна кружат у чашки и не залетают под текст.
      const reach = compact ? 0.75 : Math.cos(angle) < 0 ? 0.5 : 0.6;
      // На узком экране текст стоит над чашкой, поэтому зёрна держатся ниже.
      const height = compact ? -0.2 + ((bean.height + 0.35) / 1.9) * 0.75 : bean.height;
      node.position.set(
        baseX + Math.cos(angle) * radius * reach,
        baseY + height + Math.sin(time * bean.bob + bean.phase) * 0.12 + s.scroll * bean.lift,
        // На телефоне зёрна мельче и пролетают только за чашкой, не заслоняя её.
        compact ? -Math.abs(Math.sin(angle)) * radius * 0.7 : Math.sin(angle) * radius * 0.7,
      );
      node.rotation.set(time * bean.spin + bean.phase, time * bean.spin * 0.7, bean.phase);
      node.scale.setScalar(Math.max(intro, 0.001) * (compact ? 0.62 : 1));
    });
  });

  return (
    <group>
      <group ref={cup}>
        <CappuccinoCup />
        <group position={[0, 0.62, 0]}>
          <Steam />
        </group>
      </group>
      {beans.map((bean, i) => (
        <group
          key={i}
          ref={(node) => {
            beanNodes.current[i] = node;
          }}
        >
          <Bean scale={bean.size} />
        </group>
      ))}
    </group>
  );
}

export default function HeroScene() {
  const reduced = useReducedMotion();
  return (
    <SceneShell className="h-full w-full" camera={{ position: [0, 1.1, 5.4], fov: 30 }}>
      <Aim y={0.45} />
      <StudioLights />
      <HeroRig reduced={reduced} />
    </SceneShell>
  );
}
