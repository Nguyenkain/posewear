import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { localEngine, localRequest } from '../scripts/local-engine.mjs';
import { computeMiniMaxSize, normalizeMiniMaxPrompt, pickDefaultMiniMaxModels } from '../scripts/minimax-h3.mjs';

const bytes = await readFile(new URL('./fixtures/mk1.png', import.meta.url));

// 1. Unit tests for prompt normalization
assert.equal(normalizeMiniMaxPrompt('Use Image 1 and Image 2', 0), 'Use Image 1 and Image 2');
assert.equal(
  normalizeMiniMaxPrompt('Use Image 1 for person and Images 2 and 3 for outfit and pose. Keep Image 9 untouched.', 3),
  'Use <Picture 1> for person and <Picture 2> and <Picture 3> for outfit and pose. Keep Image 9 untouched.'
);
assert.equal(
  normalizeMiniMaxPrompt('用图 1 和图2、图 3 来生成，保留 <Picture 1> 不重复', 3),
  '用<Picture 1> 和<Picture 2>、<Picture 3> 来生成，保留 <Picture 1> 不重复'
);
assert.equal(
  normalizeMiniMaxPrompt('Dùng Ảnh 1 và ảnh 2 để phối trang phục', 2),
  'Dùng <Picture 1> và <Picture 2> để phối trang phục'
);

// 2. Unit tests for size calculation
assert.deepEqual(computeMiniMaxSize('auto', 4), { width: 0, height: 0 });
assert.deepEqual(computeMiniMaxSize('1:1', 4), { width: 2048, height: 2048 });
assert.deepEqual(computeMiniMaxSize('1:1', 16), { width: 4096, height: 4096 });
for (const ratio of ['3:4', '4:3', '9:16', '16:9', '2:3']) {
  for (const mp of [4, 8, 16]) {
    const { width, height } = computeMiniMaxSize(ratio, mp);
    assert.equal(width % 32, 0, `${ratio}@${mp} width ${width} not multiple of 32`);
    assert.equal(height % 32, 0, `${ratio}@${mp} height ${height} not multiple of 32`);
    assert.ok(width >= 512 && height >= 512);
  }
}

// 3. Unit tests for model defaults
assert.deepEqual(
  pickDefaultMiniMaxModels({
    unets: ['flux.safetensors', 'minimax_h3_image_pruned_int8_convrot.safetensors'],
    clips: ['qwen3.5_9b_w4a8_gptq.safetensors', 'qwen3vl_32b_minimax_h3_int8_convrot.safetensors'],
    vaes: ['ae.safetensors', 'minimax_h3_image_vae_fp16.safetensors'],
  }),
  {
    unet: 'minimax_h3_image_pruned_int8_convrot.safetensors',
    clip: 'qwen3vl_32b_minimax_h3_int8_convrot.safetensors',
    vae: 'minimax_h3_image_vae_fp16.safetensors',
    peClip: 'qwen3.5_9b_w4a8_gptq.safetensors',
  }
);
console.log('PASS MiniMax H3 prompt normalization, sizing, and default model picking');

// 4. Mock ComfyUI server integration tests
let hasMiniMaxNode = true;
let hasTextGenNode = true;
let useV3Combo = false;
let submittedGraph = null;
let uploadCount = 0;

const unetList = ['flux_dev.safetensors', 'minimax_h3_image_pruned_int8_convrot.safetensors'];
const clipList = ['qwen3vl_32b_minimax_h3_int8_convrot.safetensors', 'qwen3.5_9b_w4a8_gptq.safetensors'];
const vaeList = ['minimax_h3_image_vae_fp16.safetensors'];
const loraList = ['h3_image_character_swap_v1.safetensors'];

