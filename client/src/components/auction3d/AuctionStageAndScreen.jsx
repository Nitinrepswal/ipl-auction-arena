import { Clone, useGLTF, useTexture } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { resolveFranchiseAsset } from '../../config/franchiseRegistry.js';
import { assetUrl } from '../../utils/assetUrl.js';
import { formatINR, formatRoleLabel } from '../../utils/currency.js';
import { MODEL_PATHS, TEXTURE_PATHS } from './assetPreload.js';
import { HUMAN_MODEL_PATHS, RocketboxCharacter } from './HumanCharacters.jsx';

function drawRoundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function formatStageStats(bat = {}, bowl = {}) {
  const parts = [];
  const matches = bat.matches ?? bowl.matches;
  if (matches !== null && matches !== undefined) parts.push(`MAT ${matches}`);
  if (bat.runs !== null && bat.runs !== undefined && (bat.runs > 0 || !bowl.wickets)) {
    parts.push(`RUNS ${bat.runs}`);
    if (bat.average !== null && bat.average !== undefined) parts.push(`AVG ${bat.average}`);
    if (bat.strikeRate !== null && bat.strikeRate !== undefined) parts.push(`SR ${bat.strikeRate}`);
  }
  if (bowl.wickets !== null && bowl.wickets !== undefined && bowl.wickets > 0) {
    parts.push(`WKTS ${bowl.wickets}`);
    if (bowl.economy !== null && bowl.economy !== undefined) parts.push(`ECON ${bowl.economy}`);
  }
  return parts.length > 0 ? parts.join('   •   ') : 'OFFICIAL STATS VERIFIED';
}

