// What keeps the paint pitch looking as it did on three.js r147, on r187. Pure functions of three's own chunks and objects, so
// tools/pitch/three-legacy.test.mjs applies them to the real `three` in node_modules: a three update that changes a chunk or the
// bloom pass fails `mise run check`, not only the browser. The page gets them as THREE.legacyLights and THREE.legacyBloom (tools/pitch/three-bundle.mjs).

// The light model of r147 (renderer.useLegacyLights, removed in r155): every light's colour was times PI, and a light with a cut-off fell off as
// (1 - distance / cut-off) ^ decay (none at all with no cut-off). Every light number in the page was tuned to that. It is put back once, in the shader
// chunks, so no intensity changes. The sky's light (the environment map) is not touched: it had the same PI in both. C is THREE.ShaderChunk.
export function legacyLights(C) {
  const swap = (k, from, to) => {
    const t = C[k].replace(from, () => to);
    if (t === C[k])
      throw new Error(
        "three.js's " +
          k +
          " chunk changed: the legacy lights in pitch/three-legacy.js no longer fit",
      );
    C[k] = t;
  };
  swap(
    "lights_pars_begin",
    "vec3 irradiance = ambientLightColor;",
    "vec3 irradiance = ambientLightColor * PI;",
  );
  swap(
    "lights_pars_begin",
    "vec3 irradiance = mix( hemiLight.groundColor, hemiLight.skyColor, hemiDiffuseWeight );",
    "vec3 irradiance = mix( hemiLight.groundColor, hemiLight.skyColor, hemiDiffuseWeight ) * PI;",
  );
  swap(
    "lights_pars_begin",
    /float getDistanceAttenuation\([^)]*\)\s*\{[\s\S]*?return distanceFalloff;\s*\}/,
    "float getDistanceAttenuation( const in float lightDistance, const in float cutoffDistance, const in float decayExponent ) {\n\tif ( cutoffDistance > 0.0 && decayExponent > 0.0 ) return pow( saturate( - lightDistance / cutoffDistance + 1.0 ), decayExponent );\n\treturn 1.0;\n}",
  );
  swap(
    "lights_pars_begin",
    "light.color = directionalLight.color;",
    "light.color = directionalLight.color * PI;",
  );
  swap(
    "lights_pars_begin",
    "light.color = pointLight.color;",
    "light.color = pointLight.color * PI;",
  );
  swap(
    "lights_pars_begin",
    "light.color = spotLight.color * spotAttenuation;",
    "light.color = spotLight.color * spotAttenuation * PI;",
  );
  // r187's direct light also (1) lifts the specular by a multi-scattering factor (up to 1.5 on rough metal) and (2) takes the specular's Fresnel share out of the diffuse; r147 did neither:
  // lit walls came out about 5 to 10 % darker, and shiny things (metal, clearcoat, tiles) brighter. Both are taken out again.
  swap(
    "lights_physical_pars_fragment",
    "irradiance * specularBRDF * material.multiScatteringCompensation;",
    "irradiance * specularBRDF;",
  );
  swap(
    "lights_physical_pars_fragment",
    "irradiance * diffuseBRDF * ( 1.0 - F );",
    "irradiance * diffuseBRDF;",
  );
  // r187's bump map normalizes the surface's screen-space steps, so a bump no longer grows as a pixel covers less of the surface: the garage shutter's ribs
  // (bumpScale tuned on r147) came out nearly flat and lost their glints. r147's unnormalized steps are put back.
  swap(
    "bumpmap_pars_fragment",
    "vec3 vSigmaX = normalize( dFdx( surf_pos.xyz ) );",
    "vec3 vSigmaX = dFdx( surf_pos.xyz );",
  );
  swap(
    "bumpmap_pars_fragment",
    "vec3 vSigmaY = normalize( dFdy( surf_pos.xyz ) );",
    "vec3 vSigmaY = dFdy( surf_pos.xyz );",
  );
}

// r147's UnrealBloomPass, kept: its glow buffers were 8-bit, so a bright spot counted as 1 at most, and its blurs were [3, 5, 7, 9, 11] wide. r187 has
// half-float buffers and blurs twice as wide ([6, 10, 14, 18, 22]): a lamp or a lit painting glowed far brighter and wider. Its composite also multiplies
// the glow by 3 (r147 did not): the page gives the pass a third of r147's strength. Call it right after the pass is made, before any draw (nothing is allocated yet).
export const BLOOM_KERNELS = [3, 5, 7, 9, 11];
export function legacyBloom(bloom, UnsignedByteType) {
  // the blur function's one argument is a kernel radius: it makes (radius - 1) / 2 rounded up pairs of taps, and r187 made its own with [6, 10, 14, 18, 22]
  const pairs = (k) => Math.ceil((k - 1) / 2);
  if (
    typeof bloom._getSeparableBlurMaterial !== "function" ||
    bloom.separableBlurMaterials.length !== BLOOM_KERNELS.length ||
    bloom.separableBlurMaterials.some(
      (m, i) => m.defines.KERNEL_PAIRS !== pairs([6, 10, 14, 18, 22][i]),
    )
  )
    throw new Error(
      "three.js's UnrealBloomPass changed: the r147 bloom in pitch/three-legacy.js no longer fits",
    );
  for (const t of [
    bloom.renderTargetBright,
    ...bloom.renderTargetsHorizontal,
    ...bloom.renderTargetsVertical,
  ])
    t.texture.type = UnsignedByteType;
  const hp = bloom.materialHighPassFilter,
    clamped = hp.fragmentShader.replace(
      "gl_FragColor = mix( outputColor, texel, alpha );",
      "gl_FragColor = min( mix( outputColor, texel, alpha ), 1.0 ); // the 8-bit buffer's top",
    );
  if (clamped === hp.fragmentShader)
    throw new Error(
      "three.js's LuminosityHighPassShader changed: the r147 bloom in pitch/three-legacy.js no longer fits",
    );
  hp.fragmentShader = clamped;
  hp.needsUpdate = true;
  const old = bloom.separableBlurMaterials;
  bloom.separableBlurMaterials = BLOOM_KERNELS.map((k, i) => {
    const m = bloom._getSeparableBlurMaterial(k);
    if (m.defines.KERNEL_PAIRS !== pairs(k))
      throw new Error(
        "three.js's bloom blur is no longer made from a kernel radius: pitch/three-legacy.js no longer fits",
      );
    m.uniforms.invSize.value.copy(old[i].uniforms.invSize.value); // the pass sets it in setSize, which the composer already called when the pass was added
    return m;
  });
  old.forEach((m) => m.dispose());
}

// r147 ran the film curve (the renderer's tone mapping) in every material, wherever it drew: the scene came out of the curve into the composer's
// buffers, and the page's lens pass ran it again on screen. r187 runs it only on screen or into a target marked as XR, so the curve ran once: a lit wall
// no longer flattened out at the top (the toolbox wall's lamp spot came out 2 to 3 times wider) and dark areas came out lighter. Marking the page's own
// targets (the composer's two buffers, the warm-up's) as XR gives back r147's second curve. r187 reads the mark in four more places, all about colour
// space: the target's colour space is set to the working one, which is what r187 uses for an unmarked target, so nothing else changes.
export function legacyToneMapping(targets, LinearSRGBColorSpace) {
  for (const t of targets) {
    if (!t?.isRenderTarget)
      throw new Error(
        "three.js's render targets changed: the r147 tone mapping in pitch/three-legacy.js no longer fits",
      );
    t.isXRRenderTarget = true;
    t.texture.colorSpace = LinearSRGBColorSpace;
  }
}
