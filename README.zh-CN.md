# Prompt Lab

[English README](README.md)

Prompt Lab 是一个本地文件型工作流，用来做可复盘的 AI 图像 Prompt 实验。

它帮助你把 prompt、生成图片、反馈、参考素材和迭代记录放进同一个可审计流程里，而不是散落在聊天记录和下载目录中。

这个仓库是公开框架版。它不会包含私有生成图、个人反馈、内部 handoff 记录或付费 prompt 配方。

## 它能做什么

- 从可复用的 prompt pool 组合一批 prompt。
- 把每一轮实验保存成 `prompt-lab/outputs/` 下的 manifest。
- 在生成前通过一个可审计的 prompt polish 层做规则化改写。
- 把生成后的 PNG 归档回对应 manifest。
- 构建本地 Gallery 用于复盘。
- 通过本地 Gallery server 保存评分、评论和软删除状态。
- 把外部灵感记录成结构化 inspiration item。

Prompt Lab 不训练模型，也不直接调用图像生成 API。你用自己选择的图像生成工具生成图片，再用 Prompt Lab 归档和复盘。

## 快速开始

需要 Node.js 18 或更新版本。

```bash
git clone <your-repo-url>
cd <your-repo>
```

公开仓库附带安全的示例配置。第一次运行前，如果你想创建可编辑的本地配置，可以复制这些文件：

```bash
cp prompt-lab/prompt_pool.example.json prompt-lab/prompt_pool.json
cp prompt-lab/prompt_polish_rules.example.json prompt-lab/prompt_polish_rules.json
cp prompt-lab/studio_presets.example.json prompt-lab/studio_presets.json
cp prompt-lab/inspirations/inbox.template.json prompt-lab/inspirations/inbox.json
```

生成一轮 prompt manifest：

```bash
node prompt-lab/scripts/compose_prompts.mjs 3 explore
```

然后把生成的 `prompt-lab/outputs/YYYY-MM-DD-NNN.json` 里的 `prompt` 字段复制到你的图像生成工具里使用。

归档生成后的图片：

```bash
node prompt-lab/scripts/archive_latest_images.mjs YYYY-MM-DD-NNN 3
```

构建 Gallery：

```bash
node prompt-lab/scripts/build_gallery.mjs
```

启动可写反馈的本地 Gallery server：

```bash
node prompt-lab/scripts/gallery_server.mjs
```

打开：

```text
http://127.0.0.1:4173/
```

## 常用命令

生成探索批次：

```bash
node prompt-lab/scripts/compose_prompts.mjs 3 explore
```

生成聚焦批次：

```bash
node prompt-lab/scripts/compose_prompts.mjs 5 focus
```

Prompt polish 单条文本：

```bash
node prompt-lab/scripts/prompt_polish.mjs \
  --text "<prompt>" \
  --scene "<scene>" \
  --categories "a,b"
```

归档图片：

```bash
node prompt-lab/scripts/archive_latest_images.mjs <run-id> <count>
```

指定图片目录归档：

```bash
node prompt-lab/scripts/archive_latest_images.mjs <run-id> <count> /path/to/generated-images-dir
```

构建和启动 Gallery：

```bash
node prompt-lab/scripts/build_gallery.mjs
node prompt-lab/scripts/gallery_server.mjs
```

换端口：

```bash
PORT=4174 node prompt-lab/scripts/gallery_server.mjs
```

运行基础检查：

```bash
npm run smoke
```

## 文档入口

- [Prompt Lab app README](prompt-lab/README.md)
- [Idea-to-image request flow](prompt-lab/IDEA_TO_IMAGE.md)
- [Scene taxonomy](prompt-lab/SCENES.md)
- [Diversity rules](prompt-lab/DIVERSITY.md)
- [Prompt polish layer](prompt-lab/PROMPT_POLISH.md)
- [Inspiration inbox](prompt-lab/inspirations/README.md)

## 仓库卫生

`.gitignore` 故意写得比较严格。它会排除：

- 生成图片和 run manifest；
- 私有反馈文件；
- 私有项目 handoff 文件；
- 私有 prompt pool 和 polish rules；
- 归档参考素材；
- 生成后的 Gallery HTML；
- 内部自动化和内容草稿。

公开仓库只提交 `.example.json`、模板文件、脚本和脱敏文档。不要提交个人工作数据。

## License

MIT.
