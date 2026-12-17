import { Clone, useGLTF, useTexture } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { loadLogoImageCached, resolveFranchiseAsset } from '../../config/franchiseRegistry.js';
import { formatINR } from '../../utils/currency.js';
import { MODEL_PATHS, TEXTURE_PATHS } from './assetPreload.js';
import { HUMAN_MODEL_PATHS, RocketboxCharacter } from './HumanCharacters.jsx';

/**
 * Authentic IPL Auction Hall Layout ("Screen One Side, All Teams One Side"):
 * - All 10 IPL franchises sit in two staggered concentric crescent arcs on the floor,
 *   all facing toward the central Auctioneer Podium & panoramic curved LED stage (-Z).
 * - Front Arc (5 pods): CSK, MI, RCB, KKR, RR
 * - Rear Elevated Crescent Arc (5 pods): SRH, DC, PBKS, GT, LSG
 */
const CRESCENT_POD_LAYOUT = [
  // Front Crescent Arc (floor level y = 0)
  { position: [-8.4, 0, -0.8], yaw: Math.atan2(8.4, -10.4) },
  { position: [-4.2, 0, 0.45], yaw: Math.atan2(4.2, -11.65) },
  { position: [0.0, 0, 0.9], yaw: Math.PI },
  { position: [4.2, 0, 0.45], yaw: Math.atan2(-4.2, -11.65) },
  { position: [8.4, 0, -0.8], yaw: Math.atan2(-8.4, -10.4) },
  // Second Staggered Crescent Arc (gently raised y = 0.22 for unobstructed stage sightlines)
  { position: [-10.4, 0.22, 3.2], yaw: Math.atan2(10.4, -14.4) },
  { position: [-5.4, 0.22, 4.75], yaw: Math.atan2(5.4, -15.95) },
  { position: [0.0, 0.22, 5.3], yaw: Math.PI },
  { position: [5.4, 0.22, 4.75], yaw: Math.atan2(-5.4, -15.95) },
  { position: [10.4, 0.22, 3.2], yaw: Math.atan2(-10.4, -14.4) },
];

export function getFranchiseTableTransform(index, total = 10) {
  if (index >= 0 && index < CRESCENT_POD_LAYOUT.length) {
    return CRESCENT_POD_LAYOUT[index];
  }
  const angle = Math.PI * (0.2 + (0.6 * index) / Math.max(1, total - 1));
  return {
    position: [Math.cos(angle) * 7.5, 0, Math.sin(angle) * 4.5],
    yaw: Math.atan2(-Math.cos(angle) * 7.5, -11 - Math.sin(angle) * 4.5),
  };
}

