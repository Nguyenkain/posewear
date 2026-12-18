import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { localEngine, localRequest } from '../scripts/local-engine.mjs';
import {
  QWEN21_TURBO_SIGMAS,
  computeQwen21Size,
  pickDefaultQwen21Models,
  shouldUseTurboSchedule,
} from '../scripts/qwen-image-21.mjs';

const bytes = await readFile(new URL('./fixtures/mk1.png', import.meta.url));

// 1. Unit tests for sizing, defaults, and turbo detection
assert.deepEqual(computeQwen21Size('auto', 1024), { width: 1024, height: 1024 });
assert.deepEqual(computeQwen21Size('auto', 2048), { width: 2048, height: 2048 });
for (const ratio of ['3:4', '4:3', '9:16', '16:9', '2:3']) {
  for (const res of [1024, 1536, 2048]) {
    const { width, height } = computeQwen21Size(ratio, res);
    assert.equal(width % 32, 0, `${ratio}@${res} width ${width} not multiple of 32`);
    assert.equal(height % 32, 0, `${ratio}@${res} height ${height} not multiple of 32`);
    assert.ok(width >= 512 && height >= 512);
  }
}

assert.deepEqual(
  pickDefaultQwen21Models({
    unets: ['qwen-image-2.1-UC-int8_convrot.safetensors', 'qwen_image_2.1_turbo_int8_convrot.safetensors'],
    clips: ['qwen3.5_9b_uncensored_int8_convrot.safetensors', 'qwen3vl_8b_int8_convrot.safetensors'],
    vaes: ['minimax_vae.safetensors', 'QwenEdit\\qwen_image_2.1_vae_bf16.safetensors'],
  }),
  {
    unet: 'qwen_image_2.1_turbo_int8_convrot.safetensors',
    clip: 'qwen3vl_8b_int8_convrot.safetensors',
    vae: 'QwenEdit\\qwen_image_2.1_vae_bf16.safetensors',
    peClip: 'qwen3.5_9b_uncensored_int8_convrot.safetensors',
  }
);

assert.equal(shouldUseTurboSchedule('auto', 'qwen_image_2.1_turbo_int8_convrot.safetensors'), true);
assert.equal(shouldUseTurboSchedule('auto', 'qwen-image-2.1-UC-int8_convrot.safetensors'), false);
assert.equal(shouldUseTurboSchedule('on', 'qwen-image-2.1-UC-int8_convrot.safetensors'), true);
assert.equal(shouldUseTurboSchedule('off', 'qwen_image_2.1_turbo_int8_convrot.safetensors'), false);
console.log('PASS Qwen-Image 2.1 sizing, default model picking, and turbo detection');

// 2. Mock ComfyUI integration tests
let hasQwen21Node = true;
let hasCacheNode = true;
let hasTextGenNode = true;
let submittedGraph = null;
let uploadCount = 0;

const unetList = ['qwen-image-2.1-UC-int8_convrot.safetensors', 'qwen_image_2.1_turbo_int8_convrot.safetensors'];
const clipList = ['qwen3vl_8b_int8_convrot.safetensors', 'qwen3.5_9b_uncensored_int8_convrot.safetensors'];
const vaeList = ['QwenEdit\\qwen_image_2.1_vae_bf16.safetensors'];
const loraList = ['Qwen-Image-Edit-2511-Lightning-8steps-V1.0-fp32.safetensors'];

