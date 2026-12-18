import { readFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { randomUUID, randomInt } from 'node:crypto';
import {
  buildMiniMaxH3Workflow,
  computeMiniMaxSize,
  normalizeMiniMaxPrompt,
  pickDefaultMiniMaxModels,
} from './minimax-h3.mjs';
import {
  buildQwenImage21Workflow,
  pickDefaultQwen21Models,
} from './qwen-image-21.mjs';

const DEFAULT_STATUS_TIMEOUT_MS = 30000;
const DEFAULT_GENERATE_TIMEOUT_MS = 600000;

function parseTimeoutMs(raw) {
  if (raw == null || raw === '') return DEFAULT_GENERATE_TIMEOUT_MS;
  const parsed = Number(raw);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : DEFAULT_GENERATE_TIMEOUT_MS;
}

// This adapter runs in the local preview process. Only its operator chooses the backend and workflow.
export function localEngine(env) {
  const name = env.POSEWEAR_LOCAL_ENGINE || 'comfyui';
  if (name === 'off') return null;
  if (!['comfyui','sd-cpp'].includes(name)) throw Error('POSEWEAR_LOCAL_ENGINE must be comfyui, sd-cpp or off');
  const origin = new URL(env.POSEWEAR_LOCAL_URL || (name === 'comfyui' ? 'http://127.0.0.1:8188' : 'http://127.0.0.1:1234'));
  const allowRemote = env.POSEWEAR_ALLOW_REMOTE_LOCAL_ENGINE === '1';
  const isLoopback = ['127.0.0.1','localhost','[::1]'].includes(origin.hostname);
  if ((!allowRemote && !isLoopback) || !['http:','https:'].includes(origin.protocol) ||
      origin.username || origin.password || origin.pathname !== '/' || origin.search || origin.hash) {
    throw Error(allowRemote ? 'POSEWEAR_LOCAL_URL must be an origin URL without path, query, or credentials' : 'POSEWEAR_LOCAL_URL must be a loopback origin');
  }
  const preset = name === 'comfyui' && !env.POSEWEAR_COMFY_WORKFLOW;
  const workflow = preset ? new URL('../docs/comfyui/img2img-api.json',import.meta.url) : env.POSEWEAR_COMFY_WORKFLOW;
  const comfyPreset = preset
    ? (['minimax-h3', 'qwen-image-2.1'].includes(env.POSEWEAR_COMFY_PRESET) ? env.POSEWEAR_COMFY_PRESET : 'img2img')
    : null;
  const timeoutMs = parseTimeoutMs(env.POSEWEAR_LOCAL_TIMEOUT_MS);
  return { name, origin: origin.origin, workflow, preset, comfyPreset, timeoutMs };
}

async function upstream(engine, path, signal, init = {}) {
  const res = await fetch(engine.origin+path,{...init,signal,redirect:'error'});
  if (!res.ok) throw Error('Local engine HTTP '+res.status+' · '+(await res.text()).slice(0,600));
  return res;
}

function extractChoiceList(nodeInfo, nodeName, fieldName) {
  const node = nodeInfo?.[nodeName];
  const spec = node?.input?.required?.[fieldName] ?? node?.input?.optional?.[fieldName];
  if (!Array.isArray(spec)) return [];
  if (Array.isArray(spec[0]) && spec[0].every(item => typeof item === 'string')) {
    return spec[0];
  }
  if (spec[0] === 'COMBO' && Array.isArray(spec[1]?.options) && spec[1].options.every(item => typeof item === 'string')) {
    return spec[1].options;
  }
  return [];
}

async function fetchOptionalObjectInfo(engine, nodeName, signal) {
  const res = await fetch(`${engine.origin}/object_info/${encodeURIComponent(nodeName)}`, { signal, redirect: 'error' });
  if (res.status === 404) return {};
  if (!res.ok) throw Error('Local engine HTTP ' + res.status + ' · ' + (await res.text()).slice(0, 600));
  return res.json();
}

function promptField(node) {
  if (typeof node.inputs?.text === 'string') return 'text';
  if (typeof node.inputs?.prompt === 'string') return 'prompt';
  return null;
}

function workflowSlots(graph, count) {
  const nodes = Object.entries(graph);
  const prompts = nodes.filter(([,n]) => n._meta?.title === 'PoseWear Prompt').map(([,n]) => n);
  const images = nodes.filter(([,n]) => /^PoseWear Image \d+$/.test(n._meta?.title))
    .map(([,n]) => ({node:n,index:Number(n._meta.title.split(' ').at(-1))})).sort((a,b)=>a.index-b.index);
  const outputs = nodes.filter(([,n])=>n._meta?.title==='PoseWear Output');
  if (!prompts.length || prompts.some(n=>!promptField(n)) || outputs.length!==1)
    throw Error('The workflow needs a text node named PoseWear Prompt and one image output named PoseWear Output.');
  if (images.length!==count || images.some((it,i)=>it.index!==i+1 || it.node.class_type!=='LoadImage'))
    throw Error(`Workflow expects ${images.length} numbered LoadImage reference(s); selection has ${count}.`);
  return {prompts, images, output:outputs[0][0]};
}

async function uploadComfyImages(engine, refs, id, signal) {
  const uploaded = [];
  for (let i = 0; i < refs.length; i++) {
    const upload = new FormData();
    upload.set('image', refs[i], `posewear-${id}-${i + 1}.jpg`);
    const saved = await (await upstream(engine, '/upload/image', signal, { method: 'POST', body: upload })).json();
    if (!saved.name) throw Error('ComfyUI did not return an input filename.');
    uploaded.push([saved.subfolder, saved.name].filter(Boolean).join('/'));
  }
  return uploaded;
}

async function executeComfyGraph(engine, graph, outputNodeId, clientId, signal) {
  const job = await (await upstream(engine, '/prompt', signal, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ prompt: graph, client_id: clientId }),
  })).json();
  if (!job.prompt_id) throw Error('ComfyUI did not accept the workflow.');
  const path = '/history/' + encodeURIComponent(job.prompt_id);
  try {
    for (;;) {
      const record = (await (await upstream(engine, path, signal)).json())[job.prompt_id];
      if (record) {
        if (record.status?.status_str === 'error') {
          throw Error('ComfyUI workflow failed. ' + (record.status.messages?.find(([kind]) => kind === 'execution_error')?.[1]?.exception_message || ''));
        }
        const result = record.outputs?.[outputNodeId]?.images;
        if (result?.length !== 1) throw Error('PoseWear Output must return one image per request.');
        const { filename, subfolder = '', type = 'output' } = result[0];
        return await upstream(engine, '/view?' + new URLSearchParams({ filename, subfolder, type }), signal);
      }
      await delay(500, undefined, { signal });
    }
  } finally {
    // Delete only this pending job. An already executing job may finish on the local engine.
    if (signal.aborted) {
      await upstream(engine, '/queue', AbortSignal.timeout(1500), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ delete: [job.prompt_id] }),
      }).catch(() => {});
    }
  }
}

