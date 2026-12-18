import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import http from 'node:http';
import { createInterface } from 'node:readline';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { catalogNames } from '../scripts/catalog-source.mjs';

const personImg = fileURLToPath(new URL('./fixtures/person.png', import.meta.url));
const garmentImg = fileURLToPath(new URL('./fixtures/mk2.png', import.meta.url));
const outputBytes = await readFile(new URL('./fixtures/mk1.png', import.meta.url));
const previewScript = fileURLToPath(new URL('../scripts/preview.mjs', import.meta.url));

const unets = ['other.safetensors', 'minimax_h3_image_pruned_int8_convrot.safetensors'];
const clips = ['qwen3vl_32b_minimax_h3_int8_convrot.safetensors', 'qwen3.5_9b_w4a8_gptq.safetensors'];
const vaes = ['minimax_h3_image_vae_fp16.safetensors'];
const loras = ['h3_image_character_swap_v1.safetensors'];

let submittedGraph = null;
let uploadCount = 0;

const upstream = http.createServer(async (req, res) => {
  const json = value => res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(value));
  const url = new URL(req.url, 'http://' + req.headers.host);
  const imageURL = url.origin + '/sample.png';
  const route = url.pathname;
  if (route === '/') return res.end('<script src="/app.js"></script>');
  if (route === '/app.js') return res.end(JSON.stringify(catalogNames.map(n => n + '.json')));
  if (route.endsWith('.json')) {
    const item = {
      id: 'fixture', cat: '春季', ti: '蓝色外套', zh: '蓝色外套', en: 'blue coat',
      line: '单人', lineEn: 'solo', t: imageURL, m: imageURL, i: imageURL, o: imageURL,
    };
    item.angles = route === '/poses.json' ? [{ ...item, zh: '正面', en: 'front' }] : undefined;
    return json([item]);
  }
  if (route === '/sample.png') {
    return res.writeHead(200, { 'content-type': 'image/png', 'access-control-allow-origin': '*' }).end(outputBytes);
  }
  if (route === '/system_stats') return json({ system: { os: 'fixture' } });
  if (route === '/object_info/MiniMaxH3ImageConditioning') {
    return json({ MiniMaxH3ImageConditioning: { input: { required: {} } } });
  }
  if (route === '/object_info/TextGenerateV2') {
    return json({ TextGenerateV2: { input: { required: {} } } });
  }
  if (route === '/object_info/UNETLoader') {
    return json({ UNETLoader: { input: { required: { unet_name: [unets, {}] } } } });
  }
  if (route === '/object_info/CLIPLoader') {
    return json({ CLIPLoader: { input: { required: { clip_name: [clips, {}] } } } });
  }
  if (route === '/object_info/VAELoader') {
    return json({ VAELoader: { input: { required: { vae_name: [vaes, {}] } } } });
  }
  if (route === '/object_info/LoraLoaderModelOnly') {
    return json({ LoraLoaderModelOnly: { input: { required: { lora_name: [loras, {}] } } } });
  }
  if (route === '/upload/image') {
    await new Response(Readable.toWeb(req), { headers: req.headers }).formData();
    uploadCount++;
    return json({ name: `upload-${uploadCount}.jpg`, subfolder: 'pw' });
  }
  if (route === '/prompt') {
    const body = await new Response(Readable.toWeb(req)).json();
    submittedGraph = body.prompt;
    return json({ prompt_id: 'mm-e2e-job' });
  }
  if (route === '/history/mm-e2e-job') {
    const outputId = Object.entries(submittedGraph).find(([, n]) => n._meta?.title === 'PoseWear Output')?.[0] || '8';
    return json({ 'mm-e2e-job': { outputs: { [outputId]: { images: [{ filename: 'mm-out.png', type: 'output' }] } } } });
  }
  if (route === '/view') return res.writeHead(200, { 'content-type': 'image/png' }).end(outputBytes);
  res.writeHead(404).end();
});

upstream.listen(0, '127.0.0.1');
await once(upstream, 'listening');
const origin = 'http://127.0.0.1:' + upstream.address().port;

const env = {
  ...process.env,
  PORT: '0',
  POSEWEAR_CATALOG_URL: origin,
  POSEWEAR_LOCAL_URL: origin,
};
delete env.POSEWEAR_LOCAL_ENGINE;
delete env.POSEWEAR_COMFY_WORKFLOW;
delete env.POSEWEAR_COMFY_PRESET;

const preview = spawn(process.execPath, [previewScript, '--preset=minimax-h3'], {
  stdio: ['ignore', 'pipe', 'inherit'],
  env,
});

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
const context = await browser.newContext({ serviceWorkers: 'block', reducedMotion: 'reduce', locale: 'zh-CN' });

