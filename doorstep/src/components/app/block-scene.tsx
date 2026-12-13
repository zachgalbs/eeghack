"use client";
import type { MotionValue } from "motion/react";
import { useEffect, useRef } from "react";
import * as THREE from "three";
import type { Spot } from "@/lib/data";
import map from "@/lib/stuytown.json";
import { createPost } from "./post";
import { buildCity, S } from "./city";

const smooth = (t: number) => t * t * (3 - 2 * t);
const clamp = (t: number) => Math.min(1, Math.max(0, t));
const fade = (p: number, from: number, to: number) => smooth(clamp((p - from) / (to - from)));
const LANDMARKS: [string, number, number][] = [
  ["Stuyvesant Oval", 3, -19], ["East River", 455, -40], ["E 14th St", 110, 229],
  ["E 20th St", -110, -235], ["1st Ave", -322, -90], ["Avenue C", 325, 30],
  ["Con Edison power station", 557, 215], ["Immaculate Conception", -358, -70],
];
const heightOf = (id: string) => (map.buildings as number[][])[(map.spotBuilding as Record<string, number>)[id]][0] * S;

/** The 3D neighbourhood. `progress` (0 to 1) flies the camera through the story; `onReady` fires once it is fully drawn. */
export function BlockScene({ spot, progress, onReady }: { spot: Spot; progress: MotionValue<number>; onReady: () => void }) {
  const host = useRef<HTMLDivElement>(null);
  const label = useRef<HTMLDivElement>(null);
  const places = useRef<(HTMLSpanElement | null)[]>([]);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true });
    } catch {
      onReady();
      return; // no WebGL: the story still reads without the scene
    }
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, el.clientWidth < 640 ? 1.25 : 1.5));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.shadowMap.autoUpdate = false; // only the buildings cast shadows that move, and only at the start
    el.prepend(renderer.domElement);
    renderer.domElement.style.cssText = "position:absolute;inset:0;width:100%;height:100%";

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xe6eaea);
    scene.fog = new THREE.Fog(0xe6eaea, 70, 170);
    const camera = new THREE.PerspectiveCamera(22, 1, 1, 600); // long lens, for a near-isometric view

    // A simple sky for glass and water to reflect.
    const sky = new THREE.SphereGeometry(10, 32, 16);
    const shades = new Float32Array(sky.attributes.position.count * 3);
    const tone = new THREE.Color();
    for (let i = 0; i < sky.attributes.position.count; i++) {
      const up = sky.attributes.position.getY(i) / 10;
      tone.setHex(up > 0 ? 0xe9f2f6 : 0x9c988c);
      if (up > 0) tone.lerp(new THREE.Color(0x6fa3d8), Math.min(1, up * 1.6));
      shades.set([tone.r, tone.g, tone.b], i * 3);
    }
    sky.setAttribute("color", new THREE.BufferAttribute(shades, 3));
    const dome = new THREE.Scene();
    dome.add(new THREE.Mesh(sky, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
    const pmrem = new THREE.PMREMGenerator(renderer);
    const reflections = pmrem.fromScene(dome).texture;
    scene.environment = reflections;
    scene.environmentIntensity = 0.6;
    pmrem.dispose();
    sky.dispose();

    scene.add(new THREE.HemisphereLight(0xcfe2ff, 0x77705e, 0.55));
    const sun = new THREE.DirectionalLight(0xffdfb0, 3.6); // a low afternoon sun, for long shadows
    sun.position.set(-24, 24, 17);
    sun.castShadow = true;
    sun.shadow.mapSize.set(4096, 4096);
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.02;
    sun.shadow.radius = 2.5;
    Object.assign(sun.shadow.camera, { left: -34, right: 34, top: 28, bottom: -28, near: 1, far: 100 });
    scene.add(sun);

    const city = buildCity(spot);
    scene.add(city.group);

    const ox = spot.x * S;
    const oz = spot.y * S;
    const roof = Math.max(heightOf(spot.id), 30 * S);
    // Every shot looks at the owner's building, coming closer card by card.
    const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    const side = oz > 0 ? -1 : 1; // stand on the side with more map in the foreground
    const shots: [number, THREE.Vector3, THREE.Vector3][] = [
      [0, v(ox + 3, 25, oz + 29 * side), v(ox, 0, oz)],
      [0.3, v(ox + 6, 17, oz + 17 * side), v(ox, 0.5, oz)],
      [1, v(ox - 3, 12, oz + 9 * side), v(ox, 0.8, oz)],
    ];
    const eye = new THREE.Vector3();
    const look = new THREE.Vector3();
    const point = new THREE.Vector3();

    const post = createPost(renderer, scene, camera);
    let width = 1;
    let height = 1;
    const resize = () => {
      width = el.clientWidth || 1;
      height = el.clientHeight || 1;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      post.resize(width, height);
    };
    resize();
    const sizes = new ResizeObserver(resize);
    sizes.observe(el);

    const project = (x: number, y: number, z: number) => {
      point.set(x, y, z).project(camera);
      return { x: ((point.x + 1) / 2) * width, y: ((1 - point.y) / 2) * height, front: point.z < 1 };
    };

    // The loading screen is up, so the city starts finished: every building standing, shadows drawn once.
    city.time.value = 10;
    city.roofline.visible = true;
    renderer.shadowMap.needsUpdate = true;
    let started = 0;
    let frames = 0;
    const frame = (now: number) => {
      started ||= now;
      const t = (now - started) / 1000;
      const p = progress.get();
      city.drive(reduce ? 0 : t);

      let i = 0;
      while (i < shots.length - 2 && p > shots[i + 1][0]) i++;
      const k = smooth(clamp((p - shots[i][0]) / (shots[i + 1][0] - shots[i][0])));
      eye.lerpVectors(shots[i][1], shots[i + 1][1], k);
      look.lerpVectors(shots[i][2], shots[i + 1][2], k);
      const narrow = width < 1024; // matches the lg breakpoint in tap-deck
      // The shots were framed for a 34° lens; stand back to suit the longer one, further on tall screens.
      eye.sub(look).multiplyScalar(1.57 * (narrow ? 1.25 : 1)).add(look);
      camera.position.copy(eye);
      camera.lookAt(look);
      // Keep the building clear of the card: above it on small screens, to its right on wide ones.
      camera.setViewOffset(width, height, narrow ? 0 : -width * 0.2, narrow ? height * 0.3 : 0, width, height);

      post.render();
      if (++frames === 3) onReady(); // shaders are compiled and the shade is in

      // Pin the text labels to their places.
      const ready = reduce || t > 1.8;
      const tag = label.current;
      if (tag) {
        const q = project(ox, roof, oz);
        tag.style.transform = `translate(${q.x}px, ${q.y}px)`;
        tag.style.opacity = String(q.front && ready ? 1 : 0);
        tag.dataset.flip = String(q.x > width - 180);
      }
      const names = ready ? fade(p, 0.06, 0.18) * (1 - fade(p, 0.4, 0.55)) : 0; // not behind the opening headline
      LANDMARKS.forEach(([, x, y], n) => {
        const tag = places.current[n];
        if (!tag) return;
        const q = project(x * S, 0.3, y * S);
        tag.style.transform = `translate(${q.x}px, ${q.y}px) translate(-50%, -50%)`;
        tag.style.opacity = String(q.front ? names : 0);
      });
    };

    // Only draw while the scene is on screen, and only once its shaders are ready.
    const seen = new IntersectionObserver(([entry]) => renderer.setAnimationLoop(entry.isIntersecting ? frame : null));
    let gone = false;
    const start = () => { if (!gone) seen.observe(el); };
    post.compile().then(start, start);

    return () => {
      gone = true;
      seen.disconnect();
      sizes.disconnect();
      renderer.setAnimationLoop(null);
      reflections.dispose();
      post.dispose();
      scene.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        o.geometry.dispose();
        const material = o.material as THREE.MeshBasicMaterial;
        material.map?.dispose();
        material.dispose();
      });
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [spot, progress, onReady]);

  return (
    <div ref={host} aria-hidden className="absolute inset-0 overflow-hidden">
      {LANDMARKS.map(([name], i) => (
        <span key={name} ref={(node) => { places.current[i] = node; }} className="mono pointer-events-none absolute top-0 left-0 rounded-full bg-[var(--ink)]/70 px-2 py-0.5 text-[10px] whitespace-nowrap text-[var(--paper)] opacity-0">
          {name}
        </span>
      ))}
      <div ref={label} className="group pointer-events-none absolute top-0 left-0 z-10 opacity-0">
        <span className="absolute -top-1 -left-1 size-2 rounded-full bg-[var(--ink)]" />
        <span className="absolute bottom-0 left-0 h-12 w-px bg-[var(--ink)]/50" />
        <span className="mono absolute bottom-12 left-0 rounded-md bg-[var(--surface)]/90 px-2 py-1 text-[11px] whitespace-nowrap shadow-sm group-data-[flip=true]:right-0 group-data-[flip=true]:left-auto">{spot.name}</span>
      </div>
      <p className="mono absolute right-2 bottom-1 rounded bg-[var(--surface)]/80 px-1.5 text-[9px] text-[var(--muted-ink)]">Map © OpenStreetMap contributors</p>
    </div>
  );
}
