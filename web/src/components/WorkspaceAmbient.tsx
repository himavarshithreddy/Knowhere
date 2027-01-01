import { useEffect, useRef, useState } from "react";

/* ═══════════════════════════════════
   Theme-aware palettes (matches CosmicScene)
   ═══════════════════════════════════ */
const PALETTES = {
  dark: {
    stars: "#f2ede2",
    gold: "#e29d4e",
    nebula1: "#e29d4e",
    nebula2: "#939aa8",
    nebula3: "#80ad86",
    ring: "#eeb36e",
    starAlpha: 0.72,
    nebulaAlpha: 0.08,
    ringAlpha: 0.18,
  },
  light: {
    stars: "#14161a",
    gold: "#b36422",
    nebula1: "#b36422",
    nebula2: "#565e6a",
    nebula3: "#3d6b46",
    ring: "#b36422",
    starAlpha: 0.95,
    nebulaAlpha: 0.14,
    ringAlpha: 0.18,
  },
} as const;

function getTheme(): "dark" | "light" {
  return document.documentElement.getAttribute("data-theme") === "light"
    ? "light"
    : "dark";
}

interface Star {
  x: number;
  y: number;
  z: number;
  r: number;
  vx: number;
  vy: number;
  alpha: number;
  twinkleSpeed: number;
  twinklePhase: number;
}

interface NebulaBlob {
  x: number;
  y: number;
  radius: number;
  color: string;
  pulseSpeed: number;
  pulsePhase: number;
  baseAlpha: number;
}