const server = http.createServer(async (req, res) => {
  const json = value => res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(value));
  const url = new URL(req.url, 'http://' + req.headers.host);
  if (url.pathname === '/system_stats') return json({ system: { os: 'fixture' } });
  if (url.pathname === '/object_info/TextEncodeQwenImage21') {
    return hasQwen21Node ? json({ TextEncodeQwenImage21: { input: { required: {} } } }) : res.writeHead(404).end();
  }
  if (url.pathname === '/object_info/QwenImage21Cache') {
    return hasCacheNode ? json({ QwenImage21Cache: { input: { required: {} } } }) : res.writeHead(404).end();
  }
  if (url.pathname === '/object_info/TextGenerateV2') {
    return hasTextGenNode ? json({ TextGenerateV2: { input: { required: {} } } }) : res.writeHead(404).end();
  }
  if (url.pathname === '/object_info/UNETLoader') {
    return json({ UNETLoader: { input: { required: { unet_name: [unetList, {}] } } } });
  }
  if (url.pathname === '/object_info/CLIPLoader') {
    return json({ CLIPLoader: { input: { required: { clip_name: [clipList, {}] } } } });
  }
  if (url.pathname === '/object_info/VAELoader') {
    return json({ VAELoader: { input: { required: { vae_name: [vaeList, {}] } } } });
  }
  if (url.pathname === '/object_info/LoraLoaderModelOnly') {
    return json({ LoraLoaderModelOnly: { input: { required: { lora_name: [loraList, {}] } } } });
  }
  if (url.pathname === '/upload/image') {
    await new Response(Readable.toWeb(req), { headers: req.headers }).formData();
    uploadCount++;
    return json({ name: `q21_${uploadCount}.jpg`, subfolder: 'posewear' });
  }
  if (url.pathname === '/prompt') {
    const body = await new Response(Readable.toWeb(req)).json();
    submittedGraph = body.prompt;
    const outputId = Object.entries(submittedGraph).find(([, n]) => n._meta?.title === 'PoseWear Output')?.[0] || '8';
    return json({ prompt_id: 'q21-job-' + outputId });
  }
  if (url.pathname.startsWith('/history/q21-job-')) {
    const id = url.pathname.slice('/history/'.length);
    const outNode = id.slice('q21-job-'.length);
    return json({ [id]: { outputs: { [outNode]: { images: [{ filename: 'q21.png', type: 'output' }] } } } });
  }
  if (url.pathname.startsWith('/view')) {
    return res.writeHead(200, { 'content-type': 'image/png' }).end(bytes);
  }
  res.writeHead(404).end();
});

await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const origin = 'http://127.0.0.1:' + server.address().port;
const preview = 'http://127.0.0.1:8787';

function buildForm(fields, refs = 0) {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) {
    if (v !== undefined) form.set(k, v);
  }
  for (let i = 0; i < refs; i++) {
    form.append('image[]', new Blob([bytes], { type: 'image/png' }), `ref-${i + 1}.png`);
  }
  return form;
}

const postQwen21 = (engine, fields, refs = 0) => localRequest(
  engine,
  new Request(preview + '/api/local/generate', {
    method: 'POST',
    headers: { origin: preview, 'x-posewear-local': '1' },
    body: buildForm(fields, refs),
  })
);

const getStatus = (engine, query = '') => localRequest(
  engine,
  new Request(preview + '/api/local/status' + query, {
    method: 'GET',
    headers: { 'x-posewear-local': '1' },
  })
);

