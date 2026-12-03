"use client";

import { Environment, Lightformer } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import type { ModelKind } from "@/lib/types";

/* ---------- helpers ---------- */

function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function wallRadius(rBase: number, rTop: number, k: number, linear: boolean) {
  const curve = linear ? k : Math.pow(Math.sin((k * Math.PI) / 2), 0.75);
  return rBase + (rTop - rBase) * curve;
}

function vesselProfile(rBase: number, rTop: number, h: number, t: number, linear: boolean) {
  const steps = 18;
  const points: THREE.Vector2[] = [new THREE.Vector2(0, 0)];
  for (let i = 0; i <= steps; i++) {
    const k = i / steps;
    points.push(new THREE.Vector2(wallRadius(rBase, rTop, k, linear), k * h));
  }
  points.push(new THREE.Vector2(rTop - t / 2, h + t * 0.4));
  for (let i = steps; i >= 0; i--) {
    const k = i / steps;
    points.push(new THREE.Vector2(Math.max(wallRadius(rBase, rTop, k, linear) - t, 0.001), t + k * (h - t)));
  }
  points.push(new THREE.Vector2(0, t));
  return points;
}

const CERAMIC = "#f4ead9";

function Ceramic({ color = CERAMIC }: { color?: string }) {
  return (
    <meshPhysicalMaterial
      color={color}
      roughness={0.3}
      clearcoat={0.7}
      clearcoatRoughness={0.25}
      side={THREE.DoubleSide}
    />
  );
}

/* ---------- vessels ---------- */

function Saucer({ r }: { r: number }) {
  const points = useMemo(
    () => [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(r * 0.45, 0),
      new THREE.Vector2(r * 0.95, r * 0.1),
      new THREE.Vector2(r, r * 0.13),
      new THREE.Vector2(r * 0.93, r * 0.125),
      new THREE.Vector2(r * 0.45, r * 0.04),
      new THREE.Vector2(0, r * 0.04),
    ],
    [r],
  );
  return (
    <mesh>
      <latheGeometry args={[points, 64]} />
      <Ceramic />
    </mesh>
  );
}

type CupProps = {
  rBase: number;
  rTop: number;
  h: number;
  liquid: string;
  crema?: string;
  art?: boolean;
  fill?: number;
};

