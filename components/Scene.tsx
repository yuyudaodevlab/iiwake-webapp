"use client";

import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { ContactShadows, Environment, Lightformer, RoundedBox, Sparkles } from "@react-three/drei";
import { Bloom, EffectComposer, Vignette } from "@react-three/postprocessing";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { PERSONAS, RARITY_META, type PersonaId, type Rarity, type Verdict } from "@/lib/data";
import { DROP_SEC, FAKE_RARITY, OPEN_SEC, SPIN_SEC, type Phase } from "@/lib/timeline";

export type SceneProps = {
  sheetOpen: boolean;
  phase: Phase;
  rarity: Rarity | null;
  persona: PersonaId;
  verdict: Verdict | null;
  bubble: string;
  onPull: () => void;
  onMascot: () => void;
};

const MACHINE_POS = new THREE.Vector3(-0.35, 0, 0);
const CHUTE_LOCAL = new THREE.Vector3(0, -1.5, 0.95);
const REVEAL_POS = new THREE.Vector3(-0.35, 0.05, 3.4);
const CAPSULE_COLORS = ["#ff4f8b", "#4dabf7", "#ffd43b", "#69db7c", "#b197fc", "#ff922b"];

const easeOutCubic = (x: number) => 1 - Math.pow(1 - x, 3);
const easeInOutCubic = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

function rarityColor(r: Rarity, time: number, out: THREE.Color) {
  if (r === "UR") return out.setHSL((time * 0.35) % 1, 1, 0.6);
  return out.set(RARITY_META[r].color);
}

/** phase が変わった瞬間の clock 時刻を記録し、経過秒を返す */
function usePhaseClock(phase: Phase) {
  const start = useRef<number | null>(null);
  const last = useRef<Phase>(phase);
  return (elapsed: number) => {
    if (last.current !== phase || start.current === null) {
      last.current = phase;
      start.current = elapsed;
    }
    return elapsed - start.current;
  };
}

