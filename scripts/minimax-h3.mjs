const CANVAS_MULTIPLE = 32;
const MIN_SIDE = 512;
const MIN_MEGAPIXELS = 4;
const MAX_MEGAPIXELS = 20;

export const PE_SYSTEM_PROMPT = [
  'Reason in the thinking section first.',
  'The visible final content must be exactly one JSON object with keys expanded_caption and target_aspect_ratio (or aspect_ratio).',
  'Every ASCII double quotation mark used as caption content inside expanded_caption must be serialized as \\".',
  'Do not output markdown fences or any text outside that JSON object.',
].join(' ');

const PE_T2I_PROMPT = [
  'You are an expert visual designer and prompt expander for still-image text-to-image generation.',
  'Expand the user input into a vivid, coherent, physically plausible English caption.',
  'Preserve every hard fact: subject identity, clothing, pose, expression, framing, camera angle, lighting, style, and any requested text.',
  'Return strictly one valid JSON object: {"expanded_caption":"...","aspect_ratio":"W:H"} with no extra text.',
  'User Aspect Ratio Selection: {ratio}',
  'input_text: {input text}',
  'output_text:',
].join('\n');

const PE_EDIT_PROMPT = [
  'You are an expert at expanding a short image-editing or multi-reference composition instruction into a rich, reference-conditioned English description of the intended target image.',
  'Input images are labeled sequentially starting from <Picture 1>. Preserve subject identity, facial features, garments, poses, hairstyles, expressions, or scene attributes exactly as assigned to each <Picture N>.',
  'Write expanded_caption as one continuous plain-text paragraph describing the referenced <Picture N> elements, preservation relationships, and the complete finished scene.',
  'Return strictly one valid JSON object: {"expanded_caption":"...","target_aspect_ratio":"W:H"} with no extra text.',
  'User Aspect Ratio Selection: {ratio}',
  'User Editing Instruction: {input text}',
  'output_text:',
].join('\n');

/**
 * Convert PoseWear reference labels (e.g. "Image 1", "Images 1 and 2", "图 1", "Ảnh 1")
 * into MiniMax H3 Image "<Picture N>" tags while leaving existing tags and out-of-range indices intact.
 */
export function normalizeMiniMaxPrompt(prompt, refCount) {
  if (typeof prompt !== 'string' || !prompt || !Number.isInteger(refCount) || refCount <= 0) {
    return prompt || '';
  }

  let out = prompt.replace(/\bImages\s+(\d+(?:\s*(?:,|and|&)\s*\d+)+)/gi, (full, list) => {
    const nums = list.match(/\d+/g)?.map(Number) || [];
    if (!nums.some(n => n >= 1 && n <= refCount)) return full;
    return list.replace(/\d+/g, m => {
      const n = Number(m);
      return n >= 1 && n <= refCount ? `<Picture ${n}>` : m;
    });
  });

  out = out.replace(/(?<!<Picture\s)\bImage\s+(\d+)\b/gi, (full, num) => {
    const n = Number(num);
    return n >= 1 && n <= refCount ? `<Picture ${n}>` : full;
  });

  out = out.replace(/图\s*(\d+)/g, (full, num) => {
    const n = Number(num);
    return n >= 1 && n <= refCount ? `<Picture ${n}>` : full;
  });

  out = out.replace(/(?<![\p{L}\p{N}_])[ẢảAa]nh\s+(\d+)(?!\d)/gu, (full, num) => {
    const n = Number(num);
    return n >= 1 && n <= refCount ? `<Picture ${n}>` : full;
  });

  return out;
}

/**
 * Compute MiniMax H3 Image canvas dimensions aligned to multiples of 32.
 * Returns { width: 0, height: 0 } in auto mode so MiniMaxH3ImageConditioning adapts to <Picture 1>.
 */
export function computeMiniMaxSize(ratio, megapixels = 4) {
  if (!ratio || ratio === 'auto') {
    return { width: 0, height: 0 };
  }
  const match = /^([1-9]\d*):([1-9]\d*)$/.exec(String(ratio).trim());
  if (!match) {
    throw Error('Invalid aspect ratio for MiniMax H3 Image.');
  }
  const rw = Number(match[1]);
  const rh = Number(match[2]);
  const parsedMp = Number(megapixels);
  const mp = Number.isFinite(parsedMp)
    ? Math.min(MAX_MEGAPIXELS, Math.max(MIN_MEGAPIXELS, parsedMp))
    : MIN_MEGAPIXELS;

  const area = mp * 1024 * 1024;
  const scale = Math.sqrt(area / (rw * rh));
  const align = value => Math.max(MIN_SIDE, Math.round((value * scale) / CANVAS_MULTIPLE) * CANVAS_MULTIPLE);
  return { width: align(rw), height: align(rh) };
}

/**
 * Pick sensible default model filenames from ComfyUI /object_info lists.
 */