function createNameplateTexture(name, role, accentColor) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 84;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#070d1d';
    ctx.fillRect(0, 0, 256, 84);
    ctx.fillStyle = accentColor;
    ctx.fillRect(0, 0, 256, 10);
    ctx.textAlign = 'center';
    ctx.font = '900 22px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(name.toUpperCase(), 128, 44, 240);
    ctx.font = '700 15px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#fbbf24';
    ctx.fillText(role.toUpperCase(), 128, 70, 240);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function FranchiseDeskUnit({
  squad,
  index,
  total,
  maxSquadSize,
  isHighest,
  isPassed,
  isLastActor,
  isSoldState,
  walnutTex,
  armChairScene,
}) {
  const asset = resolveFranchiseAsset(squad.franchiseId, squad.franchiseCode);
  const { position, yaw } = useMemo(
    () => getFranchiseTableTransform(index, total),
    [index, total]
  );

  const [logoImg, setLogoImg] = useState(null);
  useEffect(() => {
    let active = true;
    if (!asset.logoUrl) {
      setLogoImg(null);
      return undefined;
    }
    loadLogoImageCached(asset.logoUrl).then((img) => {
      if (active) setLogoImg(img);
    });
    return () => {
      active = false;
    };
  }, [asset.logoUrl]);

  // Front Desk Banner + Hand-Held Paddle Graphic Textures
  const { fasciaCanvas, fasciaTex, paddleCanvas, paddleTex } = useMemo(() => {
    const fc = document.createElement('canvas');
    fc.width = 640;
    fc.height = 192;
    const ft = new THREE.CanvasTexture(fc);
    ft.colorSpace = THREE.SRGBColorSpace;
    ft.anisotropy = 4;

    const pc = document.createElement('canvas');
    pc.width = 256;
    pc.height = 160;
    const pt = new THREE.CanvasTexture(pc);
    pt.colorSpace = THREE.SRGBColorSpace;

    return { fasciaCanvas: fc, fasciaTex: ft, paddleCanvas: pc, paddleTex: pt };
  }, []);

  // Individual Seat Nameplates for Owner, Lead Bidder, Head Coach
  const nameplateTextures = useMemo(
    () =>
      (asset.delegationSeats || []).slice(0, 3).map((seat) =>
        createNameplateTexture(seat.name, seat.role, asset.primaryColor)
      ),
    [asset.delegationSeats, asset.primaryColor]
  );

  useEffect(() => {
    return () => {
      fasciaTex.dispose();
      paddleTex.dispose();
      nameplateTextures.forEach((t) => t.dispose());
    };
  }, [fasciaTex, paddleTex, nameplateTextures]);

  useEffect(() => {
    const ctx = fasciaCanvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#070d1d';
      ctx.fillRect(0, 0, 640, 192);
      ctx.fillStyle = asset.primaryColor;
      ctx.fillRect(0, 0, 640, 14);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
      ctx.beginPath();
      ctx.roundRect(18, 28, 136, 136, 16);
      ctx.fill();

      if (logoImg) {
        const pad = 10;
        const box = 136 - pad * 2;
        const scale = Math.min(box / logoImg.width, box / logoImg.height);
        const dw = logoImg.width * scale;
        const dh = logoImg.height * scale;
        ctx.drawImage(logoImg, 18 + (136 - dw) / 2, 28 + (136 - dh) / 2, dw, dh);
      } else {
        ctx.font = '900 44px system-ui, -apple-system, sans-serif';
        ctx.fillStyle = '#0f172a';
        ctx.textAlign = 'center';
        ctx.fillText(asset.code, 86, 112);
        ctx.textAlign = 'left';
      }

      ctx.font = '900 24px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(asset.officialName.toUpperCase(), 174, 54, 448);

      ctx.font = '700 16px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = '#cbd5e1';
      ctx.fillText(
        `COACH: ${asset.headCoach.toUpperCase()}  •  ${asset.owners.split('(')[0].trim().toUpperCase()}`,
        174,
        84,
        448
      );

      ctx.font = '900 42px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = '#34d399';
      ctx.fillText(formatINR(squad.remainingPurse), 174, 134);

      ctx.font = '800 19px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = isHighest
        ? '#fbbf24'
        : squad.isUserControlled
          ? '#60a5fa'
          : isPassed
            ? '#fb7185'
            : '#94a3b8';
      const statusLabel = isHighest
        ? 'LEADING BIDDER — PADDLE UP'
        : squad.isUserControlled
          ? `YOUR DELEGATION • ${squad.squadSize}/${maxSquadSize}`
          : isPassed
            ? `PASSED • ${squad.squadSize}/${maxSquadSize}`
            : `SQUAD ${squad.squadSize}/${maxSquadSize}  ·  OS ${squad.overseasCount}`;
      ctx.fillText(statusLabel, 174, 168);

      fasciaTex.needsUpdate = true;
    }

    // Paint physical hand-held team paddle blade
    const pctx = paddleCanvas.getContext('2d');
    if (pctx) {
      pctx.fillStyle = '#ffffff';
      pctx.fillRect(0, 0, 256, 160);
      pctx.fillStyle = asset.primaryColor;
      pctx.fillRect(0, 0, 256, 22);
      pctx.fillRect(0, 138, 256, 22);
      if (logoImg) {
        const scale = Math.min(110 / logoImg.width, 96 / logoImg.height);
        const dw = logoImg.width * scale;
        const dh = logoImg.height * scale;
        pctx.drawImage(logoImg, 18 + (110 - dw) / 2, 32 + (96 - dh) / 2, dw, dh);
      }
      pctx.font = '900 44px system-ui, -apple-system, sans-serif';
      pctx.fillStyle = '#0f172a';
      pctx.textAlign = 'center';
      pctx.fillText(asset.code, logoImg ? 186 : 128, 96);
      pctx.textAlign = 'left';
      paddleTex.needsUpdate = true;
    }
  }, [
    fasciaCanvas,
    fasciaTex,
    paddleCanvas,
    paddleTex,
    asset,
    logoImg,
    squad.remainingPurse,
    squad.squadSize,
    squad.overseasCount,
    squad.isUserControlled,
    maxSquadSize,
    isHighest,
    isPassed,
  ]);

  const pulseBeaconRef = useRef();
  useFrame(({ clock }) => {
    if (pulseBeaconRef.current) {
      pulseBeaconRef.current.intensity = isHighest
        ? 2.8 + Math.sin(clock.elapsedTime * 6) * 0.8
        : squad.isUserControlled
          ? 1.1
          : 0;
    }
  });

  const rimColor = isHighest
    ? '#fbbf24'
    : squad.isUserControlled
      ? '#38bdf8'
      : asset.primaryColor;

  const activeBidRaise = (isHighest || isLastActor) && !isPassed && !isSoldState;

  return (
    <group position={position} rotation={[0, yaw, 0]} name={`table-${asset.code}`}>
      {(isHighest || squad.isUserControlled || isLastActor) && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015, 0]}>
          <ringGeometry args={[1.55, 1.7, 36]} />
          <meshStandardMaterial
            color={rimColor}
            emissive={rimColor}
            emissiveIntensity={isHighest ? 1.85 : 0.9}
            toneMapped={false}
          />
        </mesh>
      )}

      {(isHighest || squad.isUserControlled) && (
        <pointLight
          ref={pulseBeaconRef}
          position={[0, 2.2, 0.45]}
          color={rimColor}
          intensity={isHighest ? 2.6 : 1.0}
          distance={5}
          decay={2}
        />
      )}

      {/* Circular / Crescent Franchise Pod Architecture (White-Capped Team Shell + Curved Desk) */}
      <mesh position={[0, 0.76, -0.05]} castShadow receiveShadow>
        <cylinderGeometry args={[1.48, 1.42, 0.06, 36]} />
        <meshStandardMaterial
          map={walnutTex.map}
          normalMap={walnutTex.normalMap}
          roughnessMap={walnutTex.roughnessMap}
          color="#261812"
          roughness={0.35}
          metalness={0.16}
        />
      </mesh>
      <mesh position={[0, 0.795, -0.05]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[1.47, 0.022, 10, 42]} />
        <meshStandardMaterial color={isHighest ? '#fbbf24' : '#e2e8f0'} roughness={0.25} metalness={0.25} />
      </mesh>

      {/* Outer Padded Team-Colored Curved Half-Booth Shell wrapping Sides & Rear */}
      <mesh position={[0, 0.34, -0.18]} castShadow receiveShadow>
        <cylinderGeometry args={[1.72, 1.72, 0.68, 36, 1, true, Math.PI * 0.34, Math.PI * 1.32]} />
        <meshStandardMaterial
          color={asset.primaryColor}
          roughness={0.55}
          metalness={0.12}
          side={THREE.DoubleSide}
        />
      </mesh>
      {/* Signature White Molded Coping Rim along Curved Team Pod Shell */}
      <mesh position={[0, 0.69, -0.18]} rotation={[Math.PI / 2, 0, -Math.PI * 0.16]}>
        <torusGeometry args={[1.72, 0.055, 10, 36, Math.PI * 1.32]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.25} metalness={0.12} />
      </mesh>

      {/* Dark Stage-Facing Curved Apron + Curved Team Logo, Coach & Live Purse Banner */}
      <mesh position={[0, 0.38, -0.05]} castShadow receiveShadow>
        <cylinderGeometry args={[1.44, 1.44, 0.74, 32, 1, false, -Math.PI * 0.44, Math.PI * 0.88]} />
        <meshStandardMaterial color="#0b1326" roughness={0.85} metalness={0.08} />
      </mesh>
      <mesh position={[0, 0.4, -0.05]}>
        <cylinderGeometry args={[1.46, 1.46, 0.58, 28, 1, true, -Math.PI * 0.32, Math.PI * 0.64]} />
        <meshBasicMaterial map={fasciaTex} toneMapped={false} />
      </mesh>
      {/* Rear-Side Pod Crest Strip visible on Outer Booth from Wide Audience Shot */}
      <mesh position={[0, 0.36, -1.915]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[1.55, 0.42]} />
        <meshBasicMaterial map={fasciaTex} toneMapped={false} />
      </mesh>

      {/* Individual Desk Seat Nameplates + Low-Profile Laptops & Water Bottles */}
      {[-0.86, 0, 0.86].map((px, i) => (
        <group key={`desk-kit-${i}`} position={[px, 0.795, Math.abs(px) * -0.18]}>
          {nameplateTextures[i] && (
            <group position={[0, 0.055, 0.42]} rotation={[-0.22, px * -0.22, 0]}>
              <mesh>
                <boxGeometry args={[0.52, 0.1, 0.02]} />
                <meshStandardMaterial color="#0f172a" roughness={0.4} metalness={0.5} />
              </mesh>
              <mesh position={[0, 0, 0.012]}>
                <planeGeometry args={[0.49, 0.088]} />
                <meshBasicMaterial map={nameplateTextures[i]} toneMapped={false} />
              </mesh>
            </group>
          )}

          <mesh position={[0, 0.008, 0.04]}>
            <boxGeometry args={[0.26, 0.014, 0.18]} />
            <meshStandardMaterial color="#94a3b8" metalness={0.75} roughness={0.28} />
          </mesh>
          <mesh position={[0, 0.045, -0.05]} rotation={[0.45, 0, 0]}>
            <boxGeometry args={[0.26, 0.095, 0.01]} />
            <meshStandardMaterial color="#1e293b" metalness={0.7} roughness={0.3} />
          </mesh>

          <group position={[0.22, 0.075, 0.2]}>
            <mesh>
              <cylinderGeometry args={[0.024, 0.024, 0.14, 10]} />
              <meshPhysicalMaterial color="#bae6fd" transparent opacity={0.55} roughness={0.12} clearcoat={0.8} />
            </mesh>
            <mesh position={[0, 0.08, 0]}>
              <cylinderGeometry args={[0.013, 0.015, 0.022, 8]} />
              <meshStandardMaterial color="#0284c7" roughness={0.4} />
            </mesh>
          </group>
        </group>
      ))}

      {/* 3 × Seated Delegation Members */}
      {[-0.86, 0, 0.86].map((cx, seatIdx) => {
        const seatInfo = asset.delegationSeats?.[seatIdx] || { model: 'maleBiz1' };
        const modelPath = HUMAN_MODEL_PATHS[seatInfo.model] || HUMAN_MODEL_PATHS.maleBiz1;
        const zCurve = -0.82 - (seatIdx === 1 ? 0.12 : 0);
        return (
          <group
            key={`seat-group-${asset.code}-${seatIdx}`}
            position={[cx, 0, zCurve]}
            rotation={[0, -cx * 0.22, 0]}
          >
            <Clone object={armChairScene} rotation={[0, Math.PI, 0]} scale={0.92} />
            <RocketboxCharacter
              modelPath={modelPath}
              clipName="sit_table_idle"
              position={[0, 0.02, 0.08]}
              rotation={[0, seatIdx === 0 ? 0.05 : seatIdx === 2 ? -0.05 : 0, 0]}
              phaseOffset={index * 0.7 + seatIdx * 1.15}
              raisingPaddle={seatIdx === 1 && activeBidRaise}
              reacting={seatIdx !== 1 && activeBidRaise}
              showPaddleInHand={seatIdx === 1}
              paddleColor={asset.primaryColor}
              paddleTexture={paddleTex}
              teamColor={asset.primaryColor}
            />
          </group>
        );
      })}
    </group>
  );
}