// ────────────────────────────────────────────────────────────
// ガチャマシン本体
// ────────────────────────────────────────────────────────────
function Machine({ phase, rarity, onPull }: { phase: Phase; rarity: Rarity | null; onPull: () => void }) {
  const group = useRef<THREE.Group>(null);
  const handle = useRef<THREE.Group>(null);
  const ring = useRef<THREE.MeshStandardMaterial>(null);
  const lamp = useRef<THREE.MeshStandardMaterial>(null);
  const flap = useRef<THREE.Mesh>(null);
  const bulbs = useRef<(THREE.MeshStandardMaterial | null)[]>([]);
  const capsules = useRef<(THREE.Group | null)[]>([]);
  const [hover, setHover] = useState(false);
  const clock = usePhaseClock(phase);
  const tmp = useMemo(() => new THREE.Color(), []);

  const inner = useMemo(() => {
    const arr: { pos: THREE.Vector3; rot: THREE.Euler; color: string; phase: number }[] = [];
    let s = 7;
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 18; i++) {
      const a = r() * Math.PI * 2;
      const rad = Math.sqrt(r()) * 0.78;
      arr.push({
        pos: new THREE.Vector3(Math.cos(a) * rad, -0.72 + r() * 0.75 + (i > 11 ? 0.3 : 0), Math.sin(a) * rad),
        rot: new THREE.Euler(r() * 6, r() * 6, r() * 6),
        color: CAPSULE_COLORS[i % CAPSULE_COLORS.length],
        phase: r() * 10,
      });
    }
    return arr;
  }, []);

  const bulbPositions = useMemo(() => {
    const pts: [number, number, number][] = [];
    const w = 0.86;
    const top = -0.38;
    const bottom = -1.82;
    for (let i = 0; i <= 6; i++) pts.push([-w + (i * 2 * w) / 6, top, 0.88]);
    for (let i = 1; i <= 3; i++) pts.push([w, top - (i * (top - bottom)) / 4, 0.88]);
    for (let i = 6; i >= 0; i--) pts.push([-w + (i * 2 * w) / 6, bottom, 0.88]);
    for (let i = 3; i >= 1; i--) pts.push([-w, top - (i * (top - bottom)) / 4, 0.88]);
    return pts;
  }, []);

  useFrame((state) => {
    const t = clock(state.clock.elapsedTime);
    const time = state.clock.elapsedTime;
    const spinning = phase === "spinning";
    const hot = rarity === "SSR" || rarity === "UR";

    // ハンドル回転
    if (handle.current) {
      const target = spinning ? easeInOutCubic(clamp01(t / SPIN_SEC)) * Math.PI * 2 : 0;
      handle.current.rotation.z = -target;
      const s = hover && phase === "idle" ? 1.08 + Math.sin(time * 8) * 0.02 : 1;
      handle.current.scale.lerp(new THREE.Vector3(s, s, s), 0.2);
    }

    // 本体の揺れ
    if (group.current) {
      const shake = spinning ? Math.sin(t * 55) * 0.035 * (1 - t / SPIN_SEC + 0.3) : 0;
      group.current.position.x = MACHINE_POS.x + shake;
      group.current.rotation.z = spinning ? Math.sin(t * 40) * 0.015 : Math.sin(time * 0.8) * 0.004;
      group.current.position.y = phase === "idle" ? Math.sin(time * 1.4) * 0.02 : 0;
    }

    // 中のカプセル
    capsules.current.forEach((c, i) => {
      if (!c) return;
      const d = inner[i];
      const k = spinning ? 1 : phase === "dropping" ? 0.25 : 0;
      c.position.set(
        d.pos.x + Math.sin(time * 23 + d.phase) * 0.06 * k,
        d.pos.y + Math.abs(Math.sin(time * 17 + d.phase)) * 0.28 * k,
        d.pos.z + Math.cos(time * 19 + d.phase) * 0.06 * k,
      );
      c.rotation.set(d.rot.x + time * 3 * k, d.rot.y + time * 2 * k + time * 0.05, d.rot.z);
    });

    // ネオンリング・ランプ・電飾
    const speed = spinning || phase === "dropping" || phase === "opening" ? 14 : 3;
    const special = hot && (phase === "dropping" || phase === "opening" || phase === "revealed");
    if (ring.current) {
      if (special && rarity) rarityColor(rarity, time, tmp);
      else tmp.setHSL((time * 0.08) % 1, 0.9, 0.6);
      ring.current.emissive.copy(tmp);
      ring.current.emissiveIntensity = special ? 3.2 + Math.sin(time * 20) : 1.6;
    }
    if (lamp.current) {
      const on = Math.sin(time * (special ? 24 : 4)) > 0;
      if (special && rarity) rarityColor(rarity, time, tmp);
      else tmp.set("#ff2d55");
      lamp.current.emissive.copy(tmp);
      lamp.current.emissiveIntensity = on ? (special ? 6 : 2.5) : 0.3;
    }
    bulbs.current.forEach((m, i) => {
      if (!m) return;
      const lit = (Math.floor(time * speed) + i) % 3 === 0;
      if (special && rarity) rarityColor(rarity, time + i * 0.05, tmp);
      else tmp.setHSL(((i / bulbs.current.length) + time * 0.05) % 1, 0.9, 0.65);
      m.emissive.copy(tmp);
      m.emissiveIntensity = lit ? 3 : 0.35;
    });

    // 取り出し口のフタ
    if (flap.current) {
      const open = phase === "dropping" ? Math.sin(clamp01(t / 0.4) * Math.PI) : 0;
      flap.current.rotation.x = -open * 1.1;
    }
  });

  const pull = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (phase === "idle" || phase === "revealed") onPull();
  };

  return (
    <group ref={group} position={MACHINE_POS}>
      {/* 土台 */}
      <RoundedBox args={[2.3, 1.75, 1.7]} radius={0.2} smoothness={5} position={[0, -1.1, 0]}>
        <meshPhysicalMaterial color="#ff3d7f" roughness={0.28} clearcoat={1} clearcoatRoughness={0.15} />
      </RoundedBox>
      <RoundedBox args={[2.45, 0.22, 1.85]} radius={0.08} position={[0, -1.98, 0]}>
        <meshStandardMaterial color="#2b1250" roughness={0.6} />
      </RoundedBox>
      {/* 前面パネル */}
      <RoundedBox args={[1.86, 1.56, 0.06]} radius={0.05} position={[0, -1.1, 0.84]}>
        <meshStandardMaterial color="#f3e6ff" roughness={0.75} />
      </RoundedBox>
      {/* 電飾 */}
      {bulbPositions.map((p, i) => (
        <mesh key={i} position={p}>
          <sphereGeometry args={[0.045, 12, 12]} />
          <meshStandardMaterial ref={(m) => { bulbs.current[i] = m; }} color="#222" emissive="#fff" toneMapped={false} />
        </mesh>
      ))}
      {/* ハンドル */}
      <group
        ref={handle}
        position={[0, -0.92, 0.9]}
        onClick={pull}
        onPointerOver={(e) => { e.stopPropagation(); setHover(true); document.body.style.cursor = "pointer"; }}
        onPointerOut={() => { setHover(false); document.body.style.cursor = ""; }}
      >
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.36, 0.36, 0.1, 40]} />
          <meshStandardMaterial color="#d9dde8" metalness={0.85} roughness={0.22} />
        </mesh>
        <RoundedBox args={[0.7, 0.16, 0.16]} radius={0.06} position={[0, 0, 0.1]}>
          <meshPhysicalMaterial color="#ffd23f" roughness={0.25} clearcoat={1} />
        </RoundedBox>
        <mesh position={[0, 0, 0.2]}>
          <sphereGeometry args={[0.09, 20, 20]} />
          <meshStandardMaterial color="#ff3d7f" roughness={0.3} />
        </mesh>
      </group>
      {/* 硬貨投入口 */}
      <mesh position={[0.62, -0.6, 0.88]}>
        <boxGeometry args={[0.08, 0.22, 0.02]} />
        <meshStandardMaterial color="#111" emissive="#ffd23f" emissiveIntensity={1.4} toneMapped={false} />
      </mesh>
      {/* 取り出し口 */}
      <RoundedBox args={[0.7, 0.38, 0.1]} radius={0.06} position={[0, -1.52, 0.86]}>
        <meshStandardMaterial color="#1a0b30" roughness={0.9} />
      </RoundedBox>
      <group position={[0, -1.34, 0.93]}>
        <mesh ref={flap} position={[0, -0.16, 0]}>
          <boxGeometry args={[0.62, 0.32, 0.03]} />
          <meshPhysicalMaterial color="#ffffff" transparent opacity={0.35} roughness={0.1} />
        </mesh>
      </group>
      {/* ネオンリング */}
      <mesh position={[0, -0.2, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[1.08, 0.07, 16, 80]} />
        <meshStandardMaterial ref={ring} color="#111" emissive="#ff4fd8" emissiveIntensity={1.6} toneMapped={false} />
      </mesh>
      {/* ドーム */}
      <mesh position={[0, 0.82, 0]}>
        <sphereGeometry args={[1.18, 64, 48]} />
        <meshPhysicalMaterial
          color="#e8f6ff"
          transparent
          opacity={0.16}
          roughness={0.02}
          metalness={0}
          clearcoat={1}
          clearcoatRoughness={0.02}
          envMapIntensity={2.2}
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </mesh>
      {/* 中のカプセル */}
      <group position={[0, 0.82, 0]}>
        {inner.map((d, i) => (
          <group key={i} ref={(g) => { capsules.current[i] = g; }}>
            <CapsuleMesh color={d.color} radius={0.22} />
          </group>
        ))}
      </group>
      {/* 頂上キャップとパトランプ */}
      <mesh position={[0, 2.02, 0]}>
        <cylinderGeometry args={[0.34, 0.42, 0.24, 32]} />
        <meshPhysicalMaterial color="#ff3d7f" roughness={0.3} clearcoat={1} />
      </mesh>
      <mesh position={[0, 2.26, 0]}>
        <sphereGeometry args={[0.2, 24, 24]} />
        <meshStandardMaterial ref={lamp} color="#330000" emissive="#ff2d55" toneMapped={false} />
      </mesh>
    </group>
  );
}

