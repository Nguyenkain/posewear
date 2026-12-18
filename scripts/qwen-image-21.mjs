const CANVAS_MULTIPLE = 32;
const MIN_SIDE = 512;
const MIN_RES = 512;
const MAX_RES = 2048;

export const QWEN21_TURBO_SIGMAS = '1.0, 0.978453, 0.95418, 0.926626, 0.89508, 0.845148, 0.704534, 0.414568, 0';

export const QWEN21_PE_SYSTEM_PROMPT = [
  'You are an image prompt rewriting expert for Qwen-Image 2.1.',
  'Rewrite the user request into one detailed, coherent, physically plausible English prompt.',
  'Preserve all exact subject identities, outfits, poses, expressions, camera angles, lighting, and reference image assignments.',
  'Output only the rewritten prompt text directly with no markdown fences, JSON wrapper, or commentary.',
].join(' ');

/**
 * Compute Qwen-Image 2.1 canvas dimensions aligned to multiples of 32.
 */
export function computeQwen21Size(ratio, resolution = 1024) {
  const parsedRes = Number(resolution);
  const res = Number.isFinite(parsedRes)
    ? Math.min(MAX_RES, Math.max(MIN_RES, parsedRes))
    : 1024;
  const align = value => Math.max(MIN_SIDE, Math.round(value / CANVAS_MULTIPLE) * CANVAS_MULTIPLE);

  if (!ratio || ratio === 'auto') {
    const side = align(res);
    return { width: side, height: side };
  }
  const match = /^([1-9]\d*):([1-9]\d*)$/.exec(String(ratio).trim());
  if (!match) {
    throw Error('Invalid aspect ratio for Qwen-Image 2.1.');
  }
  const rw = Number(match[1]);
  const rh = Number(match[2]);
  const area = res * res;
  const scale = Math.sqrt(area / (rw * rh));
  return { width: align(rw * scale), height: align(rh * scale) };
}

/**
 * Pick sensible default Qwen-Image 2.1 filenames from ComfyUI /object_info lists.
 */
export function pickDefaultQwen21Models({ unets = [], clips = [], vaes = [] } = {}) {
  const pick = (list, patterns, fallbackFirst = true) => {
    for (const re of patterns) {
      const found = list.find(name => re.test(name));
      if (found) return found;
    }
    return fallbackFirst ? (list[0] || '') : '';
  };

  return {
    unet: pick(unets, [/qwen[-_]?image[-_]?2\.1.*turbo/i, /qwen[-_]?image[-_]?2\.1/i, /qwen[-_]?image/i]),
    clip: pick(clips, [/qwen3vl[-_]?8b/i, /qwen3vl/i, /qwen.*vl/i]),
    vae: pick(vaes, [/qwen[-_]?image[-_]?2\.1.*vae/i, /qwen[-_]?image.*vae/i]),
    peClip: pick(clips, [/qwen[-_]?image[-_]?2\.1.*pe/i, /qwen3\.5/i], false),
  };
}

export function shouldUseTurboSchedule(turboMode = 'auto', unetName = '') {
  if (turboMode === 'on') return true;
  if (turboMode === 'off') return false;
  return /turbo/i.test(String(unetName || ''));
}

/**
 * Build a ComfyUI API prompt graph for Qwen-Image 2.1 (Base/UC & Turbo, 0..16 reference images).
 */