export function FranchiseTablesRing({ auction, squads = [], recentBids = [] }) {
  const walnutTex = useTexture(TEXTURE_PATHS.walnut);
  const armChair = useGLTF(MODEL_PATHS.armChair);

  const currentLot = auction?.currentLot || {};
  const highestId = currentLot.highestBidderFranchiseId
    ? String(currentLot.highestBidderFranchiseId)
    : null;
  const passedSet = new Set((currentLot.passedFranchiseIds || []).map((id) => String(id)));
  const isSoldState = auction?.status === 'PLAYER_SOLD';
  const maxSquadSize = auction?.config?.maxSquadSize || 25;
  const lastBidCode = recentBids?.[0]?.franchiseCode || null;

  return (
    <group name="ten-franchise-tables">
      {squads.map((sq, idx) => {
        const fId = String(sq.franchiseId?._id || sq.franchiseCode);
        return (
          <FranchiseDeskUnit
            key={sq.franchiseCode}
            squad={sq}
            index={idx}
            total={squads.length}
            maxSquadSize={maxSquadSize}
            isHighest={highestId === fId}
            isPassed={passedSet.has(fId)}
            isLastActor={lastBidCode === sq.franchiseCode}
            isSoldState={isSoldState}
            walnutTex={walnutTex}
            armChairScene={armChair.scene}
          />
        );
      })}
    </group>
  );
}
