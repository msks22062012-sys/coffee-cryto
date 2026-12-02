"use client";

import { ContactShadows } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import type { PointerEvent as ReactPointerEvent, RefObject } from "react";
import * as THREE from "three";
import type { ModelKind } from "@/lib/types";
import { MODEL_FRAME, ProductModel, Steam, StudioLights } from "./models";
import { Aim, SceneShell, easeOutBack, easeOutCubic, useReducedMotion } from "./SceneShell";

type DragState = { active: boolean; lastX: number; angle: number };

function Turntable({
  kind,
  tint,
  drag,
  reduced,
}: {
  kind: ModelKind;
  tint: string;
  drag: RefObject<DragState>;
  reduced: boolean;
}) {
  const group = useRef<THREE.Group>(null);
  const appear = useRef(0);
  const spin = useRef(0);
  const dragAngle = useRef(drag.current.angle);
  const frame = MODEL_FRAME[kind];

  useFrame((_, delta) => {
    const step = Math.min(delta, 0.1);
    appear.current = Math.min(appear.current + step / 0.75, 1);
    if (!drag.current.active && !reduced) spin.current += step * 0.35;
    dragAngle.current = THREE.MathUtils.damp(dragAngle.current, drag.current.angle, 10, step);

    const k = reduced ? 1 : appear.current;
    const node = group.current;
    if (!node) return;
    // Смена товара: модель «вкручивается» на подиум и пружинит по масштабу.
    node.rotation.y = spin.current + dragAngle.current - (1 - easeOutCubic(k)) * 2.4;
    // +0.008: дно модели не лежит в одной плоскости с подиумом, иначе поверхности мерцают.
    node.position.y = 0.008 + (1 - easeOutCubic(k)) * 0.3;
    node.scale.setScalar(frame.scale * Math.max(easeOutBack(k), 0.001));
  });

  return (
    <group ref={group} scale={0.001}>
      <ProductModel kind={kind} tint={tint} />
      {frame.steam !== null ? (
        <group position={[0, frame.steam, 0]}>
          <Steam count={6} height={0.9} />
        </group>
      ) : null}
    </group>
  );
}

function Pedestal() {
  return (
    <group>
      <mesh position={[0, -0.05, 0]}>
        <cylinderGeometry args={[1.22, 1.28, 0.1, 96]} />
        <meshStandardMaterial color="#2b1a11" roughness={0.55} metalness={0.2} />
      </mesh>
      <mesh position={[0, 0.001, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[1.19, 0.012, 8, 128]} />
        <meshStandardMaterial color="#e0a25c" emissive="#e0a25c" emissiveIntensity={0.6} roughness={0.3} />
      </mesh>
    </group>
  );
}

export default function StageScene({
  slug,
  kind,
  tint,
  label,
}: {
  slug: string;
  kind: ModelKind;
  tint: string;
  label: string;
}) {
  const reduced = useReducedMotion();
  const drag = useRef<DragState>({ active: false, lastX: 0, angle: 0 });

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    drag.current.active = true;
    drag.current.lastX = event.clientX;
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!drag.current.active) return;
    drag.current.angle += (event.clientX - drag.current.lastX) * 0.012;
    drag.current.lastX = event.clientX;
  };
  const onPointerEnd = () => {
    drag.current.active = false;
  };

  return (
    <div
      className="h-full w-full cursor-grab select-none active:cursor-grabbing"
      style={{ touchAction: "pan-y" }}
      role="img"
      aria-label={label}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
    >
      <SceneShell className="h-full w-full" camera={{ position: [0, 1.9, 5.7], fov: 30 }}>
        <Aim y={0.42} />
        <StudioLights />
        <Turntable key={slug} kind={kind} tint={tint} drag={drag} reduced={reduced} />
        <Pedestal />
        <ContactShadows position={[0, 0.004, 0]} opacity={0.7} scale={2.4} blur={2.2} far={2.2} resolution={512} />
      </SceneShell>
    </div>
  );
}