export function pickDefaultMiniMaxModels({ unets = [], clips = [], vaes = [] } = {}) {
  const pick = (list, patterns, fallbackFirst = true) => {
    for (const re of patterns) {
      const found = list.find(name => re.test(name));
      if (found) return found;
    }
    return fallbackFirst ? (list[0] || '') : '';
  };

  return {
    unet: pick(unets, [/minimax.*h3.*image/i, /minimax/i]),
    clip: pick(clips, [/qwen3vl.*minimax/i, /^(?!.*(?:_pe\b|pe_)).*minimax.*h3/i, /qwen3vl/i]),
    vae: pick(vaes, [/minimax.*h3.*image.*vae/i, /minimax.*vae/i]),
    peClip: pick(clips, [/minimax.*h3.*image.*pe/i, /qwen3\.5/i, /qwen3\.8/i], false),
  };
}

export function buildPePrompt(userPrompt, refCount = 0, ratio = 'auto') {
  const template = refCount > 0 ? PE_EDIT_PROMPT : PE_T2I_PROMPT;
  const selectedRatio = !ratio || ratio === 'auto' ? 'adaptive' : ratio;
  const refsPrefix = refCount > 0
    ? Array.from({ length: refCount }, (_, i) => `<Picture ${i + 1}>`).join(', ') + '\n'
    : '';
  return template
    .replace('{ratio}', selectedRatio)
    .replace('{input text}', refsPrefix + userPrompt);
}

/**
 * Build a ComfyUI API prompt graph for MiniMax H3 Image (0..16 reference images).
 */
export function buildMiniMaxH3Workflow({
  unet,
  clip,
  vae,
  prompt,
  width = 0,
  height = 0,
  imageNames = [],
  seed = 1,
  steps = 6,
  enablePe = false,
  peClip = '',
  ratio = 'auto',
  lora = '',
  loraStrength = 1.0,
  weightDtype = 'default',
}) {
  if (!unet || !clip || !vae) {
    throw Error('MiniMax H3 Image requires UNET, CLIP, and VAE model filenames.');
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
        type: 'minimax',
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
        model: ['1', 0],
        lora_name: lora,
        strength_model: Number(loraStrength),
      },
    };
    modelLink = ['10', 0];
  }

  const condInputs = {
    clip: ['2', 0],
    vae: ['3', 0],
    prompt,
    width,
    height,
  };

  const peImages = {};
  imageNames.forEach((filename, idx) => {
    const nodeId = String(20 + idx);
    const num = idx + 1;
    graph[nodeId] = {
      class_type: 'LoadImage',
      _meta: { title: `PoseWear Image ${num}` },
      inputs: { image: filename },
    };
    condInputs[`images.image_${num}`] = [nodeId, 0];
    peImages[`images.image${num}`] = [nodeId, 0];
  });

  if (enablePe && peClip) {
    graph['30'] = {
      class_type: 'CLIPLoader',
      inputs: {
        clip_name: peClip,
        type: 'minimax',
        device: 'default',
      },
    };
    graph['31'] = {
      class_type: 'PrimitiveStringMultiline',
      inputs: {
        value: PE_SYSTEM_PROMPT,
      },
    };
    graph['32'] = {
      class_type: 'TextGenerateV2',
      inputs: {
        clip: ['30', 0],
        ...peImages,
        system_prompt: ['31', 0],
        prompt: buildPePrompt(prompt, imageNames.length, ratio),
        max_length: 8192,
        sampling_mode: 'on',
        'sampling_mode.temperature': 1.0,
        'sampling_mode.top_k': 20,
        'sampling_mode.top_p': 0.95,
        'sampling_mode.min_p': 0.0,
        'sampling_mode.repetition_penalty': 1.0,
        'sampling_mode.presence_penalty': 0.0,
        'sampling_mode.seed': seed,
        thinking: true,
        use_default_template: true,
        mtp: 'auto',
      },
    };
    graph['33'] = {
      class_type: 'JsonExtractString',
      inputs: {
        json_string: ['32', 0],
        key: 'expanded_caption',
      },
    };
    condInputs.prompt = ['33', 0];
  }

  graph['4'] = {
    class_type: 'MiniMaxH3ImageConditioning',
    _meta: { title: 'PoseWear Prompt' },
    inputs: condInputs,
  };
  graph['5'] = {
    class_type: 'ConditioningZeroOut',
    inputs: {
      conditioning: ['4', 0],
    },
  };
  graph['6'] = {
    class_type: 'KSampler',
    _meta: { title: 'PoseWear Seed' },
    inputs: {
      model: modelLink,
      positive: ['4', 0],
      negative: ['5', 0],
      latent_image: ['4', 1],
      seed,
      steps,
      cfg: 1.0,
      sampler_name: 'euler',
      scheduler: 'simple',
      denoise: 1.0,
    },
  };
  graph['7'] = {
    class_type: 'VAEDecode',
    inputs: {
      samples: ['6', 0],
      vae: ['3', 0],
    },
  };
  graph['8'] = {
    class_type: 'SaveImage',
    _meta: { title: 'PoseWear Output' },
    inputs: {
      filename_prefix: 'PoseWear_MiniMaxH3',
      images: ['7', 0],
    },
  };

  return { graph, outputNodeId: '8' };
}
