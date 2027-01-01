import { useEffect, useRef } from "react";
import * as THREE from "three";
import {
  starVertexShader,
  starFragmentShader,
  nebulaVertexShader,
  nebulaFragmentShader,
} from "./shaders";

/* ═══════════════════════════════════
   Theme-aware color palettes
   ═══════════════════════════════════ */
const PALETTES = {
  dark: {
    stars: "#f2ede2",
    gold: "#e29d4e",
    nebula1a: "#e29d4e",
    nebula1b: "#80ad86",
    nebula2a: "#80ad86",
    nebula2b: "#939aa8",
    card: "#e29d4e",
    core: "#e29d4e",
    dust: "#f2ede2",
    coreLight: "#e29d4e",
    blending: THREE.AdditiveBlending,
    coreOpacity: 0.16,
    glowOpacity: 0.04,
    dustOpacity: 0.42,
    coreLightIntensity: 1.0,
    starSizeScale: 0.9,
    nebulaAlpha: 0.05,
    dustSize: 0.24,
  },
  light: {
    stars: "#565e6a",
    gold: "#b36422",
    nebula1a: "#b36422",
    nebula1b: "#3d6b46",
    nebula2a: "#3d6b46",
    nebula2b: "#565e6a",
    card: "#b36422",
    core: "#b36422",
    dust: "#565e6a",
    coreLight: "#b36422",
    blending: THREE.NormalBlending,
    coreOpacity: 0.2,
    glowOpacity: 0.04,
    dustOpacity: 0.24,
    coreLightIntensity: 0.8,
    starSizeScale: 0.9,
    nebulaAlpha: 0.04,
    dustSize: 0.22,
  },
} as const;

function getTheme(): "dark" | "light" {
  return document.documentElement.getAttribute("data-theme") === "light"
    ? "light"
    : "dark";
}

