import { OrbitControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { getFranchiseTableTransform } from './FranchiseTablesRing.jsx';

export const BROADCAST_CAMERAS = [
  { id: 'ACTION', label: 'Broadcast Auto' },
  { id: 'WIDE', label: 'Wide Venue' },
  { id: 'PODIUM', label: 'Auctioneer' },
  { id: 'PRESENTER', label: 'Presenters' },
  { id: 'SCREEN', label: 'LED Screen' },
  { id: 'TABLES', label: '10 Tables' },
  { id: 'BIDDER', label: 'Bidder Reaction' },
  { id: 'USER_DESK', label: 'My Table' },
  { id: 'FREE', label: 'Free Orbit' },
];

function computeBidderCloseUp(squadIndex, totalSquads) {
  const { position, yaw } = getFranchiseTableTransform(squadIndex, totalSquads);
  const deskPos = new THREE.Vector3(...position);
  // Stand stage-side looking straight into the circular pod (Logo Fascia, Delegates & Raised Hand Paddle)
  const forward = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)).normalize();
  const side = new THREE.Vector3(-forward.z, 0, forward.x).multiplyScalar(deskPos.x < 0 ? -0.35 : 0.35);
  const camPos = deskPos.clone().addScaledVector(forward, 3.85).add(side);
  camPos.y = deskPos.y + 1.85;
  const target = deskPos.clone();
  target.y = deskPos.y + 1.05;
  return { pos: camPos, target };
}

function computeUserOverShoulder(squadIndex, totalSquads) {
  const { position, yaw } = getFranchiseTableTransform(squadIndex, totalSquads);
  const deskPos = new THREE.Vector3(...position);
  const forward = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)).normalize();
  // Over-the-shoulder view behind user's circular pod looking straight at Auctioneer & panoramic LED stage
  const camPos = deskPos.clone().addScaledVector(forward, -2.75);
  camPos.y = deskPos.y + 2.2;
  const target = new THREE.Vector3(0, 2.35, -9.8);
  return { pos: camPos, target };
}

