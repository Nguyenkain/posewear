# ComfyUI + MiniMax H3 Image (Local) Integration Design

- **Date:** 2026-12-18
- **Repository:** `Nguyenkain/posewear` (forked from `atuizz/posewear`)
- **Status:** Approved

## Intent & Goal

Enable PoseWear's infinite-canvas studio and reference libraries to generate and edit images directly with **ComfyUI** running **MiniMax H3 Image (local open-weight)**, supporting 0 to 16 reference images (person, outfit, pose, hairstyle, expression, scene), dynamic ComfyUI API graph construction, model discovery via `/object_info`, 4MP/8MP/16MP sizing, optional Qwen Prompt Enhancer (`TextGenerateV2`), optional LoRA (`LoraLoaderModelOnly`), and automatic `<Picture N>` reference mapping — while keeping 100% backwards compatibility with PoseWear's existing `SD Checkpoint (img2img)` preset, custom `POSEWEAR_COMFY_WORKFLOW`, and `sd-cpp`.

## Approaches Considered

1. **Approach A — Native MiniMax H3 Image Preset + Studio UI Integration (Chosen):**
   Add a ComfyUI mode selector in Studio settings (`SD Checkpoint (img2img)` vs `MiniMax H3 Image (Local)`), auto-discover `UNETLoader`, `CLIPLoader`, `VAELoader`, `LoraLoaderModelOnly`, and `TextGenerateV2` from ComfyUI, and dynamically build the ComfyUI API prompt graph for 0–16 references. Keeps custom `POSEWEAR_COMFY_WORKFLOW` intact.
2. **Approach B — Static JSON Template + Adapter Tweaks:**
   Minimal changes to `local-engine.mjs` plus a static template JSON. Harder to use day-to-day since changing models, megapixels, or Prompt Enhancer requires editing JSON and restarting the preview server.
3. **Approach C — General ComfyUI Workflow Manager UI:**
   Full browser-side ComfyUI JSON workflow importer/mapper. Too heavy and requires manual slot wiring for new workflows.

## Architecture Summary

- **Workflow Builder (`scripts/minimax-h3.mjs`):**
  - `normalizeMiniMaxPrompt(prompt, refCount)`: Converts PoseWear's `Image N` / `Images 1 and 2` / `图 N` / `Ảnh N` references into `<Picture N>` tags (`1 <= N <= refCount`), preserving existing `<Picture N>` tags.
  - `computeMiniMaxSize(ratio, megapixels)`: Returns `0x0` for `'auto'` (letting `MiniMaxH3ImageConditioning` track `<Picture 1>` or default `2048x2048`), or aspect-preserving `width x height` rounded to multiples of `32` within `4–20 MP`.
  - `pickDefaultMiniMaxModels(...)`: Auto-selects sensible default filenames from `/object_info`.
  - `buildMiniMaxH3Workflow(...)`: Constructs the complete API graph using `UNETLoader`, optional `LoraLoaderModelOnly`, `CLIPLoader(type="minimax")`, `VAELoader`, `0..16` `LoadImage` nodes, optional `TextGenerateV2` + `PrimitiveStringMultiline` + `JsonExtractString` Prompt Enhancer, `MiniMaxH3ImageConditioning`, `ConditioningZeroOut`, `KSampler` (`6` steps default, `cfg: 1.0`, `euler`, `simple`), `VAEDecode`, and `SaveImage`.
- **Local Engine & Preview (`scripts/local-engine.mjs`, `scripts/preview.mjs`, `package.json`):**
  - Preserves exact `/api/local/status` and `/api/local/generate` contracts for default `img2img` preset, custom workflows, and `sd-cpp`.
  - Adds `?preset=minimax-h3` status discovery supporting both ComfyUI V1 and V3 `/object_info` schemas.
  - Adds `comfyPreset=minimax-h3` generation handler in `POST /api/local/generate`.
  - Extends default generation timeout to 10 minutes (`POSEWEAR_LOCAL_TIMEOUT_MS`), supports optional `POSEWEAR_ALLOW_REMOTE_LOCAL_ENGINE=1`, and adds `--preset=minimax-h3` / `npm run start:minimax`.
- **Studio Frontend (`src/index.html`, `src/style.css`, `src/studio.js`, `src/image-providers.js`, `src/i18n.js`):**
  - Adds ComfyUI mode selector and MiniMax H3 Image controls (UNET, CLIP, VAE, Megapixels, Prompt Enhancer + PE model, advanced steps/LoRA/auto `<Picture N>` toggle) inside the `#cfg` settings dialog with full i18n coverage (`zh`, `en`, `ja`, `vi`, `tr`).
- **Templates, Docs & Verification:**
  - Bundles `docs/comfyui/minimax-h3-image-api.json`, updates `docs/local-engines.md` and `README.vi.md`, and adds comprehensive automated regression tests in `tests/minimax-h3-regressions.mjs` wired into `tests/run.mjs`.
