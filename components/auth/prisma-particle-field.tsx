"use client";

import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";

interface Particle {
  homeX: number;
  homeY: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  phase: number;
  /** Gentle resting drift angular frequency (rad/sec) */
  driftSpeed: number;
  /** Preferred orbital ring radius around the cursor (px) */
  ringPref: number;
  /** Peak capsule dash stroke width when fully activated (px) */
  dashWidth: number;
  /** Current smoothed dash orientation angle (rad) */
  angle: number;
  /** Persisted normalized hue angle [0, 1) to prevent exit color snaps */
  colorAngle: number;
  /** Smoothed magnetic activation intensity [0, 1] */
  activation: number;
}

interface Ripple {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  strength: number;
}

const RESTING_RGB: readonly [number, number, number] = [120, 145, 172]; // Cool slate / ice-blue

// Official PRISMA optical dispersion spectrum
const SPECTRUM: ReadonlyArray<readonly [number, number, number]> = [
  [2, 51, 76],     // Azul Abisal (#02334C)
  [0, 180, 216],   // Cian Refracción (#00B4D8)
  [37, 99, 235],   // Electric Blue (#2563EB)
  [124, 58, 237],  // Violet (#7C3AED)
  [244, 114, 182], // Destello Espectral (#F472B6)
  [251, 113, 133], // Prismatic Coral (#FB7185)
  [245, 158, 11],  // Prismatic Amber (#F59E0B)
];

const INNER_EYE_RADIUS = 46;
const RING_MIN = 96;
const RING_MAX = 156;
const OUTER_RADIUS = 290;
const RESTING_DOT_RADIUS = 1.25;
const RESTING_ALPHA = 0.14;
const MAX_SPEED = 16;
const IDLE_ORBIT_DELAY_MS = 1600;
const MAX_RIPPLES = 5;

function sampleSpectrum(t: number, out: [number, number, number]): void {
  const wrapped = ((t % 1) + 1) % 1;
  const scaled = wrapped * SPECTRUM.length;
  const idx0 = Math.floor(scaled) % SPECTRUM.length;
  const idx1 = (idx0 + 1) % SPECTRUM.length;
  const frac = scaled - Math.floor(scaled);
  const c0 = SPECTRUM[idx0];
  const c1 = SPECTRUM[idx1];
  out[0] = c0[0] + (c1[0] - c0[0]) * frac;
  out[1] = c0[1] + (c1[1] - c0[1]) * frac;
  out[2] = c0[2] + (c1[2] - c0[2]) * frac;
}