export function BroadcastCameraRig({
  cameraMode = 'ACTION',
  squads = [],
  userFranchiseCode = '',
  highestBidderSquad = null,
  lastBidKey = '',
  lotNumber = 0,
  status = 'IN_PROGRESS',
}) {
  const { camera } = useThree();
  const controlsRef = useRef();
  const lookAtVec = useRef(new THREE.Vector3(0, 2.0, -5.2));
  const autoPhaseRef = useRef({ type: 'LOT_REVEAL', until: 0 });
  const prevLotRef = useRef(lotNumber);
  const prevBidRef = useRef(lastBidKey);

  useEffect(() => {
    if (lotNumber !== prevLotRef.current) {
      prevLotRef.current = lotNumber;
      autoPhaseRef.current = { type: 'LOT_REVEAL', until: performance.now() + 2500 };
    }
  }, [lotNumber]);

  useEffect(() => {
    if (lastBidKey && lastBidKey !== prevBidRef.current) {
      prevBidRef.current = lastBidKey;
      autoPhaseRef.current = { type: 'BIDDER_CUT', until: performance.now() + 2500 };
    }
  }, [lastBidKey]);

  const userIndex = useMemo(
    () => squads.findIndex((s) => s.franchiseCode === userFranchiseCode || s.isUserControlled),
    [squads, userFranchiseCode]
  );

  const highestIndex = useMemo(() => {
    if (!highestBidderSquad) return -1;
    return squads.findIndex((s) => s.franchiseCode === highestBidderSquad.franchiseCode);
  }, [squads, highestBidderSquad]);

  useFrame((state, delta) => {
    if (cameraMode === 'FREE') {
      if (controlsRef.current) controlsRef.current.update();
      return;
    }

    const now = performance.now();
    const t = state.clock.elapsedTime;
    const total = squads.length || 10;

    let desiredPos = new THREE.Vector3(0, 6.4, 10.8);
    let desiredTarget = new THREE.Vector3(0, 1.9, -4.5);
    let dampSpeed = 3.5;

    if (cameraMode === 'WIDE') {
      desiredPos.set(Math.sin(t * 0.1) * 0.65, 5.15, 11.4);
      desiredTarget.set(0, 2.7, -8.2);
    } else if (cameraMode === 'PODIUM') {
      desiredPos.set(1.25 + Math.sin(t * 0.2) * 0.15, 2.25, -4.6);
      desiredTarget.set(0, 1.95, -9.2);
      dampSpeed = 4.4;
    } else if (cameraMode === 'PRESENTER') {
      desiredPos.set(-2.3, 2.15, -4.2);
      desiredTarget.set(-4.6, 1.65, -8.35);
      dampSpeed = 4.4;
    } else if (cameraMode === 'SCREEN') {
      desiredPos.set(-4.0, 3.35, -6.2);
      desiredTarget.set(-4.85, 3.35, -11.6);
      dampSpeed = 4.6;
    } else if (cameraMode === 'TABLES') {
      // Stage POV looking out over all 10 concentric crescent IPL franchise pods
      desiredPos.set(0, 5.6, -7.8);
      desiredTarget.set(0, 0.7, 2.0);
      dampSpeed = 3.8;
    } else if (cameraMode === 'BIDDER') {
      const idx = highestIndex >= 0 ? highestIndex : userIndex >= 0 ? userIndex : 0;
      const cut = computeBidderCloseUp(idx, total);
      desiredPos.copy(cut.pos);
      desiredTarget.copy(cut.target);
      dampSpeed = 4.4;
    } else if (cameraMode === 'USER_DESK') {
      const idx = userIndex >= 0 ? userIndex : 0;
      const view = computeUserOverShoulder(idx, total);
      desiredPos.copy(view.pos);
      desiredTarget.copy(view.target);
      dampSpeed = 4.2;
    } else {
      // 'ACTION' TV Broadcast Auto-Director
      if (status === 'PLAYER_SOLD' || status === 'PLAYER_UNSOLD') {
        desiredPos.set(-3.2, 2.8, -5.8);
        desiredTarget.set(-4.2, 3.2, -11.5);
        dampSpeed = 4.4;
      } else if (autoPhaseRef.current.type === 'LOT_REVEAL' && now < autoPhaseRef.current.until) {
        desiredPos.set(-3.9 + Math.sin(t * 0.2) * 0.25, 3.35, -6.4);
        desiredTarget.set(-4.85, 3.35, -11.6);
        dampSpeed = 3.8;
      } else if (
        autoPhaseRef.current.type === 'BIDDER_CUT' &&
        now < autoPhaseRef.current.until &&
        highestIndex >= 0
      ) {
        const cut = computeBidderCloseUp(highestIndex, total);
        desiredPos.copy(cut.pos);
        desiredTarget.copy(cut.target);
        dampSpeed = 4.8;
      } else {
        desiredPos.set(Math.sin(t * 0.12) * 0.65, 5.0, 11.0);
        desiredTarget.set(0, 2.65, -8.2);
        dampSpeed = 2.8;
      }
    }

    camera.position.x = THREE.MathUtils.damp(camera.position.x, desiredPos.x, dampSpeed, delta);
    camera.position.y = THREE.MathUtils.damp(camera.position.y, desiredPos.y, dampSpeed, delta);
    camera.position.z = THREE.MathUtils.damp(camera.position.z, desiredPos.z, dampSpeed, delta);

    lookAtVec.current.x = THREE.MathUtils.damp(lookAtVec.current.x, desiredTarget.x, dampSpeed + 0.8, delta);
    lookAtVec.current.y = THREE.MathUtils.damp(lookAtVec.current.y, desiredTarget.y, dampSpeed + 0.8, delta);
    lookAtVec.current.z = THREE.MathUtils.damp(lookAtVec.current.z, desiredTarget.z, dampSpeed + 0.8, delta);

    camera.lookAt(lookAtVec.current);
  });

  return cameraMode === 'FREE' ? (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      target={[0, 1.9, -4.8]}
      minDistance={3}
      maxDistance={26}
      maxPolarAngle={Math.PI / 2 - 0.04}
      enableDamping
    />
  ) : null;
}
