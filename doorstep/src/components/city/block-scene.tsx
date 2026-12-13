"use client";
import { useEffect, useRef } from "react";
import * as THREE from "three";
import map from "@/lib/city-map.json";
import { createPost } from "./post";
import { buildCity, S } from "./city";
import { neighbourGlows } from "./glows";
import type { Spot } from "./place";

const clamp = (t: number) => Math.min(1, Math.max(0, t));
const LANDMARKS: [string, number, number][] = [
  ["Stuyvesant Oval", 3, -19], ["East River", 455, -40], ["E 14th St", 110, 229],
  ["E 20th St", -110, -235], ["1st Ave", -322, -90], ["Avenue C", 325, 30],
  ["Con Edison power station", 557, 215], ["Immaculate Conception", -358, -70],
];
const heightOf = (i: number) => ((map.buildings as number[][])[i]?.[0] ?? 0) * S;

export type Lights = "members" | "partners" | null;

/** The 3D neighbourhood, seen from one still viewpoint. `lights` says which glows are on; `onReady` fires once it is fully drawn. */
export function BlockScene({ spot, lights, members, partners, onReady }: {
  spot: Spot; lights: Lights; members: { total: number; lit: number }; partners: [number, number][]; onReady: () => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const label = useRef<HTMLDivElement>(null);
  const places = useRef<(HTMLSpanElement | null)[]>([]);
  // Read every frame, so a change of card never rebuilds the city.
  const on = useRef(lights);
  useEffect(() => { on.current = lights; }, [lights]);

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
    const glows = neighbourGlows(spot, members.total, members.lit, partners, renderer.getPixelRatio());
    scene.add(glows.group);
    const sky0 = new THREE.Color(0xe6eaea);
    let dusk = 0; // eases towards 1 while lights are showing

    const ox = spot.x * S;
    const oz = spot.y * S;
    const roof = Math.max(heightOf(spot.b), 30 * S);
    // One view of the owner's building for the whole pitch.
    const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    const side = oz > 0 ? -1 : 1; // stand on the side with more map in the foreground
    const eye = v(ox + 3, 25, oz + 29 * side);
    const look = v(ox, 0, oz);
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
    let people = 0, open = 0, quiet = 0; // how strongly each set of lights shows
    const frame = (now: number) => {
      started ||= now;
      const t = (now - started) / 1000;
      city.drive(reduce ? 0 : t);
      // Lights ease in and out as the cards change, and the city dims around them.
      const ease = reduce ? 1 : 0.07;
      people += ((on.current === "members" ? 1 : 0) - people) * ease;
      open += ((on.current === "partners" ? 1 : 0) - open) * ease;
      quiet += ((on.current ? 0 : 1) - quiet) * ease;
      dusk += (Math.max(people, open) - dusk) * 0.08;
      glows.show(people, open, reduce ? 1 : clamp((t - 0.8) / 2.5), reduce ? 0 : t);
      city.light.value = 1 - 0.58 * dusk;
      (scene.background as THREE.Color).copy(sky0).multiplyScalar(city.light.value);
      scene.fog!.color.copy(scene.background as THREE.Color);

      const narrow = width < 1024; // matches the lg breakpoint in tap-deck
      // The view was framed for a 34° lens; stand back to suit the longer one, further on tall screens.
      camera.position.copy(eye).sub(look).multiplyScalar(1.57 * (narrow ? 1.25 : 1)).add(look);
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
      const names = ready ? quiet : 0; // only once the lights are off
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
      glows.dispose();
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
  }, [spot, members, partners, onReady]);

  return (
    <div ref={host} aria-hidden className="absolute inset-0 overflow-hidden">
      {LANDMARKS.map(([name], i) => (
        <span key={name} ref={(node) => { places.current[i] = node; }} className="mono pointer-events-none absolute top-0 left-0 rounded-full bg-[var(--ink)]/70 px-2 py-0.5 text-[10px] whitespace-nowrap text-white opacity-0">
          {name}
        </span>
      ))}
      <div ref={label} className="group pointer-events-none absolute top-0 left-0 z-10 opacity-0">
        <span className="absolute -top-1 -left-1 size-2 rounded-full bg-[var(--ink)]" />
        <span className="absolute bottom-0 left-0 h-12 w-px bg-[var(--ink)]/50" />
        <span className="mono absolute bottom-12 left-0 rounded-md bg-white/90 px-2 py-1 text-[11px] whitespace-nowrap shadow-sm group-data-[flip=true]:right-0 group-data-[flip=true]:left-auto">{spot.name}</span>
      </div>
      <p className="mono absolute right-2 bottom-1 rounded bg-white/80 px-1.5 text-[9px] text-[var(--muted-ink)]">Map © OpenStreetMap contributors</p>
    </div>
  );
}