async function comfyImage(engine, form, signal) {
  const graph = JSON.parse(await readFile(engine.workflow,'utf8'));
  const refs = form.getAll('image[]'), slots = workflowSlots(graph,refs.length);
  if (engine.preset) graph['1'].inputs.ckpt_name = form.get('checkpoint');
  for (const node of slots.prompts) node.inputs[promptField(node)]=form.get('prompt');
  if (form.has('size')) {
    const [width,height]=form.get('size').split('x').map(Number);
    if (engine.preset) {
      // The bundled graph connects LoadImage (2) directly to VAEEncode (5) in Auto mode.
      graph['9'] = {class_type:'ImageScale',inputs:{image:['2',0],upscale_method:'lanczos',width,height,crop:'center'}};
      graph['5'].inputs.pixels = ['9',0];
    } else {
      const sizes=Object.values(graph).filter(n=>n._meta?.title==='PoseWear Size');
      if (!sizes.length) throw Error('Use Auto aspect ratio, or name a width/height node PoseWear Size.');
      for (const node of sizes) Object.assign(node.inputs,{width,height});
    }
  }
  for (const n of Object.values(graph)) if(n._meta?.title==='PoseWear Seed') n.inputs.seed=randomInt(0,2**32);
  const id = randomUUID();
  const uploaded = await uploadComfyImages(engine, refs, id, signal);
  slots.images.forEach(({ node, index }) => {
    node.inputs.image = uploaded[index - 1];
  });
  return executeComfyGraph(engine, graph, slots.output, id, signal);
}