try {
  const engine = localEngine({ POSEWEAR_LOCAL_URL: origin, POSEWEAR_COMFY_PRESET: 'qwen-image-2.1' });
  assert.equal(engine.preset, true);
  assert.equal(engine.comfyPreset, 'qwen-image-2.1');

  const status = await (await getStatus(engine, '?preset=qwen-image-2.1')).json();
  assert.equal(status.supported, true);
  assert.equal(status.cacheSupported, true);
  assert.equal(status.peSupported, true);
  assert.equal(status.defaults.unet, unetList[1]);
  assert.equal(status.defaults.clip, clipList[0]);
  assert.equal(status.defaults.vae, vaeList[0]);
  assert.equal(status.defaults.peClip, clipList[1]);

  hasQwen21Node = false;
  const unsupported = await (await getStatus(engine, '?preset=qwen-image-2.1')).json();
  assert.equal(unsupported.supported, false);
  hasQwen21Node = true;

  const baseFields = {
    comfyPreset: 'qwen-image-2.1',
    prompt: 'Studio fashion portrait',
    unet: unetList[0],
    clip: clipList[0],
    vae: vaeList[0],
  };

  // Validation 400 checks
  assert.equal((await postQwen21(engine, { ...baseFields, unet: '' }, 0)).status, 400);
  assert.equal((await postQwen21(engine, { ...baseFields, enablePe: '1', peClip: '' }, 0)).status, 400);
  assert.equal((await postQwen21(engine, { ...baseFields, turboMode: 'bad' }, 0)).status, 400);
  assert.equal((await postQwen21(engine, baseFields, 17)).status, 400);

  // 0-ref T2I with Base/UC model -> KSampler + EmptyLatentImage + QwenImage21Cache
  uploadCount = 0;
  const resT2I = await postQwen21(engine, {
    ...baseFields,
    ratio: '3:4',
    resolution: '2048',
    steps: '25',
    cfg: '1',
  }, 0);
  assert.equal(resT2I.status, 200);
  assert.equal(uploadCount, 0);
  assert.equal(submittedGraph['2'].inputs.type, 'qwen_image');
  assert.equal(submittedGraph['11'].class_type, 'QwenImage21Cache');
  assert.equal(submittedGraph['4'].class_type, 'TextEncodeQwenImage21');
  assert.equal(submittedGraph['4'].inputs.resolution, 2048);
  assert.equal(submittedGraph['4'].inputs['images.image_1'], undefined);
  assert.equal(submittedGraph['5'].class_type, 'EmptyLatentImage');
  assert.deepEqual(submittedGraph['6'].inputs.latent_image, ['5', 0]);
  assert.equal(submittedGraph['6'].class_type, 'KSampler');
  assert.equal(submittedGraph['6'].inputs.steps, 25);

  // 2-ref auto-latent with Turbo model -> ManualSigmas + SamplerCustomAdvanced + LoRA + PE
  uploadCount = 0;
  const resTurbo = await postQwen21(engine, {
    ...baseFields,
    unet: unetList[1],
    prompt: 'Replace coat on person in Image 1 using Image 2',
    ratio: 'auto',
    resolution: '1024',
    turboMode: 'auto',
    useCache: '1',
    enablePe: '1',
    peClip: clipList[1],
    lora: loraList[0],
    loraStrength: '0.9',
  }, 2);
  assert.equal(resTurbo.status, 200);
  assert.equal(uploadCount, 2);
  assert.equal(submittedGraph['10'].class_type, 'LoraLoaderModelOnly');
  assert.equal(submittedGraph['10'].inputs.strength_model, 0.9);
  assert.deepEqual(submittedGraph['11'].inputs.model, ['10', 0]);
  assert.equal(submittedGraph['31'].class_type, 'PrimitiveStringMultiline');
  assert.equal(submittedGraph['32'].class_type, 'TextGenerateV2');
  assert.deepEqual(submittedGraph['32'].inputs['images.image1'], ['20', 0]);
  assert.deepEqual(submittedGraph['32'].inputs['images.image2'], ['21', 0]);
  assert.deepEqual(submittedGraph['4'].inputs.prompt, ['32', 0]);
  assert.deepEqual(submittedGraph['4'].inputs['images.image_1'], ['20', 0]);
  assert.deepEqual(submittedGraph['4'].inputs['images.image_2'], ['21', 0]);
  assert.equal(submittedGraph['5'], undefined, 'auto ratio with refs should use native TextEncodeQwenImage21 latent');
  assert.equal(submittedGraph['62'].class_type, 'ManualSigmas');
  assert.equal(submittedGraph['62'].inputs.sigmas, QWEN21_TURBO_SIGMAS);
  assert.equal(submittedGraph['64'].class_type, 'SamplerCustomAdvanced');
  assert.deepEqual(submittedGraph['64'].inputs.latent_image, ['4', 2]);

  // Static API template check
  const staticEngine = localEngine({
    POSEWEAR_LOCAL_ENGINE: 'comfyui',
    POSEWEAR_LOCAL_URL: origin,
    POSEWEAR_COMFY_WORKFLOW: new URL('../docs/comfyui/qwen-image-2.1-api.json', import.meta.url),
  });
  const resStatic = await postQwen21(staticEngine, { prompt: 'Static Qwen21 test' }, 3);
  assert.equal(resStatic.status, 200);
  assert.equal(submittedGraph['8'].inputs.prompt, 'Static Qwen21 test');

  console.log('PASS Qwen-Image 2.1 ComfyUI status, Base/Turbo 0/2-ref graphs, Cache, LoRA, PE, validation, and static template');
} finally {
  server.closeAllConnections();
  await new Promise(resolve => server.close(resolve));
}
