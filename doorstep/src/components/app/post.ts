import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { GTAOPass } from "three/examples/jsm/postprocessing/GTAOPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";

/** Renders the scene with ambient occlusion: soft shade in corners, between buildings and under trees. */
export function createPost(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 2 });
  const composer = new EffectComposer(renderer, target);
  const shade = new GTAOPass(scene, camera);
  shade.updateGtaoMaterial({ radius: 0.45, distanceExponent: 1.4, thickness: 0.6, scale: 1.5, samples: 8 });
  shade.updatePdMaterial({ radius: 4, samples: 8 });
  // Glows, nets and steam must not cast this shade, so hide them while it is worked out.
  const inner = shade as unknown as { _overrideVisibility(): void; _visibilityCache: THREE.Object3D[] };
  const hideLines = inner._overrideVisibility.bind(shade);
  inner._overrideVisibility = () => {
    hideLines();
    scene.traverse((o) => {
      if (o instanceof THREE.Mesh && o.visible && (o.material as THREE.Material).transparent) {
        o.visible = false;
        inner._visibilityCache.push(o);
      }
    });
  };
  const out = new OutputPass();
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(shade);
  composer.addPass(out);

  return {
    /**
     * Gets every shader in the scene ready off the main thread, so the page doesn't freeze on the first frame.
     * The composer's buffer has to be bound while asking: a shader drawn there differs from one drawn to screen.
     */
    compile() {
      renderer.setRenderTarget(composer.readBuffer);
      const done = renderer.compileAsync(scene, camera);
      renderer.setRenderTarget(null);
      return done;
    },
    render() {
      composer.render();
    },
    resize(width: number, height: number) {
      composer.setPixelRatio(renderer.getPixelRatio());
      composer.setSize(width, height);
      // The shade is soft, so half resolution looks the same and costs a quarter.
      const ratio = renderer.getPixelRatio() / 2;
      shade.setSize(Math.ceil(width * ratio), Math.ceil(height * ratio));
    },
    dispose() {
      shade.dispose();
      out.dispose();
      composer.dispose();
    },
  };
}
