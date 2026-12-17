import { Environment } from '@react-three/drei';
import { Canvas } from '@react-three/fiber';
import { Suspense, useEffect, useState } from 'react';
import * as THREE from 'three';
import { assetUrl } from '../../utils/assetUrl.js';
import { checkWebGLAvailable, preloadArenaAssets, Scene3DErrorBoundary } from './assetPreload.js';
import { AuctionStageAndScreen } from './AuctionStageAndScreen.jsx';
import { BroadcastCameraRig } from './BroadcastCameraRig.jsx';
import { FranchiseTablesRing } from './FranchiseTablesRing.jsx';
import { VenueArchitecture } from './VenueArchitecture.jsx';

export function AuctionHall3D({
  auction,
  currentPlayer,
  squads = [],
  highestBidderSquad = null,
  recentBids = [],
  secondsLeft = 0,
  lotDuration = 25,
  userFranchiseCode = '',
  cameraMode = 'ACTION',
  fallback = null,
}) {
  const [webglSupported] = useState(() => checkWebGLAvailable());

  useEffect(() => {
    if (webglSupported) {
      preloadArenaAssets();
    }
  }, [webglSupported]);

  if (!webglSupported) {
    return fallback;
  }

  const latestBid = recentBids?.[0] || null;
  const lastBidKey = latestBid ? `${latestBid._id || latestBid.franchiseCode}-${latestBid.amount}` : '';

  return (
    <Scene3DErrorBoundary fallback={fallback}>
      <div className="absolute inset-0 bg-[#040712]">
        <Canvas
          shadows
          dpr={[1, 1.25]}
          style={{ width: '100%', height: '100%', display: 'block' }}
          camera={{ position: [0, 5.15, 11.4], fov: 50, near: 0.2, far: 110 }}
          gl={{
            antialias: true,
            powerPreference: 'high-performance',
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.05,
          }}
        >
          <color attach="background" args={['#050914']} />
          <fog attach="fog" args={['#050914', 24, 58]} />

          {/* Indoor Studio/Arena IBL Lighting */}
          <Suspense fallback={null}>
            <Environment files={assetUrl('/hdri/ballroom_1k.hdr')} environmentIntensity={0.45} />
          </Suspense>

          {/* Even Architectural Broadcast Lighting (Zero harsh glare orbs) */}
          <ambientLight intensity={0.48} color="#dbeafe" />
          <hemisphereLight args={['#93c5fd', '#0f172a', 0.55]} />

          {/* Overhead Stage Key Directional Light */}
          <directionalLight
            position={[4, 13, 6]}
            intensity={1.35}
            color="#fff7ed"
            castShadow
            shadow-mapSize={[512, 512]}
            shadow-camera-left={-18}
            shadow-camera-right={18}
            shadow-camera-top={18}
            shadow-camera-bottom={-18}
            shadow-bias={-0.0005}
          />

          {/* Soft Warm & Cool Rim Accents */}
          <directionalLight position={[-10, 9, -6]} intensity={0.55} color="#fbbf24" />
          <directionalLight position={[10, 9, -6]} intensity={0.55} color="#60a5fa" />

          <Suspense fallback={null}>
            <VenueArchitecture />
            <AuctionStageAndScreen
              auction={auction}
              squads={squads}
              currentPlayer={currentPlayer}
              highestBidderSquad={highestBidderSquad}
              secondsLeft={secondsLeft}
              lotDuration={lotDuration}
            />
            <FranchiseTablesRing
              auction={auction}
              squads={squads}
              recentBids={recentBids}
            />
          </Suspense>

          <BroadcastCameraRig
            cameraMode={cameraMode}
            squads={squads}
            userFranchiseCode={userFranchiseCode}
            highestBidderSquad={highestBidderSquad}
            lastBidKey={lastBidKey}
            lotNumber={auction?.currentLot?.lotNumber || 0}
            status={auction?.status || 'IN_PROGRESS'}
          />
        </Canvas>
      </div>
    </Scene3DErrorBoundary>
  );
}