function CapsuleMesh({
  color,
  radius,
  topRef,
  bottomRef,
  topMat,
}: {
  color: string;
  radius: number;
  topRef?: React.Ref<THREE.Mesh>;
  bottomRef?: React.Ref<THREE.Mesh>;
  topMat?: React.Ref<THREE.MeshPhysicalMaterial>;
}) {
  return (
    <>
      <mesh ref={topRef}>
        <sphereGeometry args={[radius, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshPhysicalMaterial ref={topMat} color={color} roughness={0.2} clearcoat={1} side={THREE.DoubleSide} />
      </mesh>
      <mesh ref={bottomRef}>
        <sphereGeometry args={[radius, 32, 16, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2]} />
        <meshPhysicalMaterial color="#fbfbff" roughness={0.25} clearcoat={1} side={THREE.DoubleSide} />
      </mesh>
    </>
  );
}

// ────────────────────────────────────────────────────────────
// 排出カプセル → 開封演出
// ────────────────────────────────────────────────────────────
function RevealCapsule({ phase, rarity }: { phase: Phase; rarity: Rarity | null }) {
  const group = useRef<THREE.Group>(null);
  const top = useRef<THREE.Mesh>(null);
  const bottom = useRef<THREE.Mesh>(null);
  const topMat = useRef<THREE.MeshPhysicalMaterial>(null);
  const light = useRef<THREE.PointLight>(null);
  const core = useRef<THREE.Mesh>(null);
  const coreMat = useRef<THREE.MeshBasicMaterial>(null);
  const clock = usePhaseClock(phase);
  const tmp = useMemo(() => new THREE.Color(), []);
  const start = useMemo(() => MACHINE_POS.clone().add(CHUTE_LOCAL), []);
  const visible = phase === "dropping" || phase === "opening" || phase === "revealed";

  useFrame((state) => {
    const t = clock(state.clock.elapsedTime);
    const time = state.clock.elapsedTime;
    const g = group.current;
    if (!g || !rarity) return;
    g.visible = visible;
    if (!visible) return;
    const lv = RARITY_META[rarity].lv;
    const fake = FAKE_RARITY[rarity];
    const open = OPEN_SEC[rarity];

    let shownRarity: Rarity = fake;
    let glow = 0;

    if (phase === "dropping") {
      const p = clamp01(t / DROP_SEC);
      if (p < 0.3) {
        const q = p / 0.3;
        g.position.set(start.x, start.y - Math.sin(q * Math.PI) * 0.15 - q * 0.25, start.z + q * 0.35);
        g.scale.setScalar(0.9);
      } else {
        const q = easeOutCubic((p - 0.3) / 0.7);
        const from = new THREE.Vector3(start.x, start.y - 0.25, start.z + 0.35);
        g.position.lerpVectors(from, REVEAL_POS, q);
        g.position.y += Math.sin(q * Math.PI) * 1.1;
        g.scale.setScalar(0.9 + q * 1.1);
      }
      g.rotation.set(time * 4, time * 6, 0.3);
      top.current?.position.set(0, 0, 0);
      bottom.current?.position.set(0, 0, 0);
    } else if (phase === "opening") {
      const p = clamp01(t / open);
      const amp = 0.02 + p * p * (0.05 + lv * 0.03);
      g.position.set(REVEAL_POS.x + Math.sin(time * 70) * amp, REVEAL_POS.y + Math.cos(time * 53) * amp, REVEAL_POS.z);
      g.rotation.x = THREE.MathUtils.lerp(g.rotation.x % (Math.PI * 2), -0.25, 0.12);
      g.rotation.y += 0.02 + p * 0.3;
      g.rotation.z = Math.sin(time * 40) * p * 0.2;
      g.scale.setScalar(2.0 + p * 0.25);
      // 昇格演出：後半で本当の色に化ける
      shownRarity = p > 0.55 ? rarity : fake;
      glow = p * (0.6 + lv * 0.5);
    } else {
      // revealed: 割れて飛び散る
      const p = clamp01(t / 0.7);
      g.position.copy(REVEAL_POS);
      g.rotation.z = 0;
      shownRarity = rarity;
      top.current?.position.set(-p * 0.9, p * 1.6, -p * 0.3);
      bottom.current?.position.set(p * 0.9, -p * 1.4, -p * 0.3);
      if (top.current) top.current.rotation.z = p * 1.4;
      if (bottom.current) bottom.current.rotation.z = -p * 1.2;
      glow = (1 - p) * 4 + 0.6;
      if (top.current) top.current.visible = p < 1;
      if (bottom.current) bottom.current.visible = p < 1;
    }
    if (phase !== "revealed") {
      if (top.current) { top.current.visible = true; top.current.rotation.z = 0; }
      if (bottom.current) { bottom.current.visible = true; bottom.current.rotation.z = 0; }
    }

    rarityColor(shownRarity, time, tmp);
    topMat.current?.color.copy(tmp);
    if (topMat.current) {
      topMat.current.emissive.copy(tmp);
      topMat.current.emissiveIntensity = glow * 0.6;
    }
    if (light.current) {
      light.current.color.copy(tmp);
      light.current.intensity = glow * 3;
    }
    if (core.current && coreMat.current) {
      // 開封の瞬間だけ強く光り、すぐ消える
      const burst = phase === "revealed" ? Math.max(0, 1 - t / 0.6) : 0;
      const s = phase === "revealed" ? 0.15 + burst * 0.7 : 0.01 + glow * 0.08;
      core.current.scale.setScalar(s);
      coreMat.current.color.copy(tmp).multiplyScalar(1.4);
      coreMat.current.opacity = phase === "revealed" ? burst * 0.9 : glow * 0.35;
    }
  });

  return (
    <group ref={group} visible={false}>
      <group rotation={[0, 0, 0]}>
        <CapsuleMesh color="#ffffff" radius={0.24} topRef={top} bottomRef={bottom} topMat={topMat} />
      </group>
      <mesh ref={core}>
        <sphereGeometry args={[1, 24, 24]} />
        <meshBasicMaterial ref={coreMat} transparent toneMapped={false} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
      <pointLight ref={light} distance={8} decay={1.5} />
    </group>
  );
}

// ────────────────────────────────────────────────────────────
// 光の柱 + パーティクル爆発
// ────────────────────────────────────────────────────────────
function Burst({ phase, rarity }: { phase: Phase; rarity: Rarity | null }) {
  const beams = useRef<THREE.Group>(null);
  const beamMats = useRef<(THREE.MeshBasicMaterial | null)[]>([]);
  const points = useRef<THREE.Points>(null);
  const clock = usePhaseClock(phase);
  const tmp = useMemo(() => new THREE.Color(), []);
  const COUNT = 360;
  const { positions, velocities, colors } = useMemo(() => {
    const positions = new Float32Array(COUNT * 3);
    const velocities = new Float32Array(COUNT * 3);
    const colors = new Float32Array(COUNT * 3);
    for (let i = 0; i < COUNT; i++) {
      const u = Math.random() * 2 - 1;
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(1 - u * u);
      const sp = 2 + Math.random() * 5;
      velocities.set([r * Math.cos(a) * sp, u * sp + 1.2, r * Math.sin(a) * sp * 0.6], i * 3);
    }
    return { positions, velocities, colors };
  }, []);

  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    return g;
  }, [positions, colors]);

  useFrame((state) => {
    const t = clock(state.clock.elapsedTime);
    const time = state.clock.elapsedTime;
    const active = phase === "revealed" && !!rarity;
    const lv = rarity ? RARITY_META[rarity].lv : 1;
    if (beams.current) {
      beams.current.visible = active || (phase === "opening" && lv >= 3);
      beams.current.position.copy(REVEAL_POS).add(new THREE.Vector3(0, 0, -0.6));
      beams.current.rotation.z = time * (0.25 + lv * 0.1);
      const fade = active ? Math.min(1, t * 3) * (0.25 + lv * 0.12) : phase === "opening" ? 0.08 : 0;
      beamMats.current.forEach((m, i) => {
        if (!m || !rarity) return;
        rarityColor(rarity, time + i * 0.12, tmp);
        m.color.copy(tmp);
        m.opacity = fade * (0.6 + 0.4 * Math.sin(time * 3 + i));
      });
    }
    if (points.current) {
      points.current.visible = active;
      if (!active) return;
      const pos = geo.getAttribute("position") as THREE.BufferAttribute;
      const col = geo.getAttribute("color") as THREE.BufferAttribute;
      const k = Math.min(t, 3);
      const n = Math.floor(COUNT * (0.35 + lv * 0.16));
      for (let i = 0; i < COUNT; i++) {
        if (i >= n) {
          pos.setXYZ(i, 0, -100, 0);
          continue;
        }
        const vx = velocities[i * 3];
        const vy = velocities[i * 3 + 1];
        const vz = velocities[i * 3 + 2];
        const drag = 1 - Math.exp(-k * 1.6);
        pos.setXYZ(
          i,
          REVEAL_POS.x + (vx / 1.6) * drag,
          REVEAL_POS.y + (vy / 1.6) * drag - 0.9 * k * k * 0.5,
          REVEAL_POS.z + (vz / 1.6) * drag - 0.5,
        );
        if (rarity) rarityColor(rarity, time + i * 0.01, tmp);
        col.setXYZ(i, tmp.r * 1.6, tmp.g * 1.6, tmp.b * 1.6);
      }
      pos.needsUpdate = true;
      col.needsUpdate = true;
      (points.current.material as THREE.PointsMaterial).opacity = Math.max(0, 1 - t / 2.6);
    }
  });

  return (
    <>
      <group ref={beams} visible={false}>
        {Array.from({ length: 12 }).map((_, i) => (
          <mesh key={i} rotation={[0, 0, (i / 12) * Math.PI * 2]}>
            <planeGeometry args={[0.22, 14]} />
            <meshBasicMaterial
              ref={(m) => { beamMats.current[i] = m; }}
              transparent
              opacity={0}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              toneMapped={false}
            />
          </mesh>
        ))}
      </group>
      <points ref={points} geometry={geo} visible={false}>
        <pointsMaterial size={0.09} vertexColors transparent blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
      </points>
    </>
  );
}