async function comfyMiniMaxImage(engine, form, signal) {
  const id = randomUUID();
  const refs = form.getAll('image[]');
  const imageNames = await uploadComfyImages(engine, refs, id, signal);
  const autoTags = form.get('autoPictureTags') !== '0';
  const rawPrompt = String(form.get('prompt'));
  const prompt = autoTags ? normalizeMiniMaxPrompt(rawPrompt, refs.length) : rawPrompt;
  const ratio = String(form.get('ratio') || 'auto');
  const megapixels = form.has('megapixels') ? Number(form.get('megapixels')) : 4;
  const { width, height } = computeMiniMaxSize(ratio, megapixels);
  const steps = form.has('steps') ? Number(form.get('steps')) : 6;
  const enablePe = form.get('enablePe') === '1';
  const peClip = String(form.get('peClip') || '').trim();
  const lora = String(form.get('lora') || '').trim();
  const loraStrength = form.has('loraStrength') ? Number(form.get('loraStrength')) : 1.0;

  const { graph, outputNodeId } = buildMiniMaxH3Workflow({
    unet: String(form.get('unet')).trim(),
    clip: String(form.get('clip')).trim(),
    vae: String(form.get('vae')).trim(),
    prompt,
    width,
    height,
    imageNames,
    seed: randomInt(0, 2 ** 32),
    steps,
    enablePe,
    peClip,
    ratio,
    lora,
    loraStrength,
  });

  return executeComfyGraph(engine, graph, outputNodeId, id, signal);
}

async function fetchComfyModelLists(engine, signal) {
  const [unetInfo, clipInfo, vaeInfo, loraInfo, textGenInfo] = await Promise.all([
    fetchOptionalObjectInfo(engine, 'UNETLoader', signal),
    fetchOptionalObjectInfo(engine, 'CLIPLoader', signal),
    fetchOptionalObjectInfo(engine, 'VAELoader', signal),
    fetchOptionalObjectInfo(engine, 'LoraLoaderModelOnly', signal),
    fetchOptionalObjectInfo(engine, 'TextGenerateV2', signal),
  ]);
  return {
    unets: extractChoiceList(unetInfo, 'UNETLoader', 'unet_name'),
    clips: extractChoiceList(clipInfo, 'CLIPLoader', 'clip_name'),
    vaes: extractChoiceList(vaeInfo, 'VAELoader', 'vae_name'),
    loras: extractChoiceList(loraInfo, 'LoraLoaderModelOnly', 'lora_name'),
    peSupported: Boolean(textGenInfo?.TextGenerateV2),
  };
}

function validateRequiredModels(form, label) {
  const required = [
    ['unet', `Select a ${label} UNET diffusion model.`],
    ['clip', `Select a ${label} CLIP text encoder.`],
    ['vae', `Select a ${label} VAE model.`],
  ];
  for (const [key, message] of required) {
    const val = form.get(key);
    if (typeof val !== 'string' || !val.trim()) return message;
  }
  if (form.get('enablePe') === '1') {
    const peClip = form.get('peClip');
    if (typeof peClip !== 'string' || !peClip.trim()) {
      return 'Select a Prompt Enhancer (PE) text encoder.';
    }
  }
  if (form.getAll('image[]').length > 16) {
    return `${label} supports up to 16 reference images.`;
  }
  if (form.has('ratio')) {
    const ratio = form.get('ratio');
    if (typeof ratio !== 'string' || (ratio !== 'auto' && !/^[1-9]\d*:[1-9]\d*$/.test(ratio))) {
      return 'Invalid aspect ratio.';
    }
  }
  if (form.has('loraStrength')) {
    const strength = Number(form.get('loraStrength'));
    if (!Number.isFinite(strength) || strength < -5 || strength > 5) return 'Invalid LoRA strength.';
  }
  return null;
}