export function buildQwenImage21Workflow({
  unet,
  clip,
  vae,
  prompt,
  negativePrompt = '',
  ratio = 'auto',
  resolution = 1024,
  imageNames = [],
  seed = 1,
  steps = 25,
  cfg = 1.0,
  turboMode = 'auto',
  useCache = true,
  enablePe = false,
  peClip = '',
  lora = '',
  loraStrength = 1.0,
  weightDtype = 'default',
}) {
  if (!unet || !clip || !vae) {
    throw Error('Qwen-Image 2.1 requires UNET, CLIP, and VAE model filenames.');
  }
  if (enablePe && !peClip) {
    throw Error('Prompt Enhancer requires a PE text encoder filename.');
  }

  const graph = {
    '1': {
      class_type: 'UNETLoader',
      inputs: {
        unet_name: unet,
        weight_dtype: weightDtype,
      },
    },
    '2': {
      class_type: 'CLIPLoader',
      inputs: {
        clip_name: clip,
        type: 'qwen_image',
        device: 'default',
      },
    },
    '3': {
      class_type: 'VAELoader',
      inputs: {
        vae_name: vae,
      },
    },
  };

  let modelLink = ['1', 0];
  if (lora) {
    graph['10'] = {
      class_type: 'LoraLoaderModelOnly',
      inputs: {
        model: modelLink,
        lora_name: lora,
        strength_model: Number(loraStrength),
      },
    };
    modelLink = ['10', 0];
  }

  if (useCache) {
    graph['11'] = {
      class_type: 'QwenImage21Cache',
      inputs: {
        model: modelLink,
        device: 'auto',
        dtype: 'default',
      },
    };
    modelLink = ['11', 0];
  }

  const peImages = {};
  const encodeInputs = {
    clip: ['2', 0],
    prompt,
    negative_prompt: negativePrompt,
    resolution: Number(resolution) || 1024,
  };

  if (imageNames.length > 0) {
    encodeInputs.vae = ['3', 0];
  }

  imageNames.forEach((filename, idx) => {
    const nodeId = String(20 + idx);
    const num = idx + 1;
    graph[nodeId] = {
      class_type: 'LoadImage',
      _meta: { title: `PoseWear Image ${num}` },
      inputs: { image: filename },
    };
    encodeInputs[`images.image_${num}`] = [nodeId, 0];
    peImages[`images.image${num}`] = [nodeId, 0];
  });

  if (enablePe && peClip) {
    graph['30'] = {
      class_type: 'CLIPLoader',
      inputs: {
        clip_name: peClip,
        type: 'qwen_image',
        device: 'default',
      },
    };
    graph['31'] = {
      class_type: 'PrimitiveStringMultiline',
      inputs: {
        value: QWEN21_PE_SYSTEM_PROMPT,
      },
    };
    graph['32'] = {
      class_type: 'TextGenerateV2',
      inputs: {
        clip: ['30', 0],
        ...peImages,
        system_prompt: ['31', 0],
        prompt,
        max_length: 4096,
        sampling_mode: 'on',
        'sampling_mode.temperature': 1.0,
        'sampling_mode.top_k': 20,
        'sampling_mode.top_p': 0.95,
        'sampling_mode.min_p': 0.0,
        'sampling_mode.repetition_penalty': 1.0,
        'sampling_mode.presence_penalty': 0.0,
        'sampling_mode.seed': seed,
        thinking: false,
        use_default_template: true,
        mtp: 'auto',
      },
    };
    encodeInputs.prompt = ['32', 0];
  }

  graph['4'] = {
    class_type: 'TextEncodeQwenImage21',
    _meta: { title: 'PoseWear Prompt' },
    inputs: encodeInputs,
  };

  let latentLink;
  if (imageNames.length > 0 && (!ratio || ratio === 'auto')) {
    latentLink = ['4', 2];
  } else {
    const { width, height } = computeQwen21Size(ratio, resolution);
    graph['5'] = {
      class_type: 'EmptyLatentImage',
      _meta: { title: 'PoseWear Size' },
      inputs: {
        width,
        height,
        batch_size: 1,
      },
    };
    latentLink = ['5', 0];
  }

  let samplesLink;
  if (shouldUseTurboSchedule(turboMode, unet)) {
    graph['6'] = {
      class_type: 'RandomNoise',
      _meta: { title: 'PoseWear Seed' },
      inputs: { noise_seed: seed },
    };
    graph['61'] = {
      class_type: 'KSamplerSelect',
      inputs: { sampler_name: 'euler' },
    };
    graph['62'] = {
      class_type: 'ManualSigmas',
      inputs: { sigmas: QWEN21_TURBO_SIGMAS },
    };
    graph['63'] = {
      class_type: 'CFGGuider',
      inputs: {
        model: modelLink,
        positive: ['4', 0],
        negative: ['4', 1],
        cfg: Number(cfg),
      },
    };
    graph['64'] = {
      class_type: 'SamplerCustomAdvanced',
      inputs: {
        noise: ['6', 0],
        guider: ['63', 0],
        sampler: ['61', 0],
        sigmas: ['62', 0],
        latent_image: latentLink,
      },
    };
    samplesLink = ['64', 0];
  } else {
    graph['6'] = {
      class_type: 'KSampler',
      _meta: { title: 'PoseWear Seed' },
      inputs: {
        model: modelLink,
        positive: ['4', 0],
        negative: ['4', 1],
        latent_image: latentLink,
        seed,
        steps: Number(steps),
        cfg: Number(cfg),
        sampler_name: 'euler',
        scheduler: 'simple',
        denoise: 1.0,
      },
    };
    samplesLink = ['6', 0];
  }

  graph['7'] = {
    class_type: 'VAEDecode',
    inputs: {
      samples: samplesLink,
      vae: ['3', 0],
    },
  };
  graph['8'] = {
    class_type: 'SaveImage',
    _meta: { title: 'PoseWear Output' },
    inputs: {
      filename_prefix: 'PoseWear_Qwen21',
      images: ['7', 0],
    },
  };

  return { graph, outputNodeId: '8' };
}