// ────────────────────────────────────────────────────────────
// 相棒マスコット
// ────────────────────────────────────────────────────────────
function Mascot({
  persona, phase, verdict, anchor, onClick,
}: { persona: PersonaId; phase: Phase; verdict: Verdict | null; anchor: React.RefObject<HTMLDivElement | null>; onClick: () => void }) {
  const p = PERSONAS.find((x) => x.id === persona)!;
  const root = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const pupilL = useRef<THREE.Mesh>(null);
  const pupilR = useRef<THREE.Mesh>(null);
  const squish = useRef(0);
  const clock = usePhaseClock(phase);
  const head = useMemo(() => new THREE.Vector3(), []);

  useFrame((state) => {
    const t = clock(state.clock.elapsedTime);
    const time = state.clock.elapsedTime;
    const b = body.current;
    const r = root.current;
    if (!b || !r) return;
    squish.current *= 0.9;
    let y = Math.abs(Math.sin(time * 2.2)) * 0.08;
    let rotY = Math.sin(time * 0.7) * 0.15 - 0.35;
    let rotZ = 0;
    if (phase === "spinning" || phase === "dropping") {
      y = Math.abs(Math.sin(time * 9)) * 0.25;
    } else if (phase === "opening") {
      rotZ = Math.sin(time * 30) * 0.06;
    } else if (phase === "revealed" && verdict && t < 2.4) {
      if (verdict === "legend") {
        y = Math.abs(Math.sin(t * 5)) * 0.7;
        rotY = t * 8;
      } else if (verdict === "accept") {
        y = Math.abs(Math.sin(t * 6)) * 0.35 * Math.max(0, 1 - t / 2.4);
      } else if (verdict === "reject") {
        rotY = -0.35 + Math.sin(t * 18) * 0.5 * Math.max(0, 1 - t / 1.6);
        y = 0;
      } else {
        rotZ = Math.sin(t * 4) * 0.15;
      }
    }
    b.position.y = y;
    b.rotation.set(0, rotY, rotZ);
    const s = 1 + squish.current;
    b.scale.set(s, 1 / s, s);
    // 目線がポインタを追う
    const px = state.pointer.x * 0.045;
    const py = state.pointer.y * 0.035;
    pupilL.current?.position.set(-0.19 + px, 0.13 + py, 0.6);
    pupilR.current?.position.set(0.19 + px, 0.13 + py, 0.6);
    r.position.set(2.0, -1.4, 0.7);
    // 吹き出しの位置（頭上）をスクリーン座標へ投影
    if (anchor.current) {
      head.set(0, 0.72, 0);
      b.localToWorld(head);
      head.project(state.camera);
      const w = state.size.width;
      const x = Math.min(w - 110, Math.max(110, ((head.x + 1) / 2) * w));
      const y = Math.max(70, ((1 - head.y) / 2) * state.size.height);
      anchor.current.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    }
  });

  const sleepy = persona === "dara";

  return (
    <group ref={root}>
      <group
        ref={body}
        onClick={(e) => { e.stopPropagation(); squish.current = 0.25; onClick(); }}
        onPointerOver={() => { document.body.style.cursor = "pointer"; }}
        onPointerOut={() => { document.body.style.cursor = ""; }}
      >
        <mesh scale={[1, 0.92, 0.95]}>
          <sphereGeometry args={[0.6, 48, 48]} />
          <meshPhysicalMaterial color={p.color} roughness={0.35} clearcoat={1} clearcoatRoughness={0.2} sheen={1} sheenColor="#ffffff" />
        </mesh>
        {/* 目 */}
        {[-0.19, 0.19].map((x) => (
          <mesh key={x} position={[x, 0.13, 0.5]}>
            <sphereGeometry args={[0.135, 24, 24]} />
            <meshStandardMaterial color="#ffffff" roughness={0.2} />
          </mesh>
        ))}
        <mesh ref={pupilL}>
          <sphereGeometry args={[0.07, 16, 16]} />
          <meshStandardMaterial color="#14112b" roughness={0.1} />
        </mesh>
        <mesh ref={pupilR}>
          <sphereGeometry args={[0.07, 16, 16]} />
          <meshStandardMaterial color="#14112b" roughness={0.1} />
        </mesh>
        {/* 眠そうなまぶた（ダラ様） */}
        {sleepy &&
          [-0.19, 0.19].map((x) => (
            <mesh key={`lid${x}`} position={[x, 0.15, 0.52]} rotation={[-0.2, 0, 0]}>
              <sphereGeometry args={[0.145, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
              <meshStandardMaterial color={p.color} roughness={0.4} />
            </mesh>
          ))}
        {/* ほっぺ */}
        {[-0.36, 0.36].map((x) => (
          <mesh key={`c${x}`} position={[x, -0.06, 0.45]} scale={[1, 0.6, 0.4]}>
            <sphereGeometry args={[0.08, 16, 16]} />
            <meshStandardMaterial color="#ff7aa8" transparent opacity={0.75} />
          </mesh>
        ))}
        {/* 口 */}
        <mesh position={[0, -0.08, 0.56]} rotation={[0, 0, Math.PI]}>
          <torusGeometry args={[0.07, 0.018, 8, 20, Math.PI]} />
          <meshStandardMaterial color="#14112b" />
        </mesh>

        {persona === "dara" && (
          <mesh position={[0, 0.78, 0]} rotation={[Math.PI / 2 - 0.2, 0, 0]}>
            <torusGeometry args={[0.3, 0.04, 12, 48]} />
            <meshStandardMaterial color="#fff2a8" emissive="#ffd166" emissiveIntensity={2.2} toneMapped={false} />
          </mesh>
        )}
        {persona === "runa" && (
          <>
            <mesh position={[0.32, 0.42, 0.25]} rotation={[0.3, 0.4, 0.5]}>
              <octahedronGeometry args={[0.13, 0]} />
              <meshStandardMaterial color={p.accent} emissive={p.accent} emissiveIntensity={1.2} toneMapped={false} />
            </mesh>
            {[-0.58, 0.58].map((x) => (
              <mesh key={`e${x}`} position={[x, -0.12, 0.05]} rotation={[0, Math.PI / 2, 0]}>
                <torusGeometry args={[0.09, 0.018, 8, 24]} />
                <meshStandardMaterial color="#ffd43b" metalness={0.9} roughness={0.2} />
              </mesh>
            ))}
          </>
        )}
        {persona === "sebas" && (
          <>
            {[-1, 1].map((d) => (
              <mesh key={`m${d}`} position={[d * 0.1, -0.02, 0.57]} rotation={[0, 0, d * 0.35]}>
                <capsuleGeometry args={[0.035, 0.12, 6, 12]} />
                <meshStandardMaterial color="#2b2b3a" />
              </mesh>
            ))}
            <mesh position={[0.19, 0.13, 0.62]}>
              <torusGeometry args={[0.15, 0.015, 8, 32]} />
              <meshStandardMaterial color="#ffd43b" metalness={0.9} roughness={0.2} />
            </mesh>
            {[-1, 1].map((d) => (
              <mesh key={`b${d}`} position={[d * 0.1, -0.5, 0.33]} rotation={[0, 0, (d * Math.PI) / 2]}>
                <coneGeometry args={[0.08, 0.18, 3]} />
                <meshStandardMaterial color="#1c1c28" />
              </mesh>
            ))}
          </>
        )}
      </group>
    </group>
  );
}

// ────────────────────────────────────────────────────────────
// カメラ（視差・手ぶれ・ズーム）
// ────────────────────────────────────────────────────────────
function CameraRig({ phase, rarity, sheetOpen }: { phase: Phase; rarity: Rarity | null; sheetOpen: boolean }) {
  const { camera, size } = useThree();
  const clock = usePhaseClock(phase);
  const look = useMemo(() => new THREE.Vector3(0.5, -0.05, 0), []);
  const offset = useRef(0);
  const dist = useRef(10);
  useFrame((state) => {
    const t = clock(state.clock.elapsedTime);
    const W = size.width;
    const H = size.height;
    const desktop = W >= 860;
    // パネル・結果シートを避けた「空き領域」
    let left = 0;
    let right = W;
    if (desktop) {
      left = 24 + (W > 1100 ? 380 : 340) + 12;
      if (sheetOpen) right = W - 24 - (W > 1100 ? 440 : 400) - 12;
    }
    const avail = Math.max(240, right - left);
    const center = (left + right) / 2;
    offset.current += (center - W / 2 - offset.current) * 0.08;
    const cam = camera as THREE.PerspectiveCamera;
    cam.setViewOffset(W, H, -offset.current, 0, W, H);

    // 被写体（筐体＋相棒）幅≈4.9、高さ≈5.0 が収まる距離
    const tanV = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
    const needH = (5.0 / 0.82) / (2 * tanV);
    const needW = (4.9 * H) / (2 * tanV * 0.86 * avail);
    const baseZ = Math.max(needH, needW);
    dist.current += (baseZ - dist.current) * 0.08;

    let z = dist.current;
    let shake = 0;
    const lv = rarity ? RARITY_META[rarity].lv : 1;
    const open = OPEN_SEC[rarity ?? "N"];
    if (phase === "opening") {
      z -= clamp01(t / open) * (0.8 + lv * 0.35);
      if (lv >= 3) shake = 0.025 * lv * clamp01(t / open);
    }
    if (phase === "revealed" && t < 0.8) {
      z -= (0.8 + lv * 0.35) * (1 - t / 0.8);
      shake = (lv >= 3 ? 0.2 : 0.06) * (1 - t / 0.8);
    }
    const px = state.pointer.x * 0.4;
    const py = state.pointer.y * 0.25;
    camera.position.x += (look.x + px - camera.position.x) * 0.06 + (Math.random() - 0.5) * shake;
    camera.position.y += (0.75 + py - camera.position.y) * 0.06 + (Math.random() - 0.5) * shake;
    camera.position.z += (z - camera.position.z) * 0.1;
    camera.lookAt(look);
  });
  return null;
}

function Floor() {
  return (
    <group position={[0, -2.1, 0]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[9, 64]} />
        <meshStandardMaterial color="#160a35" roughness={0.85} metalness={0.1} />
      </mesh>
      <gridHelper args={[18, 36, "#ff4fd8", "#3b2a7a"]} position={[0, 0.005, 0]} />
      <ContactShadows position={[0, 0.01, 0]} opacity={0.6} scale={10} blur={2.6} far={4} color="#000" />
    </group>
  );
}

function Lights({ rarity, phase }: { rarity: Rarity | null; phase: Phase }) {
  const key = useRef<THREE.PointLight>(null);
  const tmp = useMemo(() => new THREE.Color(), []);
  useFrame((state) => {
    if (!key.current) return;
    const special = rarity && (rarity === "SSR" || rarity === "UR") && phase !== "idle" && phase !== "spinning";
    if (special) rarityColor(rarity, state.clock.elapsedTime, tmp);
    else tmp.set("#ff7ad9");
    key.current.color.lerp(tmp, 0.1);
  });
  return (
    <>
      <ambientLight intensity={0.45} />
      <directionalLight position={[3, 6, 5]} intensity={1.1} />
      <pointLight ref={key} position={[-4, 2, 3]} intensity={30} distance={14} color="#ff7ad9" />
      <pointLight position={[4, 1, 3]} intensity={24} distance={14} color="#59d9ff" />
      <Environment resolution={256} frames={1}>
        <Lightformer form="rect" intensity={3} color="#ffffff" position={[0, 4, 4]} scale={[8, 2, 1]} />
        <Lightformer form="rect" intensity={2} color="#ff4fd8" position={[-5, 1, 1]} rotation={[0, Math.PI / 2, 0]} scale={[6, 4, 1]} />
        <Lightformer form="rect" intensity={2} color="#4fd8ff" position={[5, 1, 1]} rotation={[0, -Math.PI / 2, 0]} scale={[6, 4, 1]} />
        <Lightformer form="ring" intensity={2} color="#ffffff" position={[0, 2, -5]} scale={3} />
      </Environment>
    </>
  );
}

export default function Scene(props: SceneProps) {
  const [low, setLow] = useState(false);
  const anchor = useRef<HTMLDivElement>(null);
  const persona = PERSONAS.find((x) => x.id === props.persona)!;
  useEffect(() => {
    setLow(window.matchMedia("(max-width: 640px)").matches);
  }, []);
  return (
    <div className="scene-wrap">
      <Canvas
        dpr={[1, low ? 1.5 : 2]}
        camera={{ position: [0.35, 0.75, 11], fov: 38 }}
        gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
        onPointerMissed={() => { document.body.style.cursor = ""; }}
      >
        <CameraRig phase={props.phase} rarity={props.rarity} sheetOpen={props.sheetOpen} />
        <Lights rarity={props.rarity} phase={props.phase} />
        <Machine phase={props.phase} rarity={props.rarity} onPull={props.onPull} />
        <RevealCapsule phase={props.phase} rarity={props.rarity} />
        <Burst phase={props.phase} rarity={props.rarity} />
        <Mascot persona={props.persona} phase={props.phase} verdict={props.verdict} anchor={anchor} onClick={props.onMascot} />
        <Floor />
        <Sparkles count={70} scale={[12, 7, 6]} size={2.5} speed={0.35} color="#ffd6ff" position={[0, 0.5, -1]} />
        <EffectComposer multisampling={0}>
          <Bloom mipmapBlur intensity={0.9} luminanceThreshold={0.88} luminanceSmoothing={0.15} />
          <Vignette eskil={false} offset={0.2} darkness={0.55} />
        </EffectComposer>
      </Canvas>
      <div ref={anchor} className="bubble-anchor" aria-live="polite">
        {props.bubble && (
          <div className="bubble" key={props.bubble} style={{ ["--pc" as string]: persona.color }}>
            <span className="bubble-name">{persona.name}</span>
            {props.bubble}
          </div>
        )}
      </div>
    </div>
  );
}
