// Compiles the Shader Park sculpture on the owner's roof into src/lib/dome-shader.json,
// so the page ships the finished GLSL and not the whole compiler.
// Usage: node scripts/build-dome.mjs
import { writeFileSync } from "node:fs";
import { sculptToThreeJSShaderSource } from "shader-park-core";

// Shader Park language (https://shaderpark.com): a ribbed glass dome with two rings in orbit.
const sculpture = `
  setMaxIterations(90);
  let s = getSpace();
  let flow = sin(s.x * 34 + sin(s.z * 11 + time * 1.4) * 2.2 + s.y * 9);
  let rib = smoothstep(0.35, 0.95, flow);
  metal(0.35);
  shine(0.85);
  color(mix(vec3(0.03, 0.42, 0.3), vec3(0.75, 1.0, 0.9), rib));
  sphere(0.4 + rib * 0.008);
  difference();
  displace(0, -0.42, 0);
  box(vec3(0.6, 0.42, 0.6));
  reset();
  union();
  color(vec3(0.45, 1.0, 0.75));
  shine(1.0);
  rotateX(sin(time * 0.6) * 0.25);
  torus(0.54, 0.014);
  reset();
  displace(0, 0.14, 0);
  rotateZ(sin(time * 0.45 + 2) * 0.35);
  torus(0.46, 0.01);
`;

const out = sculptToThreeJSShaderSource(sculpture);
if (out.error) throw new Error(out.error);
// The page tone-maps the whole frame at the end, so hand this shader's colour over in linear light.
const frag = out.frag.replace("pc_fragColor = vec4(outputColor, opacity);", "pc_fragColor = vec4(pow(outputColor, vec3(2.2)) * 1.6, opacity);");
if (frag === out.frag) throw new Error("output line not found");
writeFileSync("src/lib/dome-shader.json", JSON.stringify({ vert: out.vert, frag }));