function Cup({ rBase, rTop, h, liquid, crema, art = false, fill = 0.86 }: CupProps) {
  const t = 0.045;
  const profile = useMemo(() => vesselProfile(rBase, rTop, h, t, false), [rBase, rTop, h]);
  const heart = useMemo(() => {
    const shape = new THREE.Shape();
    shape.moveTo(0, -0.55);
    shape.bezierCurveTo(-0.95, 0.05, -0.5, 0.8, 0, 0.3);
    shape.bezierCurveTo(0.5, 0.8, 0.95, 0.05, 0, -0.55);
    return shape;
  }, []);

  const surfaceY = t + fill * (h - t);
  const surfaceR = wallRadius(rBase, rTop, fill, false) - t - 0.004;
  const handleR = h * 0.25;

  return (
    <group>
      <mesh>
        <latheGeometry args={[profile, 72]} />
        <Ceramic />
      </mesh>
      <mesh position={[wallRadius(rBase, rTop, 0.55, false) - 0.03, h * 0.52, 0]} rotation={[0, 0, -Math.PI / 2]}>
        <torusGeometry args={[handleR, h * 0.055, 14, 32, Math.PI]} />
        <Ceramic />
      </mesh>
      <mesh position={[0, surfaceY, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[surfaceR, 56]} />
        <meshStandardMaterial color={liquid} roughness={0.18} metalness={0.05} />
      </mesh>
      {crema ? (
        <mesh position={[0, surfaceY + 0.003, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[surfaceR * 0.7, surfaceR, 56]} />
          <meshStandardMaterial color={crema} roughness={0.5} />
        </mesh>
      ) : null}
      {art ? (
        <mesh
          position={[0, surfaceY + 0.004, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          scale={[surfaceR * 0.62, surfaceR * 0.62, 1]}
        >
          <shapeGeometry args={[heart, 24]} />
          <meshStandardMaterial color="#f8eedc" roughness={0.6} />
        </mesh>
      ) : null}
    </group>
  );
}

type Layer = { from: number; to: number; color: string };

function Glass({ rBase, rTop, h, layers }: { rBase: number; rTop: number; h: number; layers: Layer[] }) {
  const t = 0.028;
  const profile = useMemo(() => vesselProfile(rBase, rTop, h, t, true), [rBase, rTop, h]);
  return (
    <group>
      {layers.map((layer) => {
        const top = wallRadius(rBase, rTop, layer.to, true) - t - 0.008;
        const bottom = wallRadius(rBase, rTop, layer.from, true) - t - 0.008;
        // Жидкость чуть приподнята над дном стакана, чтобы поверхности не мерцали друг в друге.
        const floor = t + 0.008;
        const inner = h - floor;
        return (
          <mesh key={`${layer.from}-${layer.color}`} position={[0, floor + ((layer.from + layer.to) / 2) * inner, 0]}>
            <cylinderGeometry args={[top, bottom, (layer.to - layer.from) * inner, 48]} />
            <meshStandardMaterial color={layer.color} roughness={0.6} />
          </mesh>
        );
      })}
      <mesh renderOrder={2}>
        <latheGeometry args={[profile, 64]} />
        <meshPhysicalMaterial
          color="#fff6ea"
          roughness={0.03}
          clearcoat={1}
          transparent
          opacity={0.13}
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </mesh>
    </group>
  );
}

function ColdBrew({ tint }: { tint: string }) {
  const cubes = useMemo(() => {
    const random = seeded(7);
    return Array.from({ length: 6 }, (_, i) => ({
      position: [(random() - 0.5) * 0.34, 0.84 + (i % 3) * 0.085, (random() - 0.5) * 0.34] as [number, number, number],
      rotation: [random() * 2, random() * 2, random() * 2] as [number, number, number],
    }));
  }, []);
  return (
    <group>
      <Glass rBase={0.27} rTop={0.36} h={1.2} layers={[{ from: 0, to: 0.8, color: tint }]} />
      {cubes.map((cube, i) => (
        <mesh key={i} position={cube.position} rotation={cube.rotation} renderOrder={1}>
          <boxGeometry args={[0.15, 0.15, 0.15]} />
          <meshPhysicalMaterial color="#e6f4ff" roughness={0.08} transparent opacity={0.6} clearcoat={1} />
        </mesh>
      ))}
      <mesh position={[0.1, 0.82, -0.04]} rotation={[0, 0, -0.2]}>
        <cylinderGeometry args={[0.024, 0.024, 1.5, 16]} />
        <meshStandardMaterial color="#e0a25c" roughness={0.4} />
      </mesh>
    </group>
  );
}

/* ---------- desserts ---------- */

const SPRINKLE_COLORS = ["#fff6e6", "#ffd166", "#7bdff2", "#b9fbc0", "#f15bb5"];

function Donut({ tint }: { tint: string }) {
  const sprinkles = useMemo(() => {
    const random = seeded(21);
    return Array.from({ length: 34 }, (_, i) => {
      const angle = random() * Math.PI * 2;
      const offset = (random() - 0.5) * 0.22;
      const ring = 0.44 + offset;
      return {
        position: [
          Math.cos(angle) * ring,
          0.3 + Math.sqrt(Math.max(0.215 * 0.215 - offset * offset, 0)),
          Math.sin(angle) * ring,
        ] as [number, number, number],
        rotation: [Math.PI / 2, 0, random() * Math.PI] as [number, number, number],
        color: SPRINKLE_COLORS[i % SPRINKLE_COLORS.length],
      };
    });
  }, []);
  return (
    <group>
      <mesh position={[0, 0.24, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.44, 0.24, 28, 64]} />
        <meshStandardMaterial color="#d79a5b" roughness={0.75} />
      </mesh>
      <mesh position={[0, 0.3, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.44, 0.21, 28, 64]} />
        <meshPhysicalMaterial color={tint} roughness={0.22} clearcoat={0.8} clearcoatRoughness={0.2} />
      </mesh>
      {sprinkles.map((sprinkle, i) => (
        <mesh key={i} position={sprinkle.position} rotation={sprinkle.rotation}>
          <capsuleGeometry args={[0.012, 0.05, 4, 8]} />
          <meshStandardMaterial color={sprinkle.color} roughness={0.4} />
        </mesh>
      ))}
    </group>
  );
}

function Macaron({ color, filling }: { color: string; filling: string }) {
  return (
    <group>
      {[-1, 1].map((side) => (
        <group key={side} position={[0, side * 0.075, 0]}>
          <mesh scale={[1, 0.42, 1]}>
            <sphereGeometry args={[0.3, 40, 24]} />
            <meshStandardMaterial color={color} roughness={0.55} />
          </mesh>
          <mesh position={[0, -side * 0.05, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.275, 0.028, 8, 40]} />
            <meshStandardMaterial color={color} roughness={0.9} />
          </mesh>
        </group>
      ))}
      <mesh>
        <cylinderGeometry args={[0.265, 0.265, 0.07, 40]} />
        <meshStandardMaterial color={filling} roughness={0.6} />
      </mesh>
    </group>
  );
}

function Macarons({ tint }: { tint: string }) {
  return (
    <group>
      <Saucer r={0.9} />
      <group position={[-0.33, 0.24, 0.1]} rotation={[0, 0, 0.05]}>
        <Macaron color={tint} filling="#f4ead9" />
      </group>
      <group position={[0.33, 0.24, 0.1]} rotation={[0, 0, -0.05]}>
        <Macaron color="#e58aa0" filling="#8c2f47" />
      </group>
      <group position={[0, 0.55, -0.02]} rotation={[0.5, 0.3, 0.12]}>
        <Macaron color="#d9a066" filling="#5b3118" />
      </group>
    </group>
  );
}

function Cheesecake({ tint }: { tint: string }) {
  const wedge = useMemo(() => {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.absarc(0, 0, 0.95, -0.36, 0.36, false);
    shape.lineTo(0, 0);
    return shape;
  }, []);
  return (
    <group>
      <Saucer r={0.95} />
      <group position={[-0.45, 0.06, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <mesh>
          <extrudeGeometry args={[wedge, { depth: 0.4, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 3 }]} />
          <meshStandardMaterial color={tint} roughness={0.7} />
        </mesh>
        <mesh position={[0, 0, 0.4]}>
          <extrudeGeometry args={[wedge, { depth: 0.035, bevelEnabled: true, bevelSize: 0.022, bevelThickness: 0.02, bevelSegments: 3 }]} />
          <meshPhysicalMaterial color="#5a2c12" roughness={0.35} clearcoat={0.5} />
        </mesh>
      </group>
    </group>
  );
}

/* ---------- beans, steam, lights ---------- */

const beanBody = new THREE.SphereGeometry(1, 20, 14);
const beanGroove = new THREE.TorusGeometry(1, 0.06, 6, 20, Math.PI);
const beanMaterial = new THREE.MeshStandardMaterial({ color: "#5a2f18", roughness: 0.5 });
const grooveMaterial = new THREE.MeshStandardMaterial({ color: "#1f0f08", roughness: 0.8 });

export function Bean({ scale = 0.1 }: { scale?: number }) {
  return (
    <group scale={scale}>
      <mesh geometry={beanBody} material={beanMaterial} scale={[0.62, 0.45, 1]} />
      <mesh geometry={beanGroove} material={grooveMaterial} rotation={[0, Math.PI / 2, 0]} scale={[1, 0.47, 1]} />
    </group>
  );
}

export function Steam({ count = 6, spread = 0.12, height = 0.8 }: { count?: number; spread?: number; height?: number }) {
  const texture = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 128;
    canvas.height = 128;
    const context = canvas.getContext("2d");
    if (context) {
      const gradient = context.createRadialGradient(64, 64, 0, 64, 64, 64);
      gradient.addColorStop(0, "rgba(255,255,255,1)");
      gradient.addColorStop(0.45, "rgba(255,255,255,0.4)");
      gradient.addColorStop(1, "rgba(255,255,255,0)");
      context.fillStyle = gradient;
      context.fillRect(0, 0, 128, 128);
    }
    return new THREE.CanvasTexture(canvas);
  }, []);
  const sprites = useRef<Array<THREE.Sprite | null>>([]);

  useFrame(({ clock }) => {
    const time = clock.elapsedTime;
    sprites.current.forEach((sprite, i) => {
      if (!sprite) return;
      const k = (time * 0.15 + i / count) % 1;
      sprite.position.set(
        Math.sin(time * 0.7 + i * 2.1) * spread * (0.4 + k),
        k * height,
        Math.cos(time * 0.5 + i * 1.3) * spread * 0.5,
      );
      const size = 0.12 + k * 0.3;
      sprite.scale.set(size, size * 1.6, 1);
      sprite.material.opacity = Math.sin(k * Math.PI) * 0.2;
    });
  });

  return (
    <group>
      {Array.from({ length: count }, (_, i) => (
        <sprite
          key={i}
          ref={(node) => {
            sprites.current[i] = node;
          }}
        >
          <spriteMaterial map={texture} color="#fff1dc" transparent opacity={0} depthWrite={false} />
        </sprite>
      ))}
    </group>
  );
}

export function StudioLights() {
  return (
    <>
      <ambientLight intensity={0.4} />
      <directionalLight position={[3, 5, 3]} intensity={1.7} color="#ffe4c2" />
      <pointLight position={[-3, 1.5, -2]} intensity={10} color="#e08a3c" />
      <Environment resolution={128}>
        <Lightformer form="rect" intensity={3} color="#fff1dc" position={[0, 4, 2]} scale={[6, 3, 1]} target={[0, 0, 0]} />
        <Lightformer form="rect" intensity={1.8} color="#ffb877" position={[-4, 1, 1]} scale={[3, 4, 1]} target={[0, 0, 0]} />
        <Lightformer form="rect" intensity={1.2} color="#ffffff" position={[4, 1.5, -1]} scale={[3, 4, 1]} target={[0, 0, 0]} />
      </Environment>
    </>
  );
}

/* ---------- public API ---------- */

export function EspressoCup({ liquid = "#3a1d0f" }: { liquid?: string }) {
  return (
    <group>
      <Saucer r={0.62} />
      <group position={[0, 0.025, 0]}>
        <Cup rBase={0.2} rTop={0.31} h={0.44} liquid={liquid} crema="#a8642c" />
      </group>
    </group>
  );
}

export function CappuccinoCup({ liquid = "#b9824f" }: { liquid?: string }) {
  return (
    <group>
      <Saucer r={0.92} />
      <group position={[0, 0.037, 0]}>
        <Cup rBase={0.27} rTop={0.54} h={0.62} liquid={liquid} art />
      </group>
    </group>
  );
}

/** Все модели стоят на плоскости y = 0; `height` — примерная высота для кадрирования. */
export const MODEL_FRAME: Record<ModelKind, { height: number; scale: number; steam: number | null }> = {
  espresso: { height: 0.5, scale: 1.5, steam: 0.42 },
  cappuccino: { height: 0.66, scale: 1.12, steam: 0.6 },
  latte: { height: 1.2, scale: 1.3, steam: 1.1 },
  coldbrew: { height: 1.6, scale: 1.12, steam: null },
  donut: { height: 0.5, scale: 1.2, steam: null },
  macaron: { height: 0.8, scale: 1.12, steam: null },
  cheesecake: { height: 0.5, scale: 1.08, steam: null },
};

export function ProductModel({ kind, tint }: { kind: ModelKind; tint: string }) {
  switch (kind) {
    case "espresso":
      return <EspressoCup liquid={tint} />;
    case "cappuccino":
      return <CappuccinoCup liquid={tint} />;
    case "latte":
      return (
        <Glass
          rBase={0.26}
          rTop={0.35}
          h={1.15}
          layers={[
            { from: 0, to: 0.34, color: "#f1e3cc" },
            { from: 0.34, to: 0.74, color: tint },
            { from: 0.74, to: 0.92, color: "#fbf3e6" },
          ]}
        />
      );
    case "coldbrew":
      return <ColdBrew tint={tint} />;
    case "donut":
      return <Donut tint={tint} />;
    case "macaron":
      return <Macarons tint={tint} />;
    case "cheesecake":
      return <Cheesecake tint={tint} />;
    default:
      return <CappuccinoCup liquid={tint} />;
  }
}
