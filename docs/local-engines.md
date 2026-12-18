# 在本机工作台生图

本地预览默认使用云端服务商，也可以连接本机的 ComfyUI 或 stable-diffusion.cpp。两种工作台共用同一份服务商设置。

## 用 ComfyUI 和一张参考图开始

1. 启动 ComfyUI，默认地址为 `http://127.0.0.1:8188`。从 PoseWear 仓库根目录运行 `npm ci` 和 `npm start`。
2. 打开[本地工作台](http://127.0.0.1:8787/#studio)，进入服务商设置，选择「ComfyUI」，点「测试连接」。从返回的列表中选一个已安装、兼容的 checkpoint，点击保存。
3. 在「生图」模式选一套服装，将画幅设为「自动」或选择所需比例，即可用这张图生成。也可以从悬浮工作台选择一件服装生成。

自带工作流加载你在界面上选定的 checkpoint，使用一张参考图。画幅选「自动」会沿用参考图比例，手动选比例会居中裁切到对应画幅。[查看工作流](comfyui/img2img-api.json)

### MiniMax H3 Image 原生模式（推荐多参考图 / 文生图）

本仓库已内置 **MiniMax H3 Image（本地 open-weight）** 支持，无需手改 JSON，支持 **0–16 张参考图**（人物、服装、姿势、发型、表情、场景自由组合）与纯文生图：

1. 将 **ComfyUI** 更新至 **v0.45.0 及以上**（需内置 `MiniMaxH3ImageConditioning` 节点），并将模型放入对应目录：
   - `models/diffusion_models/`：`minimax_h3_image_pruned_int8_convrot.safetensors`（或 `bf16` / `w4a8`）
   - `models/text_encoders/`：`qwen3vl_32b_minimax_h3_int8_convrot.safetensors`（可选 Prompt Enhancer：`qwen3.5_9b_w4a8_gptq.safetensors`）
   - `models/vae/`：`minimax_h3_image_vae_fp16.safetensors`
2. 启动 PoseWear：运行 `npm start`（或在设置里切换 ComfyUI 模式），也可直接运行 `npm run start:minimax` 默认进入 MiniMax H3 Image 模式。
3. 打开工作台设置 → 选择「ComfyUI」→ 模式选「MiniMax H3 Image」→ 点击「测试连接」，自动识别本机 `UNET`、`CLIP`、`VAE`、`LoRA` 与 `TextGenerateV2`（Prompt Enhancer），选择目标分辨率（`4 MP` / `8 MP` / `16 MP`）并保存即可。
4. 工作台默认会自动把提示词中的 `Image N` / `图 N` / `Ảnh N` 转为 MiniMax H3 Image 所需的 `<Picture N>` 标签；选择「自动」画幅时，生成尺寸会跟随 `<Picture 1>` 比例（纯文生图默认 `2048×2048`）。
5. 常用环境变量：
   - `POSEWEAR_LOCAL_URL`：指定 ComfyUI 地址（默认 `http://127.0.0.1:8188`）。
   - `POSEWEAR_ALLOW_REMOTE_LOCAL_ENGINE=1`：允许 `POSEWEAR_LOCAL_URL` 指向局域网或远程 ComfyUI 服务。
   - `POSEWEAR_LOCAL_TIMEOUT_MS`：生成超时毫秒数（默认 `600000`，即 10 分钟）。

> Hướng dẫn nhanh tiếng Việt: Chạy `npm run start:minimax`, mở Studio → Cài đặt → chọn **ComfyUI** → **MiniMax H3 Image**, bấm **Kiểm tra kết nối** để tự nhận diện model (`UNET`, `CLIP minimax`, `VAE`, `LoRA` và `PE` nếu có) trên ComfyUI ≥ v0.45.0, chọn mức phân giải `4 MP` / `8 MP` / `16 MP` và lưu lại. PoseWear sẽ tự dựng workflow động cho 0–16 ảnh tham chiếu và tự chuyển `Image N` / `Ảnh N` sang thẻ `<Picture N>`.

### Qwen-Image 2.1 原生模式（Base / UC / Turbo）

PoseWear 同样内置了 **Qwen-Image 2.1（0–16 张参考图 / 纯文生图）** 原生工作流支持：

1. 在设置中将 ComfyUI 模式切换为 **Qwen-Image 2.1**（或直接运行 `npm run start:qwen21`），会自动读取本机 `UNET`、`CLIP (qwen_image)`、`VAE` 与 `LoRA`。
2. 支持 **Turbo 8 步官方 sigmas（`ManualSigmas` + `SamplerCustomAdvanced`）** 与 **标准 KSampler（25 steps）** 自动切换、`QwenImage21Cache` KV 缓存加速、以及 `1024` / `1536` / `2048` 原生 2K 分辨率。

### 附带与自定义多参考图工作流

仓库在 `docs/comfyui/` 下提供了五份可直接修改模型文件名后使用的 API 模板：

| 模板文件 | 参考图数量 | 适用场景 |
| --- | --- | --- |
| [`img2img-api.json`](comfyui/img2img-api.json) | 1 张 | 默认图生图预设（支持自动或指定画幅）。 |
| [`depth-controlnet-api.json`](comfyui/depth-controlnet-api.json) | 1 张 | 搭配衣姿**深度姿势库**使用 ControlNet Depth 控图，核显或中小显存也更稳。 |
| [`multi-ref-qwen-edit-api.json`](comfyui/multi-ref-qwen-edit-api.json) | 3 张 | 人物 + 服装 + 姿势三图联动，基于 ComfyUI 原生 `TextEncodeQwenImageEditPlus`（Qwen-Image-Edit 2509 / 2511）。 |
| [`minimax-h3-image-api.json`](comfyui/minimax-h3-image-api.json) | 3 张 | MiniMax H3 Image 静态 3 图 API 模板（6 steps, CFG 1.0, `euler` + `simple`）。 |
| [`qwen-image-2.1-api.json`](comfyui/qwen-image-2.1-api.json) | 3 张 | Qwen-Image 2.1 静态 3 图 API 模板（`TextEncodeQwenImage21` + `QwenImage21Cache`）。 |

若要使用上述模板或自己的多图工作流，请替换模板中的模型文件名（或按下表在 ComfyUI 中设置节点标题并导出 API JSON），再重新启动 PoseWear：

```sh
POSEWEAR_LOCAL_ENGINE=comfyui \
POSEWEAR_COMFY_WORKFLOW=/absolute/path/to/workflow-api.json \
npm start
```

| 节点标题 | 工作台如何使用 |
| --- | --- |
| `PoseWear Prompt` | 把最终提示词写入该节点的 `text`（如 `CLIPTextEncode`）或 `prompt`（如 `TextEncodeQwenImageEditPlus`）输入。 |
| `PoseWear Image 1`、`PoseWear Image 2` … | 按顺序绑定到 `LoadImage` 节点。输入顺序为人物、服装、姿势、表情、其他素材。节点数量须匹配本次生成实际传入的图片数量。 |
| `PoseWear Output` | 从这个输出节点读取一张生成图片。 |
| `PoseWear Size`（可选） | 选择指定画幅时写入 `width` 和 `height`。自动画幅使用工作流本身的尺寸设置。 |
| `PoseWear Seed`（可选） | 为该节点的 `seed` 输入写入新的随机种子。 |

取消生成会停止工作台等待，并尝试删除本次尚在队列中的任务。正在 GPU 上执行的任务可能继续完成。上传的输入和生成的文件按自己的 ComfyUI 存储策略保留。[ComfyUI 服务端路由](https://docs.comfy.org/development/comfyui-server/comms_routes)

## stable-diffusion.cpp

使用提供图片编辑接口的 `sd-server`，加载支持参考图的模型。服务默认位于 `127.0.0.1:1234`。

```sh
npm ci
POSEWEAR_LOCAL_ENGINE=sd-cpp npm start
```

工作台通过 `/v1/models` 检查连接，有参考图时把每张图作为一个 `image[]` 字段交给 `/v1/images/edits`，纯提示词则使用 `/v1/images/generations`。模型和构建版本决定可以使用的参考图数量与出图效果。[sd-server 接口文档](https://github.com/leejet/stable-diffusion.cpp/blob/master/examples/server/api.md)

### 核显参考耗时与控图建议（社区实测）

在 AMD 780M 核显 + Vulkan 后端上的参考表现（来自议题 #23 社区实测）：

| 模型 | 分辨率 | 纯文生图 | 带 1 张参考图 |
| --- | --- | --- | --- |
| SD 1.5（`chilloutmix_NiPrunedFp16Fix.safetensors`） | `512×768` | ~20 秒 | ~1 分钟 |
| Flux-2-Klein-4B-Q4_K_S | `1024×1024` | ~1 分钟 | ~2 分钟以上 |

- **参考图数量**：在显存或内存带宽受限的本机设备上，建议优先使用**单张参考图**（其余服装/氛围写进提示词，或分两轮迭代），比一次送入 3–4 张参考图更稳、更快。
- **姿态控图更自然**：若觉得纯骨架/线稿 ControlNet 姿态偏僵硬，可点击姿势卡片左上角一键切换至同视角的**深度姿势图（Depth）**并配合 [`depth-controlnet-api.json`](comfyui/depth-controlnet-api.json)；使用线稿时建议将 ControlNet 权重调低至 `0.6–0.7` 或提前结束控制步数。
- **线上站直连本机 OpenAI 兼容网关**：除 `npm start` 本机桥接外，也可以直接在在线工作台 → 设置 →「自定义中转」中点击 **「本机网关」** 快捷预设，直连本机回环地址（`http://127.0.0.1:<端口>`，如社区分享的 OpenAI 兼容 ComfyUI 网关）；线上 CSP 与前端校验均已放行本机回环 HTTP。

两个引擎都可以通过 `POSEWEAR_LOCAL_URL` 指定其他回环端口。工作台通过本机预览进程把提示词和选中图片送给本机服务。首次载入公开图库仍需联网。[GitHub 议题 #23](https://github.com/atuizz/posewear/issues/23)