function validateMiniMaxForm(form) {
  const baseErr = validateRequiredModels(form, 'MiniMax H3 Image');
  if (baseErr) return baseErr;
  if (form.has('steps')) {
    const steps = Number(form.get('steps'));
    if (!Number.isInteger(steps) || steps < 1 || steps > 50) return 'Steps must be an integer between 1 and 50.';
  }
  if (form.has('megapixels')) {
    const mp = Number(form.get('megapixels'));
    if (!Number.isFinite(mp) || mp < 4 || mp > 20) return 'Megapixels must be between 4 and 20.';
  }
  return null;
}

function validateQwen21Form(form) {
  const baseErr = validateRequiredModels(form, 'Qwen-Image 2.1');
  if (baseErr) return baseErr;
  if (form.has('steps')) {
    const steps = Number(form.get('steps'));
    if (!Number.isInteger(steps) || steps < 1 || steps > 100) return 'Steps must be an integer between 1 and 100.';
  }
  if (form.has('cfg')) {
    const cfg = Number(form.get('cfg'));
    if (!Number.isFinite(cfg) || cfg < 0 || cfg > 20) return 'CFG must be between 0 and 20.';
  }
  if (form.has('resolution')) {
    const res = Number(form.get('resolution'));
    if (!Number.isInteger(res) || res < 0 || res > 4096) return 'Resolution must be an integer between 0 and 4096.';
  }
  if (form.has('turboMode') && !['auto', 'on', 'off'].includes(form.get('turboMode'))) {
    return 'Invalid turbo mode.';
  }
  return null;
}

async function comfyQwen21Image(engine, form, signal) {
  const id = randomUUID();
  const refs = form.getAll('image[]');
  const imageNames = await uploadComfyImages(engine, refs, id, signal);
  const { graph, outputNodeId } = buildQwenImage21Workflow({
    unet: String(form.get('unet')).trim(),
    clip: String(form.get('clip')).trim(),
    vae: String(form.get('vae')).trim(),
    prompt: String(form.get('prompt')),
    negativePrompt: String(form.get('negativePrompt') || ''),
    ratio: String(form.get('ratio') || 'auto'),
    resolution: form.has('resolution') ? Number(form.get('resolution')) : 1024,
    imageNames,
    seed: randomInt(0, 2 ** 32),
    steps: form.has('steps') ? Number(form.get('steps')) : 25,
    cfg: form.has('cfg') ? Number(form.get('cfg')) : 1.0,
    turboMode: String(form.get('turboMode') || 'auto'),
    useCache: form.get('useCache') !== '0',
    enablePe: form.get('enablePe') === '1',
    peClip: String(form.get('peClip') || '').trim(),
    lora: String(form.get('lora') || '').trim(),
    loraStrength: form.has('loraStrength') ? Number(form.get('loraStrength')) : 1.0,
  });
  return executeComfyGraph(engine, graph, outputNodeId, id, signal);
}