export function WorkspaceAmbient() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isMobile, setIsMobile] = useState(() => typeof window !== 'undefined' && window.innerWidth < 768);

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    if (isMobile) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;

    let raf: number;
    let theme = getTheme();
    let palette = PALETTES[theme];

    /* ── Responsive sizing ── */
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio, 2);
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
      canvas.style.width = `${window.innerWidth}px`;
      canvas.style.height = `${window.innerHeight}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    /* ── Mouse Parallax ── */
    let mouseX = window.innerWidth / 2;
    let mouseY = window.innerHeight / 2;
    let targetMouseX = mouseX;
    let targetMouseY = mouseY;
    const onMouseMove = (e: MouseEvent) => {
      targetMouseX = e.clientX;
      targetMouseY = e.clientY;
    };
    window.addEventListener("mousemove", onMouseMove);

    /* ── Stars ── */
    const MAX_STARS = 200;
    const stars: Star[] = [];
    for (let i = 0; i < MAX_STARS; i++) {
      const z = Math.random() * Math.random(); // Skew towards far distances
      const depth = 0.2 + z * 0.8; // 0.2 to 1.0
      
      // Give ~15% of stars a significant brightness boost
      const isBright = Math.random() > 0.85;
      const baseAlpha = 0.15 + depth * 0.5;
      const finalAlpha = isBright ? Math.min(1.0, baseAlpha + 0.4) : baseAlpha;

      stars.push({
        x: Math.random() * window.innerWidth,
        y: Math.random() * window.innerHeight,
        z: depth,
        r: 0.7 + depth * 2.2,
        vx: (Math.random() - 0.5) * 0.15 * depth,
        vy: (Math.random() - 0.5) * 0.1 * depth,
        alpha: finalAlpha,
        twinkleSpeed: 0.3 + Math.random() * 1.2,
        twinklePhase: Math.random() * Math.PI * 2,
      });
    }

    /* ── Nebula blobs ── */
    const createNebulae = (): NebulaBlob[] => [
      {
        x: window.innerWidth * 0.7,
        y: window.innerHeight * 0.3,
        radius: Math.min(window.innerWidth, window.innerHeight) * 0.35,
        color: palette.nebula1,
        pulseSpeed: 0.15,
        pulsePhase: 0,
        baseAlpha: palette.nebulaAlpha,
      },
      {
        x: window.innerWidth * 0.25,
        y: window.innerHeight * 0.65,
        radius: Math.min(window.innerWidth, window.innerHeight) * 0.28,
        color: palette.nebula2,
        pulseSpeed: 0.2,
        pulsePhase: Math.PI * 0.7,
        baseAlpha: palette.nebulaAlpha * 0.8,
      },
      {
        x: window.innerWidth * 0.5,
        y: window.innerHeight * 0.15,
        radius: Math.min(window.innerWidth, window.innerHeight) * 0.2,
        color: palette.nebula3,
        pulseSpeed: 0.12,
        pulsePhase: Math.PI * 1.4,
        baseAlpha: palette.nebulaAlpha * 0.6,
      },
    ];
    let nebulae = createNebulae();

    /* ── Orbital systems ── */
    let orbitTime = 0;

    /* ── Reduced motion check ── */
    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    /* ── Theme observer ── */
    const observer = new MutationObserver(() => {
      const newTheme = getTheme();
      if (newTheme !== theme) {
        theme = newTheme;
        palette = PALETTES[theme];
        nebulae = createNebulae();
      }
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });

    /* ── Hex to RGB helper ── */
    const hexToRgb = (hex: string) => {
      const r = parseInt(hex.slice(1, 3), 16);
      const g = parseInt(hex.slice(3, 5), 16);
      const b = parseInt(hex.slice(5, 7), 16);
      return `${r},${g},${b}`;
    };

    /* ── Animation loop ── */
    let time = 0;
    const draw = () => {
      raf = requestAnimationFrame(draw);
      if (document.hidden) return;

      const w = window.innerWidth;
      const h = window.innerHeight;

      // Smooth mouse interpolation
      mouseX += (targetMouseX - mouseX) * 0.05;
      mouseY += (targetMouseY - mouseY) * 0.05;
      const panX = (mouseX - w / 2) * 0.05;
      const panY = (mouseY - h / 2) * 0.05;

      ctx.clearRect(0, 0, w, h);
      time += 0.016;

      /* Nebula blobs */
      for (const blob of nebulae) {
        const px = blob.x - panX * 0.1; // Far depth for nebulae
        const py = blob.y - panY * 0.1;
        const pulseAlpha =
          blob.baseAlpha *
          (0.7 + 0.3 * Math.sin(time * blob.pulseSpeed + blob.pulsePhase));
        const grad = ctx.createRadialGradient(
          px,
          py,
          0,
          px,
          py,
          blob.radius
        );
        grad.addColorStop(0, `rgba(${hexToRgb(blob.color)},${pulseAlpha})`);
        grad.addColorStop(0.5, `rgba(${hexToRgb(blob.color)},${pulseAlpha * 0.4})`);
        grad.addColorStop(1, `rgba(${hexToRgb(blob.color)},0)`);
        ctx.fillStyle = grad;
        ctx.fillRect(
          px - blob.radius,
          py - blob.radius,
          blob.radius * 2,
          blob.radius * 2
        );
      }

      /* Orbital systems */
      if (!prefersReducedMotion) {
        orbitTime += 0.006;
      }

      const drawOrbitSystem = (
        cx: number,
        cy: number,
        rx: number,
        ry: number,
        tilt: number,
        alphaMultiplier: number,
        zDepth: number,
        rings: Array<{
          scale: number;
          dash?: number[];
          dashSpeed?: number;
          bodies: Array<{
            phase: number;
            speed: number;
            size: number;
            color: string;
            glow: boolean;
          }>;
        }>
      ) => {
        ctx.save();
        ctx.translate(cx - panX * zDepth, cy - panY * zDepth);
        ctx.rotate(tilt);

        rings.forEach((ring) => {
          const rxScaled = rx * ring.scale;
          const ryScaled = ry * ring.scale;

          ctx.beginPath();
          ctx.ellipse(0, 0, rxScaled, ryScaled, 0, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(${hexToRgb(palette.ring)},${palette.ringAlpha * alphaMultiplier})`;
          ctx.lineWidth = ring.scale > 0.8 ? 1 : 0.6;
          
          if (ring.dash && !prefersReducedMotion) {
            ctx.setLineDash(ring.dash);
            ctx.lineDashOffset = -orbitTime * (ring.dashSpeed ?? 0) * 50;
          } else if (ring.dash) {
            ctx.setLineDash(ring.dash);
          } else {
            ctx.setLineDash([]);
          }
          ctx.stroke();

          ring.bodies.forEach((body) => {
            const angle = body.phase + orbitTime * body.speed;
            const bx = rxScaled * Math.cos(angle);
            const by = ryScaled * Math.sin(angle);

            ctx.beginPath();
            ctx.arc(bx, by, body.size, 0, Math.PI * 2);
            ctx.fillStyle = body.color;
            ctx.fill();

            if (body.glow) {
              ctx.beginPath();
              ctx.arc(bx, by, body.size * 3.5, 0, Math.PI * 2);
              ctx.fillStyle = `rgba(${hexToRgb(body.color)},0.25)`;
              ctx.fill();
            }
          });
        });

        ctx.restore();
      };

      const baseR1 = Math.min(w, h) * 0.44;
      drawOrbitSystem(
        w * 0.85,
        h * 0.32,
        baseR1,
        baseR1 * 0.32,
        0.3,
        1.1,
        0.3, // zDepth
        [
          {
            scale: 1.0,
            dash: [4, 10],
            dashSpeed: 0.3,
            bodies: [
              { phase: 0, speed: 1.2, size: 2.2, color: palette.gold, glow: true },
              { phase: Math.PI, speed: 0.8, size: 1.6, color: palette.stars, glow: false },
            ]
          },
          {
            scale: 0.76,
            dash: [6, 14],
            dashSpeed: -0.2,
            bodies: [
              { phase: Math.PI * 0.5, speed: -1.0, size: 1.8, color: palette.stars, glow: false }
            ]
          }
        ]
      );

      const baseR2 = Math.min(w, h) * 0.28;
      drawOrbitSystem(
        w * 0.15,
        h * 0.72,
        baseR2,
        baseR2 * 0.28,
        -0.4,
        0.6,
        0.2, // zDepth
        [
          {
            scale: 1.0,
            dash: [3, 8],
            dashSpeed: 0.15,
            bodies: [
              { phase: Math.PI * 1.2, speed: 0.6, size: 1.8, color: palette.gold, glow: true }
            ]
          },
          {
            scale: 0.6,
            bodies: []
          }
        ]
      );

      /* Stars */
      const currentStarCount = theme === "light" ? 180 : 120;
      for (let i = 0; i < currentStarCount; i++) {
        const star = stars[i];
        if (!prefersReducedMotion) {
          star.x += star.vx;
          star.y += star.vy;

          // Wrap around edges with a larger buffer due to parallax panning
          if (star.x < -100) star.x = w + 100;
          if (star.x > w + 100) star.x = -100;
          if (star.y < -100) star.y = h + 100;
          if (star.y > h + 100) star.y = -100;
        }

        const twinkle =
          0.5 + 0.5 * Math.sin(time * star.twinkleSpeed + star.twinklePhase);
        const a = star.alpha * twinkle * palette.starAlpha;

        const px = star.x - panX * star.z;
        const py = star.y - panY * star.z;

        ctx.beginPath();
        ctx.arc(px, py, star.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${hexToRgb(palette.stars)},${a})`;
        ctx.fill();

        // Glow for bigger/closer stars
        if (star.r > 2.0) {
          ctx.beginPath();
          ctx.arc(px, py, star.r * 2.5, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${hexToRgb(palette.gold)},${a * 0.1})`;
          ctx.fill();
        }
      }
    };

    raf = requestAnimationFrame(draw);

    const onResize = () => {
      resize();
      nebulae = createNebulae();
    };
    window.addEventListener("resize", onResize);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("mousemove", onMouseMove);
      observer.disconnect();
    };
  }, [isMobile]);

  if (isMobile) {
    return <div className="workspace-ambient-mobile" aria-hidden="true" />;
  }

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      style={{
        position: "fixed",
        inset: 0,
        pointerEvents: "none",
        zIndex: 0,
      }}
    />
  );
}
