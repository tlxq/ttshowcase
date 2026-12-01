// pitch/three-legacy.js applied to the real three in node_modules: a three update that moves a shader chunk or changes the bloom pass fails here
// (and so `mise run check`), not only in the browser. The shader text is checked, not drawn: that is the pitch checks' and the sheet's job.
import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";

import { BLOOM_KERNELS, legacyBloom, legacyLights } from "../../pitch/three-legacy.js";

test("the legacy lights fit three's own chunks and do what they say", () => {
  const C = { ...THREE.ShaderChunk }; // a copy: the real chunks stay as three has them
  legacyLights(C);
  const p = C.lights_pars_begin;
  assert.match(p, /ambientLightColor \* PI;/);
  assert.match(p, /hemiDiffuseWeight \) \* PI;/);
  assert.match(p, /directionalLight\.color \* PI;/);
  assert.match(p, /pointLight\.color \* PI;/);
  assert.match(p, /spotLight\.color \* spotAttenuation \* PI;/);
  assert.match(
    p,
    /pow\( saturate\( - lightDistance \/ cutoffDistance \+ 1\.0 \), decayExponent \)/,
  );
  const q = C.lights_physical_pars_fragment;
  assert.doesNotMatch(
    q,
    /specularBRDF \* material.multiScatteringCompensation/,
    "no multi-scattering lift on the direct specular",
  );
  assert.match(q, /irradiance \* diffuseBRDF;/, "the diffuse keeps all of the light");
  assert.doesNotMatch(p, /distanceFalloff/, "the new fall-off formula is gone");
  assert.doesNotMatch(
    C.bumpmap_pars_fragment,
    /normalize\( dFd[xy]\( surf_pos/,
    "the bump's surface steps are not normalized (r147's bump strength)",
  );
});

test("a chunk that no longer has the text names the chunk", () => {
  const C = { ...THREE.ShaderChunk, lights_pars_begin: "nothing here" };
  assert.throws(() => legacyLights(C), /lights_pars_begin chunk changed/);
});

test("the legacy bloom fits three's pass: 8-bit buffers, clamped bright pass, narrow blurs with the old sizes set", () => {
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.35 / 3, 0.5, 0.92);
  const before = bloom.separableBlurMaterials[0].uniforms.invSize.value.clone();
  legacyBloom(bloom, THREE.UnsignedByteType);
  for (const t of [
    bloom.renderTargetBright,
    ...bloom.renderTargetsHorizontal,
    ...bloom.renderTargetsVertical,
  ])
    assert.equal(t.texture.type, THREE.UnsignedByteType);
  assert.match(
    bloom.materialHighPassFilter.fragmentShader,
    /min\( mix\( outputColor, texel, alpha \), 1\.0 \)/,
  );
  assert.deepEqual(
    bloom.separableBlurMaterials.map((m) => m.defines.KERNEL_PAIRS),
    BLOOM_KERNELS.map((k) => Math.ceil((k - 1) / 2)),
  );
  assert.deepEqual(
    bloom.separableBlurMaterials[0].uniforms.invSize.value.toArray(),
    before.toArray(),
    "the blur keeps the pass's texture size",
  );
});

test("a pass that changed shape fails with a sentence, not a wrong picture", () => {
  const noFn = new UnrealBloomPass(new THREE.Vector2(256, 256), 1, 0.5, 0.92);
  noFn._getSeparableBlurMaterial = undefined;
  assert.throws(() => legacyBloom(noFn, THREE.UnsignedByteType), /UnrealBloomPass changed/);
  const noClamp = new UnrealBloomPass(new THREE.Vector2(256, 256), 1, 0.5, 0.92);
  noClamp.materialHighPassFilter.fragmentShader = "void main(){}";
  assert.throws(
    () => legacyBloom(noClamp, THREE.UnsignedByteType),
    /LuminosityHighPassShader changed/,
  );
});
