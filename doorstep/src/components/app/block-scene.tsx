"use client";
import type { MotionValue } from "motion/react";
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { minutesBetween, neighbours, SPOTS, type Spot } from "@/lib/data";
import map from "@/lib/stuytown.json";
import { createPost } from "./post";
import { at, beacon, buildCity, S, seeded, STATUS_HEX } from "./city";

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
  const labels = useRef<(HTMLDivElement | null)[]>([]);
  const places = useRef<(HTMLSpanElement | null)[]>([]);
  const near = neighbours(spot);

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

    // A pin over every restaurant; neighbours on Bilt also get a column of light.
    const pinHead = new THREE.SphereGeometry(0.2, 20, 20);
    const pinTip = new THREE.ConeGeometry(0.13, 0.36, 20).rotateX(Math.PI);
    const beams: THREE.Mesh[] = [];
    SPOTS.forEach((s) => {
      if (s.id === spot.id) return;
      const base = at(s.x, s.y, heightOf(s.id));
      const material = new THREE.MeshLambertMaterial({ color: STATUS_HEX[s.status] });
      const head = new THREE.Mesh(pinHead, material);
      const tip = new THREE.Mesh(pinTip, material);
      head.position.copy(base).y += 0.62;
      tip.position.copy(base).y += 0.3;
      scene.add(head, tip);
      if (near.some((n) => n.id === s.id)) {
        const beam = new THREE.Mesh(
          new THREE.CylinderGeometry(0.22, 0.5, 7, 24, 1, true),
          new THREE.MeshBasicMaterial({ color: STATUS_HEX[s.status], transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }),
        );
        beam.position.copy(base).y += 3.5;
        scene.add(beam);
        beams.push(beam);
      }
    });

    const ox = spot.x * S;
    const oz = spot.y * S;
    const roof = Math.max(heightOf(spot.id), 30 * S);
    // A big marker over the owner's own roof, so it is never lost among the neighbours.
    const mine = new THREE.Group();
    const teal = new THREE.MeshBasicMaterial({ color: 0x0d9c85 });
    const head = new THREE.Mesh(pinHead, teal);
    const tip = new THREE.Mesh(pinTip, teal);
    head.position.y = 0.62;
    tip.position.y = 0.3;
    mine.add(head, tip);
    mine.scale.setScalar(1.9);
    mine.position.set(ox, roof + 0.7, oz);
    scene.add(mine);
    const marker = beacon(`Your counter · ${spot.name}`, roof);
    marker.group.position.set(ox, 0, oz);
    scene.add(marker.group);
    const pulses = [0, 1, 2].map(() => {
      const pulse = new THREE.Mesh(new THREE.RingGeometry(1.7, 1.82, 72), new THREE.MeshBasicMaterial({ color: 0x17b98f, transparent: true, depthWrite: false }));
      pulse.rotation.x = -Math.PI / 2;
      pulse.position.set(ox, 0.07, oz);
      scene.add(pulse);
      return pulse;
    });

    // A member's walk from the Oval to the owner's door, along the mapped streets and paths.
    const flat = (map.routes as Record<string, { member: number[] }>)[spot.id].member;
    const walk = new THREE.CurvePath<THREE.Vector3>();
    for (let i = 2; i < flat.length; i += 2) {
      const a = at(flat[i - 2], flat[i - 1], 0.22);
      const b = at(flat[i], flat[i + 1], 0.22);
      if (a.distanceTo(b) > 0.01) walk.add(new THREE.LineCurve3(a, b));
    }
    const tube = new THREE.Mesh(new THREE.TubeGeometry(walk, 600, 0.09, 8), new THREE.MeshBasicMaterial({ color: 0x0d9c85 }));
    scene.add(tube);
    const dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.1, 12, 12), new THREE.MeshBasicMaterial({ color: 0x1fd1b4 }), 90);
    dots.frustumCulled = false;
    scene.add(dots);
    const rand = seeded(91);
    const jitter = Array.from({ length: 90 }, () => [rand() - 0.5, rand(), rand() - 0.5]);
    const member = new THREE.Mesh(new THREE.SphereGeometry(0.3, 24, 24), new THREE.MeshLambertMaterial({ color: 0x1f2123 }));
    scene.add(member);

    // Camera shots: whole neighbourhood, the block on Bilt, the walk, the door.
    const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    const group = [spot, ...near];
    const cx = group.reduce((s, n) => s + n.x * S, 0) / group.length;
    const cz = group.reduce((s, n) => s + n.y * S, 0) / group.length;
    const reach = Math.max(...group.map((n) => Math.hypot(n.x * S - cx, n.y * S - cz)));
    const shots: [number, THREE.Vector3, THREE.Vector3][] = [
      [0, v(3, 27, 33), v(-0.5, 0, -1)],
      [0.3, v(cx + reach * 0.4, 8 + reach * 1.1, cz + 7 + reach), v(cx, 0, cz)],
      [0.64, v(ox + 7, 13, oz + 8), v(ox + 2, 0, oz - 2.5)],
      [0.8, v(ox + 3, 10, oz + 6.5), v(ox, 0.8, oz)],
      [1, v(ox - 1.8, 9.5, oz + 6.6), v(ox, 0.8, oz)],
    ];
    const eye = new THREE.Vector3();
    const look = new THREE.Vector3();
    const point = new THREE.Vector3();
    const dummy = new THREE.Object3D();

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
      if (narrow) {
        const toward = (ox - look.x) * 0.6; // keep the owner's door in a tall, thin frame
        eye.x += toward;
        look.x += toward;
      }
      // The shots were framed for a 34° lens; stand back to suit the longer one, further on tall screens.
      eye.sub(look).multiplyScalar(1.57 * (narrow ? 1.25 : 1)).add(look);
      camera.position.copy(eye);
      camera.lookAt(look);
      // On the last shot the door moves aside to make room for the counter screen.
      const aside = fade(p, 0.68, 0.86);
      const lift = narrow ? height * (0.05 + 0.15 * aside) : -height * 0.04 * (1 - aside);
      // Earlier shots have the text card on the left, so they sit right of centre.
      const shift = narrow ? 0 : width * (0.2 * aside - 0.14 * fade(p, 0.1, 0.28) * (1 - aside));
      camera.setViewOffset(width, height, shift, lift, width, height);

      const lit = fade(p, 0.16, 0.3) * (1 - fade(p, 0.4, 0.5));
      beams.forEach((b, n) => {
        (b.material as THREE.MeshBasicMaterial).opacity = lit * (0.24 + (reduce ? 0 : 0.08 * Math.sin(t * 2 + n)));
        b.scale.y = 0.2 + 0.8 * fade(p, 0.16 + n * 0.02, 0.3 + n * 0.02);
      });

      const walked = fade(p, 0.34, 0.64);
      tube.geometry.setDrawRange(0, Math.floor((tube.geometry.index?.count ?? 0) * walked));
      member.visible = dots.visible = tube.visible = walked > 0.001;
      walk.getPointAt(Math.min(0.999, walked), point);
      member.position.set(point.x, 0.42, point.z);
      for (let n = 0; n < 90; n++) {
        const along = ((reduce ? 0 : t * 0.1) + n / 90) % 1;
        walk.getPointAt(along, point);
        const [a, b, c] = jitter[n];
        dummy.position.set(point.x + a * 0.5, 0.22 + b * 0.7, point.z + c * 0.5);
        dummy.scale.setScalar(along <= walked ? 0.4 + b * 0.7 : 0);
        dummy.updateMatrix();
        dots.setMatrixAt(n, dummy.matrix);
      }
      dots.instanceMatrix.needsUpdate = true;

      const paid = fade(p, 0.82, 0.95);
      marker.ring.rotation.y = reduce ? 0 : -t * 0.22;
      mine.position.y = roof + 0.7 + (reduce ? 0 : 0.12 * Math.sin(t * 2.6));
      marker.beam.scale.x = marker.beam.scale.z = reduce ? 1 : 1 + 0.04 * Math.sin(t * 2.4);
      // The beam would wash out the door itself once the camera is close.
      marker.beam.visible = p < 0.55;
      pulses.forEach((r, n) => {
        const phase = reduce ? n / 3 : (t * (0.3 + paid * 0.35) + n / 3) % 1;
        r.scale.setScalar(0.7 + phase * (1 + paid));
        (r.material as THREE.MeshBasicMaterial).opacity = (1 - phase) * 0.7;
      });

      marker.flow(reduce ? 0 : t);
      post.render();
      if (++frames === 3) onReady(); // shaders are compiled and the shade is in

      // Pin the text labels to their places.
      const ready = reduce || t > 1.8;
      const marks: [Spot, number, number][] = [
        [spot, roof + 1.9, ready ? fade(p, 0.02, 0.1) * (narrow ? 1 - aside : 1) : 0],
        ...near.map((n): [Spot, number, number] => [n, heightOf(n.id) + 0.85, lit]),
      ];
      marks.forEach(([s, y, opacity], n) => {
        const tag = labels.current[n];
        if (!tag) return;
        const q = project(s.x * S, y, s.y * S);
        tag.style.transform = `translate(${q.x}px, ${q.y}px)`;
        tag.style.opacity = String(q.front ? opacity : 0);
        tag.dataset.flip = String(q.x > width - 180);
      });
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
    // eslint-disable-next-line react-hooks/exhaustive-deps -- neighbours follow from spot
  }, [spot, progress, onReady]);

  return (
    <div ref={host} aria-hidden className="absolute inset-0 overflow-hidden">
      {LANDMARKS.map(([name], i) => (
        <span key={name} ref={(node) => { places.current[i] = node; }} className="mono pointer-events-none absolute top-0 left-0 rounded-full bg-[var(--ink)]/70 px-2 py-0.5 text-[10px] whitespace-nowrap text-white opacity-0">
          {name}
        </span>
      ))}
      {[spot, ...near].map((s, i) => (
        <div key={s.id} ref={(node) => { labels.current[i] = node; }} className="group pointer-events-none absolute top-0 left-0 z-10 opacity-0">
          <span className="absolute -top-1 -left-1 size-2 rounded-full bg-[var(--ink)]" />
          <span className="absolute bottom-0 left-0 h-12 w-px bg-[var(--ink)]/50" />
          <span className="mono absolute bottom-12 left-0 rounded-md bg-white/90 px-2 py-1 text-[11px] whitespace-nowrap shadow-sm group-data-[flip=true]:right-0 group-data-[flip=true]:left-auto">
            {i === 0 ? `YOU / ${s.name}` : `${s.name} / ${minutesBetween(s, spot)} min`}
          </span>
        </div>
      ))}
      <p className="mono absolute right-2 bottom-1 rounded bg-white/80 px-1.5 text-[9px] text-[var(--muted-ink)]">Map © OpenStreetMap contributors</p>
    </div>
  );
}