function wrapAngleDiff(target: number, current: number): number {
  let diff = target - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

function wrapUnitDiff(target: number, current: number): number {
  let diff = ((target - current) % 1 + 1.5) % 1 - 0.5;
  if (diff < -0.5) diff += 1;
  return diff;
}

/**
 * Smooth, frame-rate-independent smooth factor matching a 60fps lerp rate.
 */
function smoothRate(rateAt60Hz: number, frameScale: number): number {
  return 1 - Math.pow(1 - rateAt60Hz, frameScale);
}

/**
 * Full-viewport Antigravity-inspired magnetic particle swarm.
 * - Calm jittered grid of tiny slate resting dots across the whole viewport
 * - Magnetic orbital halo with inner repulsion eye around the pointer
 * - Smooth dot-to-capsule morphing aligned tangentially with PRISMA spectral colors
 * - Frame-rate-independent spring physics, persistent hue continuity, and click ripples
 * - Auto-orbits gently around the PRISMA hero logo before pointer interaction / when idle
 * - Stops the rAF loop completely when paused (zero idle CPU)
 */
export function PrismaParticleField() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isPaused, setIsPaused] = useState(false);

  // Sync initial reduced-motion preference after mount to avoid hydration mismatch
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setIsPaused(true);
    }
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    let particles: Particle[] = [];
    const ripples: Ripple[] = [];
    const specRGB: [number, number, number] = [0, 0, 0];

    // Rests in the open breathing space on the right edge of the left stage,
    // keeping the PRISMA logo and hero copy completely unobstructed.
    const heroAnchor = { x: width * 0.56, y: height * 0.44, rx: 46, ry: 34 };

    const updateLayoutMetrics = () => {
      const stageEl = document.querySelector<HTMLElement>("[data-prisma-left-stage]");
      const stageRect = stageEl?.getBoundingClientRect();

      if (stageRect && stageRect.width > 0 && stageRect.height > 0) {
        // Desktop: open canvas zone beside the copy & near the frosted divider
        heroAnchor.x = stageRect.right - Math.min(72, stageRect.width * 0.08);
        heroAnchor.y = stageRect.top + stageRect.height * 0.46;
        heroAnchor.rx = Math.max(28, Math.min(54, stageRect.width * 0.065));
        heroAnchor.ry = Math.max(24, Math.min(44, stageRect.height * 0.06));
      } else {
        // Mobile: gracefully orbit around the visible top PRISMA logo showcase
        const mobileLogoEl = document.querySelector<HTMLElement>(
          "[data-prisma-mobile-logo]"
        );
        const mobileRect = mobileLogoEl?.getBoundingClientRect();
        if (mobileRect && mobileRect.width > 0 && mobileRect.height > 0) {
          heroAnchor.x = mobileRect.left + mobileRect.width * 0.5;
          heroAnchor.y = mobileRect.top + mobileRect.height * 0.58;
          heroAnchor.rx = Math.min(34, width * 0.08);
          heroAnchor.ry = 12;
        } else {
          heroAnchor.x = width * 0.5;
          heroAnchor.y = Math.min(115, height * 0.16);
          heroAnchor.rx = Math.min(30, width * 0.07);
          heroAnchor.ry = 12;
        }
      }
    };

    const pointer = {
      x: heroAnchor.x,
      y: heroAnchor.y,
      targetX: heroAnchor.x,
      targetY: heroAnchor.y,
      prevX: heroAnchor.x,
      prevY: heroAnchor.y,
      speed: 0,
      hasInteracted: false,
      active: true,
      lastLeaveAt: 0,
    };

    const resizeCanvas = (snapPointer = false) => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      updateLayoutMetrics();
      if (snapPointer && !pointer.hasInteracted) {
        pointer.x = heroAnchor.x;
        pointer.y = heroAnchor.y;
        pointer.prevX = heroAnchor.x;
        pointer.prevY = heroAnchor.y;
        pointer.targetX = heroAnchor.x;
        pointer.targetY = heroAnchor.y;
      }
    };

    const initParticles = () => {
      particles = [];
      const isCompact = width < 1024;
      const ringMin = isCompact ? 76 : RING_MIN;
      const ringMax = isCompact ? 132 : RING_MAX;
      // Area-based adaptive density so desktop, ultrawide, and mobile feel balanced
      const areaCount = Math.round((width * height) / (isCompact ? 1900 : 2550));
      const targetCount = Math.max(180, Math.min(620, areaCount));
      const aspect = width / Math.max(height, 1);
      const cols = Math.max(10, Math.round(Math.sqrt(targetCount * aspect)));
      const rows = Math.max(9, Math.round(targetCount / cols));
      const cellW = width / cols;
      const cellH = height / rows;

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const homeX = (c + 0.5 + (Math.random() - 0.5) * 0.72) * cellW;
          const homeY = (r + 0.5 + (Math.random() - 0.5) * 0.72) * cellH;
          particles.push({
            homeX,
            homeY,
            x: homeX,
            y: homeY,
            vx: 0,
            vy: 0,
            phase: Math.random() * Math.PI * 2,
            driftSpeed: 0.45 + Math.random() * 0.55,
            ringPref: ringMin + Math.random() * (ringMax - ringMin),
            dashWidth: 2.8 + Math.random() * 0.8,
            angle: Math.random() * Math.PI * 2,
            colorAngle: Math.random(),
            activation: 0,
          });
        }
      }
    };

    const drawStaticField = () => {
      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = `rgba(${RESTING_RGB[0]}, ${RESTING_RGB[1]}, ${RESTING_RGB[2]}, ${RESTING_ALPHA})`;
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        ctx.beginPath();
        ctx.arc(p.x, p.y, RESTING_DOT_RADIUS, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    resizeCanvas(true);
    initParticles();

    // If paused/reduced motion, render a single calm resting frame and stop completely
    if (isPaused) {
      drawStaticField();
      const onResizePaused = () => {
        resizeCanvas();
        initParticles();
        drawStaticField();
      };
      window.addEventListener("resize", onResizePaused);
      return () => {
        window.removeEventListener("resize", onResizePaused);
      };
    }

    const onPointerMove = (e: PointerEvent) => {
      pointer.hasInteracted = true;
      pointer.active = true;
      pointer.lastLeaveAt = 0;
      pointer.targetX = e.clientX;
      pointer.targetY = e.clientY;
    };

    const onPointerOut = (e: PointerEvent) => {
      // Leaving the browser viewport
      if (!e.relatedTarget) {
        pointer.active = false;
        pointer.lastLeaveAt = performance.now();
      }
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length > 0) {
        pointer.hasInteracted = true;
        pointer.active = true;
        pointer.lastLeaveAt = 0;
        pointer.targetX = e.touches[0].clientX;
        pointer.targetY = e.touches[0].clientY;
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length > 0) {
        pointer.hasInteracted = true;
        pointer.active = true;
        pointer.lastLeaveAt = 0;
        pointer.targetX = e.touches[0].clientX;
        pointer.targetY = e.touches[0].clientY;
      }
    };

    const onTouchEnd = () => {
      pointer.active = false;
      pointer.lastLeaveAt = performance.now();
    };

    const onClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest("input, button, label, a, [role='button']")) return;
      if (ripples.length >= MAX_RIPPLES) ripples.shift();
      ripples.push({
        x: e.clientX,
        y: e.clientY,
        radius: 14,
        maxRadius: 420,
        strength: 1.0,
      });
    };

    let resizeTimer: number | null = null;
    let lastWidth = width;
    let lastHeight = height;

    const onResize = () => {
      if (resizeTimer !== null) window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => {
        const nextW = window.innerWidth;
        const nextH = window.innerHeight;
        // Skip tiny mobile URL-bar height-only changes so particles stay silky
        const widthChanged = Math.abs(nextW - lastWidth) > 2;
        const heightChanged = Math.abs(nextH - lastHeight) > 48;
        if (!widthChanged && !heightChanged) return;
        lastWidth = nextW;
        lastHeight = nextH;
        resizeCanvas();
        initParticles();
      }, 120);
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerout", onPointerOut, { passive: true });
    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchmove", onTouchMove, { passive: true });
    window.addEventListener("touchend", onTouchEnd, { passive: true });
    window.addEventListener("click", onClick);
    window.addEventListener("resize", onResize);

    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;

    const animate = (now: number) => {
      rafId = window.requestAnimationFrame(animate);

      const dt = Math.min(Math.max((now - lastTime) / 1000, 0.001), 0.05);
      lastTime = now;
      elapsed += dt;
      const frameScale = dt * 60;

      // Return to gentle auto-orbit before first interaction or shortly after pointer leaves
      const shouldAutoOrbit =
        !pointer.hasInteracted ||
        (!pointer.active &&
          pointer.lastLeaveAt > 0 &&
          now - pointer.lastLeaveAt > IDLE_ORBIT_DELAY_MS);

      if (shouldAutoOrbit) {
        const t = elapsed * 0.72;
        pointer.targetX = heroAnchor.x + Math.cos(t) * heroAnchor.rx;
        pointer.targetY = heroAnchor.y + Math.sin(t * 1.15) * heroAnchor.ry;
        pointer.active = true;
      }

      // Frame-rate-independent pointer smoothing
      const ptrFollow = smoothRate(shouldAutoOrbit ? 0.05 : 0.17, frameScale);
      pointer.prevX = pointer.x;
      pointer.prevY = pointer.y;
      pointer.x += (pointer.targetX - pointer.x) * ptrFollow;
      pointer.y += (pointer.targetY - pointer.y) * ptrFollow;

      // Instantaneous smoothed cursor speed (px/sec) for subtle wake feel
      const instantSpeed = Math.hypot(pointer.x - pointer.prevX, pointer.y - pointer.prevY) / dt;
      pointer.speed += (instantSpeed - pointer.speed) * smoothRate(0.14, frameScale);
      const speedBoost = Math.min(pointer.speed / 1200, 0.35);

      // Update expanding shockwave ripples
      const rippleDecay = Math.pow(0.945, frameScale);
      for (let i = ripples.length - 1; i >= 0; i--) {
        const rip = ripples[i];
        rip.radius += 8.4 * frameScale;
        rip.strength *= rippleDecay;
        if (rip.radius > rip.maxRadius || rip.strength < 0.025) {
          ripples.splice(i, 1);
        }
      }

      ctx.clearRect(0, 0, width, height);
      ctx.lineCap = "round";

      const isCompact = width < 1024;
      const outerRadius = isCompact ? 220 : OUTER_RADIUS;
      const innerEyeRadius = isCompact ? 62 : INNER_EYE_RADIUS;
      const restingAlpha = isCompact ? 0.17 : RESTING_ALPHA;

      const damping = Math.pow(0.84, frameScale);
      const actLerp = smoothRate(0.13, frameScale);
      const angleLerp = smoothRate(0.18, frameScale);
      const colorLerp = smoothRate(0.16, frameScale);
      const springReturn = 0.038 * frameScale;

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];

        // Organic resting drift around home grid anchor
        const restX = p.homeX + Math.sin(elapsed * p.driftSpeed + p.phase) * 7;
        const restY = p.homeY + Math.cos(elapsed * p.driftSpeed * 0.85 + p.phase * 1.3) * 7;

        // Spring return force toward resting grid position
        p.vx += (restX - p.x) * springReturn;
        p.vy += (restY - p.y) * springReturn;

        let targetActivation = 0;
        let targetAngle = p.angle;
        let targetColorAngle = p.colorAngle;
        let hasColorTarget = false;

        // Active Magnetic Swarm Halo around cursor
        if (pointer.active) {
          const dx = p.x - pointer.x;
          const dy = p.y - pointer.y;
          const dist = Math.hypot(dx, dy);

          if (dist < outerRadius && dist > 0.001) {
            const nx = dx / dist;
            const ny = dy / dist;
            const falloff = 1 - dist / outerRadius;
            const smoothInfluence = falloff * falloff * (3 - 2 * falloff);

            // Organic breathing orbital ring radius
            const breathe = Math.sin(elapsed * 2.0 + p.phase) * 14;
            const desiredRing = p.ringPref + breathe;

            if (dist < innerEyeRadius) {
              // Inner repulsion eye keeps the pointer / mobile logo unobstructed
              const repel = (1 - dist / innerEyeRadius) * 2.5 * frameScale;
              p.vx += nx * repel;
              p.vy += ny * repel;
            } else {
              // Smooth magnetic spring toward the orbital halo ring
              const ringError = desiredRing - dist;
              const ringForce = 0.022 * smoothInfluence * frameScale;
              p.vx += nx * ringError * ringForce;
              p.vy += ny * ringError * ringForce;
            }

            // Smooth tangential swirl along the magnetic halo
            const tx = -ny;
            const ty = nx;
            const swirl = (0.52 + speedBoost * 0.45) * smoothInfluence * frameScale;
            p.vx += tx * swirl;
            p.vy += ty * swirl;

            // Align capsule dash tangentially along the orbital field
            targetAngle = Math.atan2(ty, tx);
            targetColorAngle = Math.atan2(dy, dx) / (Math.PI * 2) + elapsed * 0.055;
            hasColorTarget = true;

            // Peak activation right along the orbital ring
            const ringProximity = Math.max(
              0,
              1 - Math.abs(dist - desiredRing) / (isCompact ? 95 : 135)
            );
            targetActivation = Math.min(1, smoothInfluence * 0.72 + ringProximity * 0.55);
          }
        }

        // Expanding click / tap shockwave ripples
        for (let r = 0; r < ripples.length; r++) {
          const rip = ripples[r];
          const dx = p.x - rip.x;
          const dy = p.y - rip.y;
          const dist = Math.hypot(dx, dy);
          const band = Math.abs(dist - rip.radius);
          if (band < 50 && dist > 0.001) {
            const wave = (1 - band / 50) * rip.strength;
            const nx = dx / dist;
            const ny = dy / dist;
            p.vx += nx * wave * 3.6 * frameScale;
            p.vy += ny * wave * 3.6 * frameScale;
            targetActivation = Math.max(targetActivation, Math.min(1, wave * 1.12));
            targetAngle = Math.atan2(-nx, ny);
            targetColorAngle = Math.atan2(dy, dx) / (Math.PI * 2) + elapsed * 0.055;
            hasColorTarget = true;
          }
        }

        // Velocity damping, gentle cap, and integration
        p.vx *= damping;
        p.vy *= damping;

        const speed = Math.hypot(p.vx, p.vy);
        if (speed > MAX_SPEED) {
          const scale = MAX_SPEED / speed;
          p.vx *= scale;
          p.vy *= scale;
        }

        p.x += p.vx * frameScale;
        p.y += p.vy * frameScale;

        // Smooth interpolation of activation, orientation, and persistent hue
        p.activation += (targetActivation - p.activation) * actLerp;
        p.angle += wrapAngleDiff(targetAngle, p.angle) * angleLerp;
        if (hasColorTarget) {
          p.colorAngle = ((p.colorAngle + wrapUnitDiff(targetColorAngle, p.colorAngle) * colorLerp) % 1 + 1) % 1;
        }

        // Color & opacity blending: muted resting dot -> full vibrant PRISMA spectral capsule
        const act = p.activation;

        if (act < 0.015) {
          ctx.fillStyle = `rgba(${RESTING_RGB[0]}, ${RESTING_RGB[1]}, ${RESTING_RGB[2]}, ${restingAlpha})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, RESTING_DOT_RADIUS, 0, Math.PI * 2);
          ctx.fill();
        } else {
          sampleSpectrum(p.colorAngle, specRGB);
          const rCol = Math.round(RESTING_RGB[0] + (specRGB[0] - RESTING_RGB[0]) * act);
          const gCol = Math.round(RESTING_RGB[1] + (specRGB[1] - RESTING_RGB[1]) * act);
          const bCol = Math.round(RESTING_RGB[2] + (specRGB[2] - RESTING_RGB[2]) * act);
          const alpha = restingAlpha + act * (isCompact ? 0.72 : 0.7);

          // Seamless morph: lineWidth starts at 2.5 (= 2 * RESTING_DOT_RADIUS) and dashLen grows from 0
          const strokeW = RESTING_DOT_RADIUS * 2 + act * (p.dashWidth - RESTING_DOT_RADIUS * 2);
          const halfLen = act * (isCompact ? 6.8 : 7.8);
          const cosA = Math.cos(p.angle);
          const sinA = Math.sin(p.angle);

          ctx.strokeStyle = `rgba(${rCol}, ${gCol}, ${bCol}, ${alpha.toFixed(3)})`;
          ctx.lineWidth = strokeW;
          ctx.beginPath();
          ctx.moveTo(p.x - cosA * halfLen, p.y - sinA * halfLen);
          ctx.lineTo(p.x + cosA * halfLen, p.y + sinA * halfLen);
          ctx.stroke();
        }
      }
    };

    rafId = window.requestAnimationFrame(animate);

    return () => {
      window.cancelAnimationFrame(rafId);
      if (resizeTimer !== null) window.clearTimeout(resizeTimer);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerout", onPointerOut);
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("touchend", onTouchEnd);
      window.removeEventListener("click", onClick);
      window.removeEventListener("resize", onResize);
    };
  }, [isPaused]);

  return (
    <>
      {/* Ultra-subtle radial light luminance behind the particle swarm */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 hidden lg:block"
        style={{
          background:
            "radial-gradient(ellipse 52% 68% at 24% 48%, rgba(255, 255, 255, 0.76) 0%, rgba(250, 252, 255, 0.45) 55%, rgba(244, 248, 252, 0.48) 100%)",
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 lg:hidden"
        style={{
          background:
            "radial-gradient(ellipse 80% 34% at 50% 16%, rgba(255, 255, 255, 0.78) 0%, rgba(248, 250, 252, 0.45) 55%, rgba(239, 245, 252, 0.52) 100%)",
        }}
      />

      {/* Full-viewport High-DPI Antigravity-style interactive particle swarm */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-[1] h-full w-full"
      />

      {/* Subtle Pause / Play Motion Toggle (top-right utility corner) */}
      <button
        type="button"
        onClick={() => setIsPaused((prev) => !prev)}
        title={isPaused ? "Reanudar movimiento del fondo" : "Pausar movimiento del fondo"}
        aria-label={isPaused ? "Reanudar movimiento del fondo" : "Pausar movimiento del fondo"}
        aria-pressed={isPaused}
        className="fixed top-5 right-6 z-20 inline-flex h-8 w-8 items-center justify-center rounded-full border border-slate-200/90 bg-white/85 backdrop-blur-md text-slate-500 shadow-[0_1px_2px_rgba(2,51,76,0.04)] transition-colors hover:border-slate-300 hover:bg-white hover:text-[#02334C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00B4D8]/30"
      >
        {isPaused ? (
          <Play className="h-3.5 w-3.5 translate-x-[0.5px]" />
        ) : (
          <Pause className="h-3.5 w-3.5" />
        )}
      </button>
    </>
  );
}