export function AuctionStageAndScreen({
  auction,
  squads = [],
  currentPlayer,
  highestBidderSquad,
  secondsLeft = 0,
  lotDuration = 25,
}) {
  const walnutTex = useTexture(TEXTURE_PATHS.walnut);
  const plantModel = useGLTF(MODEL_PATHS.plant);

  const plantParts = useMemo(() => {
    const n = plantModel?.nodes || {};
    return ['pachira_aquatica_01_bark_b', 'pachira_aquatica_01_leaves_b']
      .map((k) => n[k])
      .filter(Boolean);
  }, [plantModel]);

  const player = currentPlayer?.player || null;
  const currentLot = auction?.currentLot || {};
  const isSold = auction?.status === 'PLAYER_SOLD';
  const isUnsold = auction?.status === 'PLAYER_UNSOLD';
  const highestAsset = highestBidderSquad
    ? resolveFranchiseAsset(highestBidderSquad.franchiseId, highestBidderSquad.franchiseCode)
    : null;

  const [loadedPortrait, setLoadedPortrait] = useState(null);
  const rawPhoto = player?.photoUrl || player?.imageUrl || null;
  const photoUrl = rawPhoto ? assetUrl(rawPhoto) : null;

  useEffect(() => {
    if (!photoUrl) {
      setLoadedPortrait(null);
      return undefined;
    }
    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (!cancelled) setLoadedPortrait({ src: photoUrl, img });
    };
    img.onerror = () => {
      if (!cancelled) setLoadedPortrait(null);
    };
    img.src = photoUrl;
    return () => {
      cancelled = true;
    };
  }, [photoUrl]);

  // High-res Canvases for:
  // 1) Left Main Player LED (1920x960)
  // 2) Right Main 10-Team Purse & Live Bids LED (1920x960)
  // 3) Outer Flanking Wing LED Panels (1024x512)
  // 4) Central IPL Crest Tower + Podium + Flanking White Desk Aprons
  const {
    ledCanvas,
    ledTexture,
    boardCanvas,
    boardTexture,
    wingCanvas,
    wingTexture,
    towerTex,
    podiumTex,
    presenterDeskTex,
    bcciDeskTex,
  } = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 1920;
    canvas.height = 960;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;

    const bc = document.createElement('canvas');
    bc.width = 1920;
    bc.height = 960;
    const bt = new THREE.CanvasTexture(bc);
    bt.colorSpace = THREE.SRGBColorSpace;
    bt.anisotropy = 8;

    const wc = document.createElement('canvas');
    wc.width = 1024;
    wc.height = 512;
    const wt = new THREE.CanvasTexture(wc);
    wt.colorSpace = THREE.SRGBColorSpace;

    // Central IPL Trophy / Crest Tower Graphic
    const tc = document.createElement('canvas');
    tc.width = 512;
    tc.height = 1024;
    const tctx = tc.getContext('2d');
    if (tctx) {
      const grad = tctx.createLinearGradient(0, 0, 0, 1024);
      grad.addColorStop(0, '#1e3a8a');
      grad.addColorStop(0.5, '#0f2361');
      grad.addColorStop(1, '#081236');
      tctx.fillStyle = grad;
      tctx.fillRect(0, 0, 512, 1024);
      tctx.strokeStyle = '#93c5fd';
      tctx.lineWidth = 10;
      tctx.strokeRect(18, 18, 476, 988);

      // Emblem Circle
      tctx.fillStyle = '#09153b';
      tctx.beginPath();
      tctx.arc(256, 360, 155, 0, Math.PI * 2);
      tctx.fill();
      tctx.lineWidth = 8;
      tctx.strokeStyle = '#f59e0b';
      tctx.stroke();

      tctx.textAlign = 'center';
      tctx.font = '900 72px system-ui, -apple-system, sans-serif';
      tctx.fillStyle = '#ffffff';
      tctx.fillText('TATA', 256, 325);
      tctx.font = '900 108px system-ui, -apple-system, sans-serif';
      tctx.fillStyle = '#fbbf24';
      tctx.fillText('IPL', 256, 425);
      tctx.font = '900 40px system-ui, -apple-system, sans-serif';
      tctx.fillStyle = '#93c5fd';
      tctx.fillText('2027 AUCTION', 256, 610);
      tctx.font = '700 28px system-ui, -apple-system, sans-serif';
      tctx.fillStyle = '#e2e8f0';
      tctx.fillText('OFFICIAL PLAYER', 256, 680);
      tctx.fillText('AUCTION ARENA', 256, 720);
      tctx.textAlign = 'left';
    }
    const tt = new THREE.CanvasTexture(tc);
    tt.colorSpace = THREE.SRGBColorSpace;

    const pc = document.createElement('canvas');
    pc.width = 512;
    pc.height = 192;
    const pctx = pc.getContext('2d');
    if (pctx) {
      pctx.fillStyle = '#091642';
      pctx.fillRect(0, 0, 512, 192);
      pctx.fillStyle = '#f59e0b';
      pctx.fillRect(0, 0, 512, 10);
      pctx.fillRect(0, 182, 512, 10);
      pctx.textAlign = 'center';
      pctx.font = '900 42px system-ui, -apple-system, sans-serif';
      pctx.fillStyle = '#fbbf24';
      pctx.fillText('TATA IPL 2027', 256, 86);
      pctx.font = '800 26px system-ui, -apple-system, sans-serif';
      pctx.fillStyle = '#ffffff';
      pctx.fillText('OFFICIAL AUCTIONEER', 256, 136);
    }
    const pt = new THREE.CanvasTexture(pc);
    pt.colorSpace = THREE.SRGBColorSpace;

    const makeDeskTex = (title, sub, border) => {
      const dc = document.createElement('canvas');
      dc.width = 512;
      dc.height = 160;
      const dctx = dc.getContext('2d');
      if (dctx) {
        dctx.fillStyle = '#0c1c4d';
        dctx.fillRect(0, 0, 512, 160);
        dctx.fillStyle = border;
        dctx.fillRect(0, 0, 512, 14);
        dctx.textAlign = 'center';
        dctx.font = '900 30px system-ui, -apple-system, sans-serif';
        dctx.fillStyle = '#ffffff';
        dctx.fillText(title, 256, 74);
        dctx.font = '800 22px system-ui, -apple-system, sans-serif';
        dctx.fillStyle = border;
        dctx.fillText(sub, 256, 122);
      }
      const dt = new THREE.CanvasTexture(dc);
      dt.colorSpace = THREE.SRGBColorSpace;
      return dt;
    };

    return {
      ledCanvas: canvas,
      ledTexture: tex,
      boardCanvas: bc,
      boardTexture: bt,
      wingCanvas: wc,
      wingTexture: wt,
      towerTex: tt,
      podiumTex: pt,
      presenterDeskTex: makeDeskTex('LIVE STUDIO PRESENTERS', 'TATA IPL 2027 BROADCAST', '#38bdf8'),
      bcciDeskTex: makeDeskTex('IPL GOVERNING COUNCIL', 'OFFICIAL AUCTION DESK', '#fbbf24'),
    };
  }, []);

  useEffect(() => {
    return () => {
      ledTexture.dispose();
      boardTexture.dispose();
      wingTexture.dispose();
      towerTex.dispose();
      podiumTex.dispose();
      presenterDeskTex.dispose();
      bcciDeskTex.dispose();
    };
  }, [ledTexture, boardTexture, wingTexture, towerTex, podiumTex, presenterDeskTex, bcciDeskTex]);

  // Repaint Left Main Player Profile LED
  useEffect(() => {
    const ctx = ledCanvas.getContext('2d');
    if (!ctx) return;

    const W = ledCanvas.width;
    const H = ledCanvas.height;

    const bgGrad = ctx.createLinearGradient(0, 0, W, H);
    bgGrad.addColorStop(0, '#071436');
    bgGrad.addColorStop(0.55, '#0d2159');
    bgGrad.addColorStop(1, '#06102b');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    const glow = ctx.createRadialGradient(540, 440, 40, 540, 440, 620);
    glow.addColorStop(0, highestAsset ? `${highestAsset.primaryColor}45` : 'rgba(59,130,246,0.28)');
    glow.addColorStop(1, 'transparent');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = 'rgba(4, 10, 28, 0.9)';
    ctx.fillRect(0, 0, W, 112);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(0, 108, W, 4);

    ctx.font = '900 34px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#fbbf24';
    ctx.fillText(`PLAYER PROFILE   •   LOT #${currentLot.lotNumber || 0}`, 64, 68);

    const setBadge = (currentPlayer?.setName || auction?.currentSet || 'AUCTION POOL').toUpperCase();
    ctx.font = '800 30px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillStyle = '#93c5fd';
    ctx.fillText(`SET: ${setBadge}`, W - 64, 68);
    ctx.textAlign = 'left';

    if (!player) {
      ctx.font = '800 64px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = '#e2e8f0';
      ctx.textAlign = 'center';
      ctx.fillText('AWAITING NEXT LOT ON STAGE', W / 2, H / 2);
      ctx.textAlign = 'left';
      ledTexture.needsUpdate = true;
      return;
    }

    const px = 72;
    const py = 165;
    const pw = 510;
    const ph = 640;

    drawRoundRect(ctx, px, py, pw, ph, 24);
    ctx.fillStyle = '#091638';
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = highestAsset?.primaryColor || '#38bdf8';
    ctx.stroke();

    if (loadedPortrait && loadedPortrait.src === photoUrl) {
      ctx.save();
      drawRoundRect(ctx, px + 6, py + 6, pw - 12, ph - 12, 20);
      ctx.clip();
      const img = loadedPortrait.img;
      const scale = Math.max((pw - 12) / img.width, (ph - 12) / img.height);
      const dw = img.width * scale;
      const dh = img.height * scale;
      ctx.drawImage(img, px + (pw - dw) / 2, py + Math.max(6, (ph - dh) * 0.18), dw, dh);
      ctx.restore();
    } else {
      const initials = player.name
        .split(' ')
        .map((w) => w[0])
        .slice(0, 2)
        .join('')
        .toUpperCase();
      ctx.font = '900 150px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = 'rgba(251, 191, 36, 0.35)';
      ctx.textAlign = 'center';
      ctx.fillText(initials, px + pw / 2, py + ph / 2 + 45);
      ctx.textAlign = 'left';
    }

    ctx.fillStyle = 'rgba(4, 8, 20, 0.9)';
    ctx.fillRect(px + 6, py + ph - 92, pw - 12, 86);
    ctx.font = '900 32px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#fbbf24';
    ctx.fillText(`SIM OVR ${player.ratings?.overall ?? '—'}`, px + 30, py + ph - 38);
    ctx.font = '800 24px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#34d399';
    ctx.textAlign = 'right';
    ctx.fillText((player.verification?.status || 'VERIFIED').toUpperCase(), px + pw - 30, py + ph - 38);
    ctx.textAlign = 'left';

    const cx = 640;
    ctx.fillStyle = '#1d4ed8';
    drawRoundRect(ctx, cx, 170, 290, 56, 10);
    ctx.fill();
    ctx.font = '800 26px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(formatRoleLabel(player.role).toUpperCase(), cx + 22, 208);

    ctx.fillStyle = player.isOverseas ? '#6d28d9' : '#047857';
    drawRoundRect(ctx, cx + 310, 170, 320, 56, 10);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillText(
      `${player.country.toUpperCase()} (${player.isOverseas ? 'OVERSEAS' : 'DOMESTIC'})`,
      cx + 330,
      208
    );

    ctx.font = '900 84px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(player.name.toUpperCase(), cx, 328, 1210);

    ctx.font = '700 30px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#cbd5e1';
    const styleLine = [
      player.age ? `AGE ${player.age}` : null,
      player.classification || (player.isCapped ? 'CAPPED' : 'UNCAPPED'),
      player.battingStyle?.replace(/_/g, ' '),
      player.bowlingStyle && player.bowlingStyle !== 'NONE'
        ? player.bowlingStyle.replace(/_/g, ' ')
        : null,
    ]
      .filter(Boolean)
      .join('   •   ');
    ctx.fillText(styleLine, cx, 385, 1200);

    ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
    drawRoundRect(ctx, cx, 425, 1200, 120, 14);
    ctx.fill();
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(cx, 425, 8, 120);
    ctx.font = '800 22px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#fbbf24';
    ctx.fillText('VERIFIED IPL CAREER SNAPSHOT (CRICSHEET ODBL)', cx + 28, 466);
    ctx.font = '800 32px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#f8fafc';
    ctx.fillText(
      formatStageStats(player.stats?.batting?.overall, player.stats?.bowling?.overall),
      cx + 28,
      516,
      1140
    );

    ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
    drawRoundRect(ctx, cx, 578, 560, 225, 18);
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.45)';
    ctx.stroke();

    ctx.font = '800 24px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#94a3b8';
    ctx.fillText(highestAsset ? 'CURRENT HIGHEST BID' : 'OPENING BASE PRICE', cx + 32, 626);

    ctx.font = '900 92px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#fbbf24';
    ctx.fillText(formatINR(currentLot.currentBid || currentPlayer?.basePrice || 0), cx + 32, 728);

    ctx.font = '700 24px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText(`BASE PRICE: ${formatINR(currentPlayer?.basePrice || 0)}`, cx + 32, 778);

    ctx.fillStyle = highestAsset ? `${highestAsset.primaryColor}30` : 'rgba(15, 23, 42, 0.85)';
    drawRoundRect(ctx, cx + 590, 578, 610, 225, 18);
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = highestAsset?.primaryColor || '#334155';
    ctx.stroke();

    ctx.font = '800 24px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText('HIGHEST BIDDING FRANCHISE', cx + 622, 626);

    if (highestAsset) {
      ctx.font = '900 68px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = highestAsset.displayColor || '#ffffff';
      ctx.fillText(highestAsset.code, cx + 622, 714);
      ctx.font = '800 32px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(highestAsset.officialName.toUpperCase(), cx + 622, 768, 540);
    } else {
      ctx.font = '800 40px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = '#64748b';
      ctx.fillText('AWAITING OPENING BID', cx + 622, 718);
    }

    ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
    ctx.fillRect(0, H - 64, W, 64);
    const ratio = Math.min(1, Math.max(0, secondsLeft / Math.max(1, lotDuration)));
    ctx.fillStyle = secondsLeft <= 5 ? '#f43f5e' : '#fbbf24';
    ctx.fillRect(0, H - 64, W * ratio, 14);
    ctx.font = '900 30px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = secondsLeft <= 5 ? '#fda4af' : '#f8fafc';
    ctx.fillText(
      isSold
        ? `SOLD TO ${highestAsset?.officialName?.toUpperCase() || ''} FOR ${formatINR(currentLot.currentBid || 0)}`
        : isUnsold
          ? `${player.name.toUpperCase()} — PASSED UNSOLD`
          : `SHOT CLOCK: ${secondsLeft}s REMAINING`,
      64,
      H - 18
    );

    if (isSold || isUnsold) {
      ctx.fillStyle = isSold ? 'rgba(6, 78, 59, 0.8)' : 'rgba(136, 19, 55, 0.8)';
      ctx.fillRect(0, 0, W, H);
      drawRoundRect(ctx, W / 2 - 470, H / 2 - 175, 940, 350, 28);
      ctx.fillStyle = isSold ? '#041c13' : '#240710';
      ctx.fill();
      ctx.lineWidth = 10;
      ctx.strokeStyle = isSold ? '#34d399' : '#fb7185';
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.font = '900 120px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = isSold ? '#6ee7b7' : '#fda4af';
      ctx.fillText(isSold ? 'SOLD!' : 'UNSOLD', W / 2, H / 2 + 12);

      if (isSold && highestAsset) {
        ctx.font = '900 44px system-ui, -apple-system, sans-serif';
        ctx.fillStyle = '#ffffff';
        ctx.fillText(
          `${highestAsset.officialName.toUpperCase()} (${highestAsset.code})  •  ${formatINR(currentLot.currentBid || 0)}`,
          W / 2,
          H / 2 + 102
        );
      } else if (isUnsold) {
        ctx.font = '800 36px system-ui, -apple-system, sans-serif';
        ctx.fillStyle = '#fecdd3';
        ctx.fillText('ELIGIBLE FOR UNSOLD ROUND', W / 2, H / 2 + 100);
      }
      ctx.textAlign = 'left';
    }

    ledTexture.needsUpdate = true;
  }, [
    ledCanvas,
    ledTexture,
    player,
    currentPlayer,
    currentLot.lotNumber,
    currentLot.currentBid,
    auction?.currentSet,
    highestAsset,
    secondsLeft,
    lotDuration,
    isSold,
    isUnsold,
    loadedPortrait,
    photoUrl,
  ]);

  // Repaint Right Main 10-Team Purse & Squad Tracker Board LED
  useEffect(() => {
    const ctx = boardCanvas.getContext('2d');
    if (!ctx) return;
    const W = boardCanvas.width;
    const H = boardCanvas.height;

    const grad = ctx.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, '#071436');
    grad.addColorStop(1, '#050b1f');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = 'rgba(4, 10, 28, 0.9)';
    ctx.fillRect(0, 0, W, 112);
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(0, 108, W, 4);

    ctx.font = '900 36px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#fbbf24';
    ctx.fillText('FRANCHISE PURSES & SQUAD TRACKER', 64, 68);
    ctx.font = '800 28px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillStyle = '#93c5fd';
    ctx.fillText(`ACTIVE LOT #${currentLot.lotNumber || 0}`, W - 64, 68);
    ctx.textAlign = 'left';

    const maxSq = auction?.config?.maxSquadSize || 25;
    const maxOs = auction?.config?.maxOverseas || 8;
    const cols = 2;
    const cellW = 875;
    const cellH = 142;

    squads.slice(0, 10).forEach((sq, i) => {
      const a = resolveFranchiseAsset(sq.franchiseId, sq.franchiseCode);
      const col = Math.floor(i / 5);
      const row = i % 5;
      const x = 64 + col * (cellW + 42);
      const y = 142 + row * (cellH + 16);
      const isLeader = highestBidderSquad?.franchiseCode === a.code;

      drawRoundRect(ctx, x, y, cellW, cellH, 14);
      ctx.fillStyle = isLeader ? `${a.primaryColor}45` : 'rgba(15, 23, 42, 0.85)';
      ctx.fill();
      ctx.lineWidth = isLeader ? 4 : 2;
      ctx.strokeStyle = isLeader ? '#fbbf24' : 'rgba(148, 163, 184, 0.25)';
      ctx.stroke();

      ctx.fillStyle = a.primaryColor;
      ctx.fillRect(x, y + 10, 14, cellH - 20);

      ctx.font = '900 36px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = isLeader ? '#fbbf24' : '#ffffff';
      ctx.fillText(a.code, x + 36, y + 58);

      ctx.font = '700 22px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = '#cbd5e1';
      ctx.fillText(a.officialName.toUpperCase(), x + 36, y + 98, 430);

      ctx.font = '700 20px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = '#94a3b8';
      ctx.fillText(`SQUAD ${sq.squadSize}/${maxSq}  •  OS ${sq.overseasCount}/${maxOs}`, x + 36, y + 126);

      ctx.textAlign = 'right';
      ctx.font = '900 44px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = '#34d399';
      ctx.fillText(formatINR(sq.remainingPurse), x + cellW - 28, y + 66);

      ctx.font = '800 22px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = isLeader ? '#fbbf24' : sq.isUserControlled ? '#38bdf8' : '#64748b';
      ctx.fillText(
        isLeader ? 'HIGHEST BIDDER' : sq.isUserControlled ? 'YOUR TEAM' : 'ACTIVE',
        x + cellW - 28,
        y + 114
      );
      ctx.textAlign = 'left';
    });

    if (cols > 0) boardTexture.needsUpdate = true;
  }, [boardCanvas, boardTexture, squads, highestBidderSquad, currentLot.lotNumber, auction?.config]);

  // Repaint Flanking Wide Panoramic Wing LED Screens (showing active Player Name + Current Bid like reference photo!)
  useEffect(() => {
    const ctx = wingCanvas.getContext('2d');
    if (!ctx) return;
    const W = wingCanvas.width;
    const H = wingCanvas.height;

    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, '#0a1b4f');
    g.addColorStop(0.5, highestAsset ? `${highestAsset.primaryColor}55` : '#17388a');
    g.addColorStop(1, '#071130');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(0, 0, W, 14);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(0, H - 14, W, 14);

    // Subtle geometric studio diagonal waves
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.beginPath();
    ctx.moveTo(0, H);
    ctx.lineTo(W * 0.65, 0);
    ctx.lineTo(W, 0);
    ctx.lineTo(W * 0.35, H);
    ctx.closePath();
    ctx.fill();

    ctx.textAlign = 'center';
    ctx.font = '900 34px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#93c5fd';
    ctx.fillText(`TATA IPL 2027   •   LOT #${currentLot.lotNumber || 0}`, W / 2, 92);

    ctx.font = '900 66px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText((player?.name || 'NEXT PLAYER').toUpperCase(), W / 2, 225, W - 80);

    ctx.font = '900 84px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#fbbf24';
    ctx.fillText(formatINR(currentLot.currentBid || currentPlayer?.basePrice || 0), W / 2, 345);

    ctx.font = '900 42px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = isSold ? '#34d399' : isUnsold ? '#fb7185' : highestAsset?.displayColor || '#e2e8f0';
    ctx.fillText(
      isSold
        ? `SOLD • ${highestAsset?.code || ''}`
        : isUnsold
          ? 'UNSOLD'
          : highestAsset
            ? `${highestAsset.code} LEADS  •  ${secondsLeft}s`
            : `OPEN BID  •  ${secondsLeft}s`,
      W / 2,
      440
    );
    ctx.textAlign = 'left';
    wingTexture.needsUpdate = true;
  }, [
    wingCanvas,
    wingTexture,
    player?.name,
    highestAsset,
    currentLot.lotNumber,
    currentLot.currentBid,
    currentPlayer?.basePrice,
    secondsLeft,
    isSold,
    isUnsold,
  ]);

  const gavelPivotRef = useRef();
  const slamAngleRef = useRef(0.35);

  useFrame((_, delta) => {
    if (!gavelPivotRef.current) return;
    const targetAngle = isSold || isUnsold ? -0.06 : 0.45 + Math.sin(performance.now() * 0.0025) * 0.06;
    const speed = isSold || isUnsold ? 22 : 5;
    slamAngleRef.current = THREE.MathUtils.damp(slamAngleRef.current, targetAngle, speed, delta);
    gavelPivotRef.current.rotation.x = slamAngleRef.current;
  });

  return (
    <group name="central-stage-and-screen">
      {/* 3-Stepped Curving Semicircular Auditorium Stage Platform (Matching Real IPL Hall Photo) */}
      <group position={[0, 0, -13.6]} scale={[1.45, 1, 0.72]}>
        {/* Top Main Stage Deck (height 0.58m) */}
        <mesh position={[0, 0.29, 0]} receiveShadow castShadow>
          <cylinderGeometry args={[10.0, 10.0, 0.58, 64, 1, false, -Math.PI * 0.5, Math.PI]} />
          <meshStandardMaterial
            map={walnutTex.map}
            normalMap={walnutTex.normalMap}
            roughnessMap={walnutTex.roughnessMap}
            color="#111827"
            roughness={0.55}
            metalness={0.18}
          />
        </mesh>
        {/* Glowing Cobalt Trim along Top Stage Lip */}
        <mesh position={[0, 0.58, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[10.0, 0.04, 10, 64, Math.PI]} />
          <meshStandardMaterial color="#38bdf8" emissive="#38bdf8" emissiveIntensity={1.2} toneMapped={false} />
        </mesh>

        {/* Middle Curved Step (height 0.38m) */}
        <mesh position={[0, 0.19, 0]} receiveShadow>
          <cylinderGeometry args={[10.55, 10.55, 0.38, 64, 1, false, -Math.PI * 0.5, Math.PI]} />
          <meshStandardMaterial color="#172033" roughness={0.6} metalness={0.22} />
        </mesh>
        <mesh position={[0, 0.385, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[10.55, 0.028, 8, 64, Math.PI]} />
          <meshStandardMaterial color="#93c5fd" emissive="#60a5fa" emissiveIntensity={0.9} toneMapped={false} />
        </mesh>

        {/* Lower Front Curved Step (height 0.19m) */}
        <mesh position={[0, 0.095, 0]} receiveShadow>
          <cylinderGeometry args={[11.1, 11.1, 0.19, 64, 1, false, -Math.PI * 0.5, Math.PI]} />
          <meshStandardMaterial color="#1e293b" roughness={0.65} metalness={0.22} />
        </mesh>
        <mesh position={[0, 0.195, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[11.1, 0.026, 8, 64, Math.PI]} />
          <meshStandardMaterial color="#e2e8f0" emissive="#93c5fd" emissiveIntensity={0.7} toneMapped={false} />
        </mesh>
      </group>

      {/* Center Stage Flanking Botanical Planters */}
      {[-8.4, 8.4].map((px) => (
        <group key={`stage-plant-${px}`} position={[px, 0.58, -8.5]}>
          <mesh position={[0, 0.28, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[0.42, 0.34, 0.56, 20]} />
            <meshStandardMaterial color="#1e293b" metalness={0.5} roughness={0.35} />
          </mesh>
          <group position={[0, 0.52, 0]} scale={1.75}>
            {plantParts.map((node, idx) => (
              <Clone key={`plant-${px}-${idx}`} object={node} />
            ))}
          </group>
        </group>
      ))}

      {/* Iconic Central IPL Vertical Feature Tower & Angled Pylons behind Auctioneer */}
      <group position={[0, 3.25, -11.55]}>
        <mesh castShadow>
          <boxGeometry args={[2.5, 5.2, 0.32]} />
          <meshStandardMaterial color="#0f256e" metalness={0.45} roughness={0.35} />
        </mesh>
        <mesh position={[0, 0, 0.18]}>
          <planeGeometry args={[2.3, 4.9]} />
          <meshBasicMaterial map={towerTex} toneMapped={false} />
        </mesh>
        {[-1.55, 1.55].map((px) => (
          <mesh key={`pylon-${px}`} position={[px, 0, -0.05]} rotation={[0, px < 0 ? 0.22 : -0.22, 0]}>
            <boxGeometry args={[0.62, 5.3, 0.22]} />
            <meshStandardMaterial color="#1e40af" emissive="#1d4ed8" emissiveIntensity={0.45} metalness={0.5} roughness={0.3} />
          </mesh>
        ))}
      </group>

      {/* Signature Illuminated Elliptical Overhead Halo Canopy Above Central Auctioneer */}
      <group position={[0, 5.7, -9.85]}>
        {/* Outer Dark Metallic Canopy Disc */}
        <mesh scale={[1.65, 1, 1.0]}>
          <cylinderGeometry args={[2.35, 2.55, 0.24, 48]} />
          <meshStandardMaterial color="#0f172a" metalness={0.75} roughness={0.28} />
        </mesh>
        {/* Glowing White-Blue Elliptical Halo Under-Rim */}
        <mesh position={[0, -0.11, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[1.65, 1.0, 1]}>
          <ringGeometry args={[1.65, 2.42, 48]} />
          <meshBasicMaterial color="#dbeafe" toneMapped={false} side={THREE.DoubleSide} />
        </mesh>
        <mesh position={[0, -0.1, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[1.65, 1.0, 1]}>
          <circleGeometry args={[1.62, 48]} />
          <meshStandardMaterial color="#1e3a8a" emissive="#2563eb" emissiveIntensity={0.9} toneMapped={false} side={THREE.DoubleSide} />
        </mesh>
        {/* Warm Broadcast Downlight under Canopy onto Auctioneer */}
        <pointLight position={[0, -0.6, 0.2]} color="#e0f2fe" intensity={3.2} distance={8} decay={2} />
      </group>

      {/* Curved Panoramic 4-Screen Stage LED Wall Backdrop */}
      {/* 1) Left-Inner Giant Player Profile LED Screen */}
      <group position={[-4.85, 3.35, -11.6]} rotation={[0, 0.16, 0]}>
        <mesh castShadow>
          <boxGeometry args={[6.1, 3.35, 0.28]} />
          <meshStandardMaterial color="#0b1120" metalness={0.75} roughness={0.28} />
        </mesh>
        <mesh position={[0, 0, 0.16]}>
          <planeGeometry args={[5.85, 3.05]} />
          <meshBasicMaterial map={ledTexture} toneMapped={false} />
        </mesh>
      </group>

      {/* 2) Right-Inner Live 10-Team Purse & Squad Tracker LED Screen */}
      <group position={[4.85, 3.35, -11.6]} rotation={[0, -0.16, 0]}>
        <mesh castShadow>
          <boxGeometry args={[6.1, 3.35, 0.28]} />
          <meshStandardMaterial color="#0b1120" metalness={0.75} roughness={0.28} />
        </mesh>
        <mesh position={[0, 0, 0.16]}>
          <planeGeometry args={[5.85, 3.05]} />
          <meshBasicMaterial map={boardTexture} toneMapped={false} />
        </mesh>
      </group>

      {/* 3 & 4) Left-Outer & Right-Outer Panoramic Wing LED Panels */}
      {[-10.45, 10.45].map((wx) => (
        <group key={`wing-led-${wx}`} position={[wx, 3.35, -10.1]} rotation={[0, wx < 0 ? 0.36 : -0.36, 0]}>
          <mesh castShadow>
            <boxGeometry args={[5.1, 3.35, 0.26]} />
            <meshStandardMaterial color="#0b1120" metalness={0.75} roughness={0.28} />
          </mesh>
          <mesh position={[0, 0, 0.145]}>
            <planeGeometry args={[4.85, 3.05]} />
            <meshBasicMaterial map={wingTexture} toneMapped={false} />
          </mesh>
        </group>
      ))}

      {/* Central Standing Auctioneer Under Halo Canopy */}
      <RocketboxCharacter
        modelPath={HUMAN_MODEL_PATHS.femaleBiz1}
        clipName={auction?.status === 'IN_PROGRESS' ? 'talk' : isSold || isUnsold ? 'wave' : 'idle'}
        position={[0, 0.58, -9.15]}
        rotation={[0, 0, 0]}
        phaseOffset={0.2}
      />

      {/* Stage-Left Curved White & Navy Studio Presenters Desk */}
      <group name="broadcast-presenter-desk" position={[-4.6, 0.58, -8.35]} rotation={[0, 0.16, 0]}>
        <mesh position={[0, 0.44, 0]} castShadow receiveShadow>
          <boxGeometry args={[3.35, 0.88, 0.78]} />
          <meshStandardMaterial color="#e2e8f0" roughness={0.32} metalness={0.18} />
        </mesh>
        <mesh position={[0, 0.9, 0]} castShadow>
          <boxGeometry args={[3.55, 0.06, 0.92]} />
          <meshPhysicalMaterial color="#f8fafc" roughness={0.18} metalness={0.15} clearcoat={0.85} />
        </mesh>
        <mesh position={[0, 0.44, 0.4]}>
          <planeGeometry args={[2.95, 0.68]} />
          <meshBasicMaterial map={presenterDeskTex} toneMapped={false} />
        </mesh>
        <RocketboxCharacter
          modelPath={HUMAN_MODEL_PATHS.femaleBiz2}
          clipName="talk"
          position={[-0.7, 0, -0.64]}
          rotation={[0, 0.1, 0]}
          phaseOffset={1.4}
        />
        <RocketboxCharacter
          modelPath={HUMAN_MODEL_PATHS.maleBiz2}
          clipName="listen"
          position={[0.7, 0, -0.64]}
          rotation={[0, -0.1, 0]}
          phaseOffset={2.6}
        />
      </group>

      {/* Stage-Right Curved White & Navy IPL Governing Council Officials Top Table */}
      <group name="bcci-officials-desk" position={[4.6, 0.58, -8.35]} rotation={[0, -0.16, 0]}>
        <mesh position={[0, 0.44, 0]} castShadow receiveShadow>
          <boxGeometry args={[3.35, 0.88, 0.78]} />
          <meshStandardMaterial color="#e2e8f0" roughness={0.32} metalness={0.18} />
        </mesh>
        <mesh position={[0, 0.9, 0]} castShadow>
          <boxGeometry args={[3.55, 0.06, 0.92]} />
          <meshPhysicalMaterial color="#f8fafc" roughness={0.18} metalness={0.15} clearcoat={0.85} />
        </mesh>
        <mesh position={[0, 0.44, 0.4]}>
          <planeGeometry args={[2.95, 0.68]} />
          <meshBasicMaterial map={bcciDeskTex} toneMapped={false} />
        </mesh>
        <RocketboxCharacter
          modelPath={HUMAN_MODEL_PATHS.maleBiz4}
          clipName="sit_table_idle"
          position={[-0.9, -0.4, -0.64]}
          rotation={[0, 0.08, 0]}
          phaseOffset={0.9}
        />
        <RocketboxCharacter
          modelPath={HUMAN_MODEL_PATHS.femaleBiz3}
          clipName="sit_table_idle"
          position={[0, -0.4, -0.64]}
          rotation={[0, 0, 0]}
          phaseOffset={1.6}
        />
        <RocketboxCharacter
          modelPath={HUMAN_MODEL_PATHS.maleBiz5}
          clipName="sit_table_idle"
          position={[0.9, -0.4, -0.64]}
          rotation={[0, -0.08, 0]}
          phaseOffset={2.4}
        />
      </group>

      {/* Central Auctioneer Lectern + Mics + Animated Gavel */}
      <group name="auctioneer-podium" position={[0, 0.58, -8.52]}>
        <mesh position={[0, 0.46, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.95, 0.92, 0.75]} />
          <meshStandardMaterial
            map={walnutTex.map}
            normalMap={walnutTex.normalMap}
            roughnessMap={walnutTex.roughnessMap}
            color="#1e293b"
            roughness={0.38}
            metalness={0.22}
          />
        </mesh>
        <mesh position={[0, 0.48, 0.39]}>
          <planeGeometry args={[1.6, 0.56]} />
          <meshBasicMaterial map={podiumTex} toneMapped={false} />
        </mesh>
        <mesh position={[0, 0.82, 0.39]}>
          <boxGeometry args={[1.72, 0.04, 0.05]} />
          <meshStandardMaterial color="#f59e0b" emissive="#f59e0b" emissiveIntensity={1.2} />
        </mesh>
        <mesh position={[0, 0.95, 0.04]} rotation={[0.12, 0, 0]} castShadow>
          <boxGeometry args={[2.15, 0.08, 0.95]} />
          <meshStandardMaterial color="#0f172a" roughness={0.3} metalness={0.25} />
        </mesh>

        {[-0.42, 0.42].map((mx) => (
          <group key={`mic-${mx}`} position={[mx, 1.0, 0.22]}>
            <mesh position={[0, 0.14, -0.06]} rotation={[-0.3, 0, 0]}>
              <cylinderGeometry args={[0.012, 0.014, 0.32, 10]} />
              <meshStandardMaterial color="#cbd5e1" metalness={0.9} roughness={0.2} />
            </mesh>
            <mesh position={[0, 0.29, -0.11]}>
              <sphereGeometry args={[0.03, 12, 12]} />
              <meshStandardMaterial color="#1e293b" metalness={0.6} roughness={0.4} />
            </mesh>
          </group>
        ))}

        <group position={[0.62, 1.01, 0.14]}>
          <mesh position={[0, 0.03, 0]} castShadow>
            <cylinderGeometry args={[0.13, 0.15, 0.06, 24]} />
            <meshStandardMaterial color="#1e110a" roughness={0.28} metalness={0.2} />
          </mesh>
          <group ref={gavelPivotRef} position={[0, 0.12, -0.22]}>
            <mesh position={[0, 0, 0.14]} rotation={[Math.PI / 2, 0, 0]} castShadow>
              <cylinderGeometry args={[0.016, 0.022, 0.32, 14]} />
              <meshStandardMaterial color="#78350f" roughness={0.35} />
            </mesh>
            <mesh position={[0, 0, 0.28]} rotation={[0, 0, Math.PI / 2]} castShadow>
              <cylinderGeometry args={[0.048, 0.048, 0.16, 18]} />
              <meshStandardMaterial color="#5c2810" roughness={0.3} metalness={0.18} />
            </mesh>
            <mesh position={[0, 0, 0.28]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.052, 0.052, 0.03, 18]} />
              <meshStandardMaterial color="#fbbf24" metalness={0.85} roughness={0.2} />
            </mesh>
          </group>
        </group>
      </group>
    </group>
  );
}