export async function localRequest(engine,request) {
  if (!engine) return new Response(null,{status:404});
  const url=new URL(request.url);
  if (request.headers.get('x-posewear-local')!=='1' || (request.method==='POST' && request.headers.get('origin')!==url.origin))
    return new Response(null,{status:403});
  const isStatus = url.pathname === '/api/local/status' && request.method === 'GET';
  const timeoutMs = isStatus ? DEFAULT_STATUS_TIMEOUT_MS : (engine.timeoutMs || DEFAULT_GENERATE_TIMEOUT_MS);
  const signal=AbortSignal.any([request.signal,AbortSignal.timeout(timeoutMs)]);
  try {
    if(isStatus) {
      const path=engine.name==='comfyui'?'/system_stats':'/v1/models';
      const status=await (await upstream(engine,path,signal)).json();
      if (engine.name==='comfyui'? !status.system : !Array.isArray(status.data)) throw Error('Unexpected local engine response.');
      const result = {engine:engine.name};
      const requestedPreset = url.searchParams.get('preset');
      if (engine.preset && requestedPreset === 'minimax-h3') {
        const [condInfo, lists] = await Promise.all([
          fetchOptionalObjectInfo(engine, 'MiniMaxH3ImageConditioning', signal),
          fetchComfyModelLists(engine, signal),
        ]);
        return Response.json({
          engine: engine.name,
          preset: 'minimax-h3',
          supported: Boolean(condInfo?.MiniMaxH3ImageConditioning),
          ...lists,
          defaults: pickDefaultMiniMaxModels(lists),
        }, { headers: { 'cache-control': 'no-store' } });
      }
      if (engine.preset && requestedPreset === 'qwen-image-2.1') {
        const [encodeInfo, cacheInfo, lists] = await Promise.all([
          fetchOptionalObjectInfo(engine, 'TextEncodeQwenImage21', signal),
          fetchOptionalObjectInfo(engine, 'QwenImage21Cache', signal),
          fetchComfyModelLists(engine, signal),
        ]);
        return Response.json({
          engine: engine.name,
          preset: 'qwen-image-2.1',
          supported: Boolean(encodeInfo?.TextEncodeQwenImage21),
          cacheSupported: Boolean(cacheInfo?.QwenImage21Cache),
          ...lists,
          defaults: pickDefaultQwen21Models(lists),
        }, { headers: { 'cache-control': 'no-store' } });
      }
      if (engine.preset) {
        const info = await (await upstream(engine,'/object_info/CheckpointLoaderSimple',signal)).json();
        const checkpoints = extractChoiceList(info, 'CheckpointLoaderSimple', 'ckpt_name');
        const rawSpec = info.CheckpointLoaderSimple?.input?.required?.ckpt_name?.[0];
        if (!checkpoints.length && !Array.isArray(rawSpec) && rawSpec !== 'COMBO')
          throw Error('ComfyUI did not return its checkpoint list.');
        result.checkpoints = checkpoints;
      }
      return Response.json(result,{headers:{'cache-control':'no-store'}});
    }
    if (url.pathname!=='/api/local/generate' || request.method!=='POST') return new Response(null,{status:404});
    const form=await request.formData();
    if(!form.get('prompt') || form.getAll('image[]').some(i=>typeof i==='string')) return new Response('Invalid image request',{status:400});
    const comfyPreset = engine.name === 'comfyui' && engine.preset ? form.get('comfyPreset') : null;
    const isMiniMax = comfyPreset === 'minimax-h3';
    const isQwen21 = comfyPreset === 'qwen-image-2.1';
    if (engine.preset) {
      if (isMiniMax) {
        const validationError = validateMiniMaxForm(form);
        if (validationError) return new Response(validationError, { status: 400 });
      } else if (isQwen21) {
        const validationError = validateQwen21Form(form);
        if (validationError) return new Response(validationError, { status: 400 });
      } else {
        const checkpoint = form.get('checkpoint');
        if (typeof checkpoint !== 'string' || !checkpoint.trim()) return new Response('Select a ComfyUI checkpoint.',{status:400});
        if (form.getAll('image[]').length !== 1) return new Response('The ComfyUI preset needs one reference image.',{status:400});
        if (form.has('size') && !/^[1-9]\d*x[1-9]\d*$/.test(form.get('size'))) return new Response('Invalid image size.',{status:400});
      }
    }
    let image;
    if(engine.name==='comfyui') {
      image = isMiniMax ? await comfyMiniMaxImage(engine, form, signal)
        : isQwen21 ? await comfyQwen21Image(engine, form, signal)
        : await comfyImage(engine,form,signal);
    }
    else {
      const imgs=form.getAll('image[]');
      const result=imgs.length ? await upstream(engine,'/v1/images/edits',signal,{method:'POST',body:form}) :
        await upstream(engine,'/v1/images/generations',signal,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(Object.fromEntries(form))});
      const data=(await result.json()).data?.[0]?.b64_json;
      if(!data) throw Error('sd-server did not return image data.');
      image=new Response(Buffer.from(data,'base64'),{headers:{'content-type':'image/png'}});
    }
    const contentType=image.headers.get('content-type')||'';
    if(!contentType.startsWith('image/')) throw Error('The local engine did not return an image.');
    return new Response(image.body,{headers:{'content-type':contentType,'cache-control':'no-store'}});
  } catch(e) {
    if (['ECONNREFUSED','ECONNRESET','UND_ERR_SOCKET'].includes(e.cause?.code)) {
      const name = engine.name === 'comfyui' ? 'ComfyUI' : 'sd-server';
      return new Response(`Start ${name} at ${engine.origin}, then reconnect.`,{status:503,headers:{'cache-control':'no-store'}});
    }
    return new Response(e.message,{status:502,headers:{'cache-control':'no-store'}});
  }
}