const server = http.createServer(async (req, res) => {
  const json = value => res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(value));
  const url = new URL(req.url, 'http://' + req.headers.host);
  if (url.pathname === '/system_stats') return json({ system: { os: 'fixture' } });
  if (url.pathname === '/object_info/MiniMaxH3ImageConditioning') {
    return hasMiniMaxNode ? json({ MiniMaxH3ImageConditioning: { input: { required: {} } } }) : res.writeHead(404).end();
  }
  if (url.pathname === '/object_info/TextGenerateV2') {
    return hasTextGenNode ? json({ TextGenerateV2: { input: { required: {} } } }) : res.writeHead(404).end();
  }
  if (url.pathname === '/object_info/UNETLoader') {
    return json({ UNETLoader: { input: { required: { unet_name: useV3Combo ? ['COMBO', { options: unetList }] : [unetList, {}] } } } });
  }
  if (url.pathname === '/object_info/CLIPLoader') {
    return json({ CLIPLoader: { input: { required: { clip_name: useV3Combo ? ['COMBO', { options: clipList }] : [clipList, {}] } } } });
  }
  if (url.pathname === '/object_info/VAELoader') {
    return json({ VAELoader: { input: { required: { vae_name: useV3Combo ? ['COMBO', { options: vaeList }] : [vaeList, {}] } } } });
  }
  if (url.pathname === '/object_info/LoraLoaderModelOnly') {
    return json({ LoraLoaderModelOnly: { input: { required: { lora_name: useV3Combo ? ['COMBO', { options: loraList }] : [loraList, {}] } } } });
  }
  if (url.pathname === '/upload/image') {
    const form = await new Response(Readable.toWeb(req), { headers: req.headers }).formData();
    assert.deepEqual(Buffer.from(await form.get('image').arrayBuffer()), bytes);
    uploadCount++;
    return json({ name: `ref_${uploadCount}.jpg`, subfolder: 'posewear' });
  }
  if (url.pathname === '/prompt') {
    const body = await new Response(Readable.toWeb(req)).json();
    submittedGraph = body.prompt;
    const outputId = Object.entries(submittedGraph).find(([, n]) => n._meta?.title === 'PoseWear Output')?.[0] || '8';
    return json({ prompt_id: 'mm-job-' + outputId });
  }
  if (url.pathname.startsWith('/history/mm-job-')) {
    const id = url.pathname.slice('/history/'.length);
    const outNode = id.slice('mm-job-'.length);
    return json({ [id]: { outputs: { [outNode]: { images: [{ filename: 'mm.png', type: 'output' }] } } } });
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

const postMiniMax = (engine, fields, refs = 0) => localRequest(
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
  // Remote URL flag validation
  assert.throws(() => localEngine({ POSEWEAR_LOCAL_URL: 'http://192.168.1.50:8188' }), /loopback/);
  const remoteEngine = localEngine({
    POSEWEAR_LOCAL_URL: 'http://192.168.1.50:8188',
    POSEWEAR_ALLOW_REMOTE_LOCAL_ENGINE: '1',
    POSEWEAR_COMFY_PRESET: 'minimax-h3',
  });
  assert.equal(remoteEngine.origin, 'http://192.168.1.50:8188');
  assert.equal(remoteEngine.comfyPreset, 'minimax-h3');

  const engine = localEngine({ POSEWEAR_LOCAL_URL: origin, POSEWEAR_COMFY_PRESET: 'minimax-h3' });
  assert.equal(engine.preset, true);
  assert.equal(engine.comfyPreset, 'minimax-h3');
  assert.equal(engine.timeoutMs, 600000);

  // V1 /object_info status discovery
  const s1 = await (await getStatus(engine, '?preset=minimax-h3')).json();
  assert.equal(s1.supported, true);
  assert.equal(s1.peSupported, true);
  assert.deepEqual(s1.unets, unetList);
  assert.deepEqual(s1.clips, clipList);
  assert.deepEqual(s1.vaes, vaeList);
  assert.deepEqual(s1.loras, loraList);
  assert.equal(s1.defaults.unet, unetList[1]);
  assert.equal(s1.defaults.clip, clipList[0]);
  assert.equal(s1.defaults.vae, vaeList[0]);
  assert.equal(s1.defaults.peClip, clipList[1]);

  // V3 COMBO format + missing MiniMax node detection
  useV3Combo = true;
  hasMiniMaxNode = false;
  hasTextGenNode = false;
  const s2 = await (await getStatus(engine, '?preset=minimax-h3')).json();
  assert.equal(s2.supported, false);
  assert.equal(s2.peSupported, false);
  assert.deepEqual(s2.unets, unetList);
  assert.deepEqual(s2.loras, loraList);

  hasMiniMaxNode = true;
  hasTextGenNode = true;
  useV3Combo = false;

  // Validation errors -> 400
  const baseFields = {
    comfyPreset: 'minimax-h3',
    prompt: 'Image 1 wearing Image 2 in Image 3 pose',
    unet: unetList[1],
    clip: clipList[0],
    vae: vaeList[0],
  };
  assert.equal((await postMiniMax(engine, { ...baseFields, unet: '' }, 1)).status, 400);
  assert.equal((await postMiniMax(engine, { ...baseFields, clip: '' }, 1)).status, 400);
  assert.equal((await postMiniMax(engine, { ...baseFields, vae: '' }, 1)).status, 400);
  assert.equal((await postMiniMax(engine, { ...baseFields, enablePe: '1', peClip: '' }, 1)).status, 400);
  assert.equal((await postMiniMax(engine, baseFields, 17)).status, 400);

  // 0-ref T2I at 16MP 16:9
  uploadCount = 0;
  const resT2I = await postMiniMax(engine, {
    ...baseFields,
    prompt: 'Editorial portrait in warm studio light',
    ratio: '16:9',
    megapixels: '16',
    steps: '8',
  }, 0);
  assert.equal(resT2I.status, 200);
  assert.equal(uploadCount, 0);
  assert.equal(submittedGraph['4'].class_type, 'MiniMaxH3ImageConditioning');
  assert.equal(submittedGraph['4'].inputs['images.image_1'], undefined);
  const expected16x9 = computeMiniMaxSize('16:9', 16);
  assert.equal(submittedGraph['4'].inputs.width, expected16x9.width);
  assert.equal(submittedGraph['4'].inputs.height, expected16x9.height);
  assert.equal(submittedGraph['6'].inputs.steps, 8);
  assert.equal(submittedGraph['6'].inputs.cfg, 1.0);
  assert.equal(submittedGraph['6'].inputs.sampler_name, 'euler');
  assert.equal(submittedGraph['6'].inputs.scheduler, 'simple');

  // 1-ref edit in Auto mode
  uploadCount = 0;
  const res1Ref = await postMiniMax(engine, {
    ...baseFields,
    prompt: 'Replace jacket in Image 1 with red trench coat',
    ratio: 'auto',
    megapixels: '4',
  }, 1);
  assert.equal(res1Ref.status, 200);
  assert.equal(uploadCount, 1);
  assert.equal(submittedGraph['4'].inputs.width, 0);
  assert.equal(submittedGraph['4'].inputs.height, 0);
  assert.deepEqual(submittedGraph['4'].inputs['images.image_1'], ['20', 0]);
  assert.equal(submittedGraph['4'].inputs.prompt, 'Replace jacket in <Picture 1> with red trench coat');

  // 3-ref multi-ref with PE + LoRA
  uploadCount = 0;
  const res3Ref = await postMiniMax(engine, {
    ...baseFields,
    prompt: 'Person Image 1 wearing Image 2 in Image 3 pose',
    ratio: '3:4',
    megapixels: '4',
    enablePe: '1',
    peClip: clipList[1],
    lora: loraList[0],
    loraStrength: '0.85',
  }, 3);
  assert.equal(res3Ref.status, 200);
  assert.equal(uploadCount, 3);
  assert.equal(submittedGraph['10'].class_type, 'LoraLoaderModelOnly');
  assert.equal(submittedGraph['10'].inputs.lora_name, loraList[0]);
  assert.equal(submittedGraph['10'].inputs.strength_model, 0.85);
  assert.deepEqual(submittedGraph['6'].inputs.model, ['10', 0]);
  assert.deepEqual(submittedGraph['4'].inputs['images.image_1'], ['20', 0]);
  assert.deepEqual(submittedGraph['4'].inputs['images.image_2'], ['21', 0]);
  assert.deepEqual(submittedGraph['4'].inputs['images.image_3'], ['22', 0]);
  assert.equal(submittedGraph['31'].class_type, 'PrimitiveStringMultiline');
  assert.equal(submittedGraph['32'].class_type, 'TextGenerateV2');
  assert.deepEqual(submittedGraph['32'].inputs.system_prompt, ['31', 0]);
  assert.deepEqual(submittedGraph['32'].inputs['images.image1'], ['20', 0]);
  assert.deepEqual(submittedGraph['32'].inputs['images.image3'], ['22', 0]);
  assert.ok(submittedGraph['32'].inputs.prompt.includes('Person <Picture 1> wearing <Picture 2> in <Picture 3> pose'));
  assert.equal(submittedGraph['33'].class_type, 'JsonExtractString');
  assert.deepEqual(submittedGraph['4'].inputs.prompt, ['33', 0]);

  // Bundled static template check
  const staticEngine = localEngine({
    POSEWEAR_LOCAL_ENGINE: 'comfyui',
    POSEWEAR_LOCAL_URL: origin,
    POSEWEAR_COMFY_WORKFLOW: new URL('../docs/comfyui/minimax-h3-image-api.json', import.meta.url),
  });
  const resStatic = await postMiniMax(staticEngine, { prompt: 'Static 3-ref test' }, 3);
  assert.equal(resStatic.status, 200);
  assert.equal(submittedGraph['7'].inputs.prompt, 'Static 3-ref test');

  console.log('PASS MiniMax H3 ComfyUI status, 0/1/3-ref graphs, PE, LoRA, validation, and static template');
} finally {
  server.closeAllConnections();
  await new Promise(resolve => server.close(resolve));
}