try {
  const lines = createInterface({ input: preview.stdout });
  const { value } = await lines[Symbol.asyncIterator]().next();
  const url = value?.match(/http:\/\/127\.0\.0\.1:\d+\//)?.[0];
  assert.ok(url, 'local preview with --preset=minimax-h3 started');

  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('https://**', route => route.abort());
  await page.goto(url + '#studio');

  await page.locator('#wbCfg').click();
  assert.equal(await page.locator('[name=prov]:checked').inputValue(), 'local');
  assert.equal(await page.locator('#cfComfyMode').inputValue(), 'minimax-h3');
  assert.ok(await page.locator('#cfMiniMaxW').isVisible());
  assert.ok(await page.locator('#cfCheckpointW').isHidden());

  // Auto-connected on startup / open: models and LoRAs populate before clicking Test Connection
  await page.locator(`#cfMmUnet option[value="${unets[1]}"]`).waitFor({ state: 'attached' });
  await page.locator(`#cfMmLora option[value="${loras[0]}"]`).waitFor({ state: 'attached' });
  assert.equal(await page.locator('#cfMmUnet').inputValue(), unets[1]);
  assert.equal(await page.locator('#cfMmClip').inputValue(), clips[0]);
  assert.equal(await page.locator('#cfMmVae').inputValue(), vaes[0]);

  await page.locator('#cfMmAdv summary').click();
  await page.locator('#cfMmLora').selectOption(loras[0]);
  assert.ok(await page.locator('#cfMmLoraStrW').isVisible());

  const [statusReply] = await Promise.all([
    page.waitForResponse(r => r.url().includes('/api/local/status?preset=minimax-h3')),
    page.locator('#cfTest').click(),
  ]);
  assert.ok(statusReply.ok());
  await page.locator('#cfMsg.good').waitFor();
  assert.equal(await page.locator('#cfMmLora').inputValue(), loras[0]);

  await page.locator('#cfMmMp').selectOption('4');
  await page.locator('#cfMmPe').check();
  assert.ok(await page.locator('#cfMmPeClipW').isVisible());
  assert.equal(await page.locator('#cfMmPeClip').inputValue(), clips[1]);

  await page.locator('#cfSave').click();
  assert.ok(await page.locator('#cfg').isHidden());

  await page.locator('[data-mode=gen]').click();
  await page.locator('#wbFile').setInputFiles(personImg);
  await page.locator('#wbPersons .pp').first().waitFor();
  await page.locator('#wbGFile').setInputFiles(garmentImg);
  await page.locator('#wbG .pick').waitFor();

  await page.locator('details.adv summary').click();
  await page.locator('#wbNeutral').uncheck();
  await page.locator('#wbPrompt').fill('Dress the person in Image 1 with the outfit from Image 2.');
  await page.locator('#wbGo').click();

  await page.locator('#wbAfter[src^=blob]').waitFor();

  assert.equal(uploadCount, 2);
  assert.equal(submittedGraph['4'].class_type, 'MiniMaxH3ImageConditioning');
  assert.deepEqual(submittedGraph['4'].inputs['images.image_1'], ['20', 0]);
  assert.deepEqual(submittedGraph['4'].inputs['images.image_2'], ['21', 0]);
  assert.equal(submittedGraph['32'].class_type, 'TextGenerateV2');
  assert.deepEqual(submittedGraph['32'].inputs['images.image1'], ['20', 0]);
  assert.deepEqual(submittedGraph['32'].inputs['images.image2'], ['21', 0]);
  assert.ok(submittedGraph['32'].inputs.prompt.includes('Dress the person in <Picture 1> with the outfit from <Picture 2>.'));
  assert.equal(submittedGraph['6'].inputs.steps, 6);
  assert.equal(submittedGraph['6'].inputs.cfg, 1);
  assert.equal(submittedGraph['6'].inputs.sampler_name, 'euler');
  assert.equal(submittedGraph['6'].inputs.scheduler, 'simple');
  assert.equal(submittedGraph['10'].class_type, 'LoraLoaderModelOnly');
  assert.equal(submittedGraph['10'].inputs.lora_name, loras[0]);

  const [histRec] = await page.evaluate(async () => WB.db.hist());
  assert.equal(histRec.prov, 'local');
  assert.equal(histRec.model, unets[1]);
  assert.deepEqual(errors, []);

  console.log('PASS MiniMax H3 Studio UI browser E2E: discovery, PE toggle, 2-ref generation, and history');
} finally {
  await context.close();
  await browser.close();
  if (preview.exitCode === null && preview.signalCode === null) {
    const stopped = once(preview, 'exit');
    preview.kill();
    await stopped;
  }
  upstream.closeAllConnections();
  await new Promise(resolve => upstream.close(resolve));
}