export function CosmicScene() {
  const containerRef = useRef<HTMLDivElement>(null);
  const isIntersecting = useRef(true);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const prefersReducedMotion =
      typeof window.matchMedia === "function" &&
      (window.matchMedia("(prefers-reduced-motion: reduce)")?.matches ?? false);

    /* ── mobile performance detection ── */
    const isMobile = window.innerWidth < 768;
    const mobileFactor = isMobile ? 0.5 : 1;

    let currentTheme = getTheme();
    let palette = PALETTES[currentTheme];

    /* ── renderer ── */
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isMobile && window.devicePixelRatio < 2,
        alpha: true,
        powerPreference: isMobile ? "low-power" : "default",
      });
    } catch {
      return;
    }
    const dpr = Math.min(window.devicePixelRatio, isMobile ? 1.5 : 2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(window.innerWidth, window.innerHeight);
    container.appendChild(renderer.domElement);

    /* ── scene & camera ── */
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(
      60,
      window.innerWidth / window.innerHeight,
      0.1,
      1000
    );
    camera.position.z = 50;

    /* ── mouse & scroll state ── */
    const mouse = { x: 0, y: 0 };
    const target = { x: 0, y: 0 };
    let scrollY = 0;

    /* ═══════════════════════════════
       STAR FIELD
       ═══════════════════════════════ */
    const STAR_COUNT = isMobile ? 250 : Math.round(900 * mobileFactor);
    const starPos = new Float32Array(STAR_COUNT * 3);
    const starSizes = new Float32Array(STAR_COUNT);
    const starPhases = new Float32Array(STAR_COUNT);

    for (let i = 0; i < STAR_COUNT; i++) {
      starPos[i * 3] = (Math.random() - 0.5) * 200;
      starPos[i * 3 + 1] = (Math.random() - 0.5) * 200;
      starPos[i * 3 + 2] = (Math.random() - 0.5) * 200;
      starSizes[i] = Math.random() * 2.5 + 0.5;
      starPhases[i] = Math.random();
    }

    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
    starGeo.setAttribute("aSize", new THREE.BufferAttribute(starSizes, 1));
    starGeo.setAttribute("aPhase", new THREE.BufferAttribute(starPhases, 1));

    const starMat = new THREE.ShaderMaterial({
      vertexShader: starVertexShader,
      fragmentShader: starFragmentShader,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: dpr },
        uColor: { value: new THREE.Color(palette.stars) },
        uSizeScale: { value: palette.starSizeScale },
      },
      transparent: true,
      blending: palette.blending,
      depthWrite: false,
    });

    const stars = new THREE.Points(starGeo, starMat);
    scene.add(stars);

    /* ═════════════════════════════
       ACCENT STARS — larger
       ═════════════════════════════ */
    const GOLD_COUNT = isMobile ? 30 : Math.round(65 * mobileFactor);
    const goldPos = new Float32Array(GOLD_COUNT * 3);
    const goldSizes = new Float32Array(GOLD_COUNT);
    const goldPhases = new Float32Array(GOLD_COUNT);

    for (let i = 0; i < GOLD_COUNT; i++) {
      goldPos[i * 3] = (Math.random() - 0.5) * 180;
      goldPos[i * 3 + 1] = (Math.random() - 0.5) * 180;
      goldPos[i * 3 + 2] = (Math.random() - 0.5) * 160;
      goldSizes[i] = Math.random() * 4 + 2;
      goldPhases[i] = Math.random();
    }

    const goldGeo = new THREE.BufferGeometry();
    goldGeo.setAttribute("position", new THREE.BufferAttribute(goldPos, 3));
    goldGeo.setAttribute("aSize", new THREE.BufferAttribute(goldSizes, 1));
    goldGeo.setAttribute("aPhase", new THREE.BufferAttribute(goldPhases, 1));

    const goldMat = new THREE.ShaderMaterial({
      vertexShader: starVertexShader,
      fragmentShader: starFragmentShader,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: dpr },
        uColor: { value: new THREE.Color(palette.gold) },
        uSizeScale: { value: palette.starSizeScale },
      },
      transparent: true,
      blending: palette.blending,
      depthWrite: false,
    });

    const goldStars = new THREE.Points(goldGeo, goldMat);
    scene.add(goldStars);

    /* ═══════════════════
       NEBULA CLOUDS
       ═══════════════════ */
    const nebulaMats: THREE.ShaderMaterial[] = [];
    const nebulae: THREE.Mesh[] = [];
    const nebulaConfigs = [
      {
        c1: palette.nebula1a,
        c2: palette.nebula1b,
        offset: 0,
        z: -25,
        scale: 90,
        rotSpeed: 0.0008,
      },
      {
        c1: palette.nebula2a,
        c2: palette.nebula2b,
        offset: 3.14,
        z: -40,
        scale: 70,
        rotSpeed: -0.0005,
      },
    ];

    for (const cfg of nebulaConfigs) {
      const geo = new THREE.PlaneGeometry(cfg.scale, cfg.scale);
      const mat = new THREE.ShaderMaterial({
        vertexShader: nebulaVertexShader,
        fragmentShader: nebulaFragmentShader,
        uniforms: {
          uTime: { value: 0 },
          uColor1: { value: new THREE.Color(cfg.c1) },
          uColor2: { value: new THREE.Color(cfg.c2) },
          uOffset: { value: cfg.offset },
          uAlphaScale: { value: palette.nebulaAlpha },
        },
        transparent: true,
        blending: palette.blending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.z = cfg.z;
      mesh.userData.rotSpeed = cfg.rotSpeed;
      scene.add(mesh);
      nebulae.push(mesh);
      nebulaMats.push(mat);
    }

    /* ═══════════════
       CENTRAL CORE, HALO & ASTRONOMICAL ASTROLABE
       ═══════════════ */
    const coreGroup = new THREE.Group();
    const updateCoreAnchor = () => {
      // Center the focal core & orbital meridian rings harmoniously behind the calm editorial hero.
      if (window.innerWidth >= 1024) {
        coreGroup.position.set(0, 1.2, -4);
      } else if (window.innerWidth >= 768) {
        coreGroup.position.set(0, 2, -5);
      } else {
        coreGroup.position.set(0, 2.5, -6);
      }
    };
    updateCoreAnchor();
    scene.add(coreGroup);

    const coreMat = new THREE.MeshBasicMaterial({
      color: palette.core,
      transparent: true,
      opacity: currentTheme === "dark" ? 0.42 : 0.28,
    });
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.62, 32, 32), coreMat);
    coreGroup.add(core);

    // Soft radial shader halo (zero hard sphere edge)
    const haloMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: palette.blending,
      uniforms: {
        uColor: { value: new THREE.Color(palette.core) },
        uOpacity: { value: currentTheme === "dark" ? 0.26 : 0.14 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform float uOpacity;
        varying vec2 vUv;
        void main() {
          float d = length(vUv - 0.5) * 2.0;
          float g = exp(-d * d * 4.2);
          gl_FragColor = vec4(uColor, g * uOpacity);
        }
      `,
    });
    const glowSphere = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), haloMat);
    coreGroup.add(glowSphere);

    // Delicate orbital meridian rings around the core
    const createOrbitRing = (radius: number, color: string, opacity: number) => {
      const segments = 128;
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i < segments; i++) {
        const theta = (i / segments) * Math.PI * 2;
        pts.push(new THREE.Vector3(Math.cos(theta) * radius, Math.sin(theta) * radius, 0));
      }
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const mat = new THREE.LineBasicMaterial({
        color,
        transparent: true,
        opacity,
      });
      return new THREE.LineLoop(geo, mat);
    };

    const ringInner = createOrbitRing(6.6, palette.core, currentTheme === "dark" ? 0.34 : 0.22);
    ringInner.rotation.set(Math.PI * 0.36, Math.PI * 0.12, 0);
    coreGroup.add(ringInner);

    const ringOuter = createOrbitRing(11.2, palette.nebula1b, currentTheme === "dark" ? 0.24 : 0.17);
    ringOuter.rotation.set(-Math.PI * 0.28, Math.PI * 0.24, 0);
    coreGroup.add(ringOuter);

    const ringFar = createOrbitRing(16.4, palette.stars, currentTheme === "dark" ? 0.11 : 0.08);
    ringFar.rotation.set(Math.PI * 0.44, -Math.PI * 0.16, 0.2);
    coreGroup.add(ringFar);

    // Orbiting memory nodes (representing connected saves in orbit)
    interface OrbitNode {
      mesh: THREE.Mesh;
      ring: THREE.LineLoop;
      radius: number;
      angle: number;
      speed: number;
      worldPos: THREE.Vector3;
    }
    const orbitNodes: OrbitNode[] = [];
    const nodeGeo = new THREE.SphereGeometry(0.18, 16, 16);
    const nodeSpecs = [
      { ring: ringInner, radius: 6.6, angle: 0.4, speed: 0.22, color: palette.core, scale: 1.05 },
      { ring: ringInner, radius: 6.6, angle: 3.5, speed: 0.22, color: palette.nebula1b, scale: 0.85 },
      { ring: ringOuter, radius: 11.2, angle: 1.2, speed: -0.14, color: palette.nebula1b, scale: 1.15 },
      { ring: ringOuter, radius: 11.2, angle: 4.1, speed: -0.14, color: palette.core, scale: 0.9 },
      { ring: ringFar, radius: 16.4, angle: 2.3, speed: 0.09, color: palette.stars, scale: 0.95 },
    ];
    for (const spec of nodeSpecs) {
      const mat = new THREE.MeshBasicMaterial({
        color: spec.color,
        transparent: true,
        opacity: currentTheme === "dark" ? 0.85 : 0.6,
      });
      const mesh = new THREE.Mesh(nodeGeo, mat);
      mesh.scale.setScalar(spec.scale);
      mesh.position.set(Math.cos(spec.angle) * spec.radius, Math.sin(spec.angle) * spec.radius, 0);
      spec.ring.add(mesh);
      orbitNodes.push({
        mesh,
        ring: spec.ring,
        radius: spec.radius,
        angle: spec.angle,
        speed: spec.speed,
        worldPos: new THREE.Vector3(),
      });
    }

    // Dynamic constellation tethers linking orbiting nodes as they drift near each other
    const MAX_TETHERS = 10;
    const tetherPositions = new Float32Array(MAX_TETHERS * 2 * 3);
    const tetherGeo = new THREE.BufferGeometry();
    tetherGeo.setAttribute("position", new THREE.BufferAttribute(tetherPositions, 3));
    const tetherMat = new THREE.LineBasicMaterial({
      color: palette.core,
      transparent: true,
      opacity: currentTheme === "dark" ? 0.16 : 0.11,
      depthWrite: false,
    });
    const tetherLines = new THREE.LineSegments(tetherGeo, tetherMat);
    scene.add(tetherLines);

    const coreLight = new THREE.PointLight(
      palette.coreLight,
      palette.coreLightIntensity,
      80
    );
    coreGroup.add(coreLight);

    /* ═══════════════════
       INTERACTIVE DUST
       ═══════════════════ */
    const DUST_COUNT = isMobile ? 80 : Math.round(240 * mobileFactor);
    const dustPositions = new Float32Array(DUST_COUNT * 3);
    const dustHome = new Float32Array(DUST_COUNT * 3);
    const dustVel = new Float32Array(DUST_COUNT * 3);
    const dustSizes = new Float32Array(DUST_COUNT);
    const dustPhases = new Float32Array(DUST_COUNT);

    for (let i = 0; i < DUST_COUNT; i++) {
      const x = (Math.random() - 0.5) * 160;
      const y = (Math.random() - 0.5) * 100;
      const z = (Math.random() - 0.5) * 80;
      dustPositions[i * 3] = x;
      dustPositions[i * 3 + 1] = y;
      dustPositions[i * 3 + 2] = z;
      dustHome[i * 3] = x;
      dustHome[i * 3 + 1] = y;
      dustHome[i * 3 + 2] = z;
      dustSizes[i] = Math.random() * 2.0 + 1.5;
      dustPhases[i] = Math.random();
    }

    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute(
      "position",
      new THREE.BufferAttribute(dustPositions, 3)
    );

    dustGeo.setAttribute("aSize", new THREE.BufferAttribute(dustSizes, 1));
    dustGeo.setAttribute("aPhase", new THREE.BufferAttribute(dustPhases, 1));

    const dustMat = new THREE.ShaderMaterial({
      vertexShader: starVertexShader,
      fragmentShader: starFragmentShader,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: dpr },
        uColor: { value: new THREE.Color(palette.dust) },
        uSizeScale: { value: palette.dustSize * 2.0 },
      },
      transparent: true,
      opacity: palette.dustOpacity,
      blending: palette.blending,
      depthWrite: false,
    });

    const dust = new THREE.Points(dustGeo, dustMat);
    scene.add(dust);

    /* ═══════════════════════════════════
       THEME SWITCHING — update all colors
       ═══════════════════════════════════ */
    function applyTheme(theme: "dark" | "light") {
      palette = PALETTES[theme];

      // Star fields
      starMat.uniforms.uColor.value.set(palette.stars);
      starMat.uniforms.uSizeScale.value = palette.starSizeScale;
      starMat.blending = palette.blending;
      starMat.needsUpdate = true;

      goldMat.uniforms.uColor.value.set(palette.gold);
      goldMat.uniforms.uSizeScale.value = palette.starSizeScale;
      goldMat.blending = palette.blending;
      goldMat.needsUpdate = true;

      // Nebulae
      const nebulaColors = [
        [palette.nebula1a, palette.nebula1b],
        [palette.nebula2a, palette.nebula2b],
      ];
      nebulaMats.forEach((mat, i) => {
        mat.uniforms.uColor1.value.set(nebulaColors[i][0]);
        mat.uniforms.uColor2.value.set(nebulaColors[i][1]);
        mat.uniforms.uAlphaScale.value = palette.nebulaAlpha;
        mat.blending = palette.blending;
        mat.needsUpdate = true;
      });

      // Core, halo & orbital astrolabe
      coreMat.color.set(palette.core);
      coreMat.opacity = theme === "dark" ? 0.42 : 0.28;
      haloMat.uniforms.uColor.value.set(palette.core);
      haloMat.uniforms.uOpacity.value = theme === "dark" ? 0.26 : 0.14;
      haloMat.blending = palette.blending;
      haloMat.needsUpdate = true;
      coreLight.color.set(palette.coreLight);
      coreLight.intensity = palette.coreLightIntensity;
      (ringInner.material as THREE.LineBasicMaterial).color.set(palette.core);
      (ringInner.material as THREE.LineBasicMaterial).opacity = theme === "dark" ? 0.34 : 0.22;
      (ringOuter.material as THREE.LineBasicMaterial).color.set(palette.nebula1b);
      (ringOuter.material as THREE.LineBasicMaterial).opacity = theme === "dark" ? 0.24 : 0.17;
      (ringFar.material as THREE.LineBasicMaterial).color.set(palette.stars);
      (ringFar.material as THREE.LineBasicMaterial).opacity = theme === "dark" ? 0.11 : 0.08;
      tetherMat.color.set(palette.core);
      tetherMat.opacity = theme === "dark" ? 0.16 : 0.11;
      orbitNodes.forEach((n, idx) => {
        const m = n.mesh.material as THREE.MeshBasicMaterial;
        m.color.set(idx === 0 || idx === 3 ? palette.core : idx === 4 ? palette.stars : palette.nebula1b);
        m.opacity = theme === "dark" ? 0.85 : 0.6;
      });

      // Dust
      dustMat.uniforms.uColor.value.set(palette.dust);
      dustMat.uniforms.uSizeScale.value = palette.dustSize * 2.0;
      dustMat.opacity = palette.dustOpacity;
      dustMat.blending = palette.blending;
      dustMat.needsUpdate = true;
    }

    // Watch for theme changes on <html data-theme="...">
    const observer = new MutationObserver(() => {
      const next = getTheme();
      if (next !== currentTheme) {
        currentTheme = next;
        applyTheme(next);
      }
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });

    /* ══════════════════
       EVENT LISTENERS
       ══════════════════ */
    const onMouseMove = (e: MouseEvent) => {
      target.x = (e.clientX / window.innerWidth) * 2 - 1;
      target.y = -(e.clientY / window.innerHeight) * 2 + 1;
    };

    const onScroll = () => {
      scrollY = window.scrollY;
    };

    const onResize = () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
      updateCoreAnchor();
    };

    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize);

    const io = new IntersectionObserver(
      ([entry]) => {
        isIntersecting.current = entry.isIntersecting;
      },
      { threshold: 0 }
    );
    if (container) io.observe(container);

    /* ══════════════════
       RENDER LOOP
       ══════════════════ */
    const timer = new THREE.Timer();
    timer.connect(document);
    let frameId = 0;
    let smoothScroll = 0;

    const render = () => {
      if (!prefersReducedMotion) {
        frameId = requestAnimationFrame(render);
      }
      if (!isIntersecting.current || document.hidden) return;
      timer.update();
      const t = timer.getElapsed();

      // Smooth mouse lerp
      mouse.x += (target.x - mouse.x) * 0.05;
      mouse.y += (target.y - mouse.y) * 0.05;

      // Smooth scroll lerp for cinematic camera depth
      const maxScroll = Math.max(
        document.documentElement.scrollHeight - window.innerHeight,
        1
      );
      const scrollFrac = Math.min(Math.max(scrollY / maxScroll, 0), 1);
      smoothScroll += (scrollFrac - smoothScroll) * 0.06;

      camera.position.x = mouse.x * 4.2;
      camera.position.y = mouse.y * 2.6;
      camera.position.z = 48 - smoothScroll * 22;
      camera.lookAt(0, 0, 0);

      // Star rotation
      stars.rotation.y = t * 0.016 + mouse.x * 0.04;
      stars.rotation.x = t * 0.008 - mouse.y * 0.03;
      goldStars.rotation.y = -t * 0.014;

      // Update star/dust uniforms
      starMat.uniforms.uTime.value = t;
      goldMat.uniforms.uTime.value = t;
      dustMat.uniforms.uTime.value = t;

      // Nebula rotation + time
      for (const neb of nebulae) {
        (neb.material as THREE.ShaderMaterial).uniforms.uTime.value = t;
        neb.rotation.z += neb.userData.rotSpeed;
      }

      // Core pulse, halo breathing & scroll-driven astrolabe expansion
      const s = 1 + Math.sin(t * 0.85) * 0.14;
      core.scale.setScalar(s);
      glowSphere.scale.setScalar(0.96 + Math.sin(t * 0.6) * 0.08 + smoothScroll * 0.15);
      glowSphere.quaternion.copy(camera.quaternion);
      ringInner.rotation.z = t * 0.085;
      ringOuter.rotation.z = -t * 0.052;
      ringFar.rotation.z = t * 0.028;
      coreGroup.scale.setScalar(1 + smoothScroll * 0.34);
      coreGroup.rotation.y = mouse.x * 0.16 + smoothScroll * 0.25;
      coreGroup.rotation.x = -mouse.y * 0.12 + smoothScroll * 0.32;

      // Move orbiting memory nodes & update constellation tethers
      scene.updateMatrixWorld(false);
      for (const node of orbitNodes) {
        const a = node.angle + t * node.speed;
        node.mesh.position.set(Math.cos(a) * node.radius, Math.sin(a) * node.radius, 0);
        node.mesh.getWorldPosition(node.worldPos);
      }
      let tetherCount = 0;
      const tAttr = tetherGeo.attributes.position as THREE.BufferAttribute;
      const tArr = tAttr.array as Float32Array;
      for (let i = 0; i < orbitNodes.length && tetherCount < MAX_TETHERS; i++) {
        for (let j = i + 1; j < orbitNodes.length && tetherCount < MAX_TETHERS; j++) {
          const d = orbitNodes[i].worldPos.distanceTo(orbitNodes[j].worldPos);
          if (d < 16) {
            const idx = tetherCount * 6;
            tArr[idx] = orbitNodes[i].worldPos.x;
            tArr[idx + 1] = orbitNodes[i].worldPos.y;
            tArr[idx + 2] = orbitNodes[i].worldPos.z;
            tArr[idx + 3] = orbitNodes[j].worldPos.x;
            tArr[idx + 4] = orbitNodes[j].worldPos.y;
            tArr[idx + 5] = orbitNodes[j].worldPos.z;
            tetherCount++;
          }
        }
      }
      tetherGeo.setDrawRange(0, tetherCount * 2);
      tAttr.needsUpdate = true;

      // Interactive dust
      const dustAttr = dustGeo.attributes.position as THREE.BufferAttribute;
      const dArr = dustAttr.array as Float32Array;
      const mx = mouse.x * 30;
      const my = mouse.y * 20;

      for (let i = 0; i < DUST_COUNT; i++) {
        const ix = i * 3;
        const dx = dArr[ix] - mx;
        const dy = dArr[ix + 1] - my;
        const dist = Math.sqrt(dx * dx + dy * dy);

        if (dist < 12) {
          const force = ((12 - dist) / 12) * 0.015;
          dustVel[ix] += dx * force;
          dustVel[ix + 1] += dy * force;
        }

        dustVel[ix] += (dustHome[ix] - dArr[ix]) * 0.003;
        dustVel[ix + 1] += (dustHome[ix + 1] - dArr[ix + 1]) * 0.003;

        dustVel[ix] *= 0.97;
        dustVel[ix + 1] *= 0.97;

        dArr[ix] += dustVel[ix];
        dArr[ix + 1] += dustVel[ix + 1];
        dArr[ix + 2] += Math.sin(t * 0.5 + i * 0.3) * 0.001;
      }
      dustAttr.needsUpdate = true;

      renderer.render(scene, camera);
    };

    if (prefersReducedMotion) {
      renderer.render(scene, camera);
    } else {
      render();
    }

    /* ══════════
       CLEANUP
       ══════════ */
    return () => {
      cancelAnimationFrame(frameId);
      timer.disconnect();
      observer.disconnect();
      io.disconnect();
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);

      renderer.dispose();
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }

      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else {
            obj.material.dispose();
          }
        }
        if (obj instanceof THREE.LineSegments || obj instanceof THREE.LineLoop) {
          obj.geometry.dispose();
          (obj.material as THREE.Material).dispose();
        }
      });
    };
  }, []);

  return <div className="cosmic-canvas" ref={containerRef} aria-hidden="true" />;
}
