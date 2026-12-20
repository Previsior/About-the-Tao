# 数字花园同步

`content/` 中列入配置的 Markdown 由 Obsidian Vault 自动生成。不要再手工修改这些生成文件；`content/index.md` 仍然手工维护。

## 发布范围

编辑 `garden-sync.config.json` 的 `publish` 数组：

```json
{ "source": "个人/日记/2026.md", "target": "日记/2026.md" }
```

- `source`：相对于 Obsidian Vault 的路径。
- `target`：相对于本仓库 `content/` 的发布路径。
- 临时停发可加入 `"enabled": false`；下次同步会删除之前生成的目标文件。
- 默认从当前用户的 `Documents\Obsidian Vault` 读取。可在本地用环境变量 `OBSIDIAN_VAULT` 覆盖，避免把用户名写入配置。

## 隐私规则

源文件中 `%% ... %%` 注释的内容会在同步时被彻底删除，不会进入 `content/`，因此也不会出现在 GitHub 源码中。代码围栏里的 `%%` 会原样保留。未闭合的注释会让同步直接失败。

指向已被注释内容的块引用会原样保留为空链接；同步器不会为了修复链接而恢复私密内容。

同步仅处理去除注释后仍有引用的本地附件。脚本使用本地随机密钥生成无含义的文件名，改写发布副本中的双链、Markdown 链接和 HTML 的 src/href。Vault 原文件保持不变。同名附件需使用明确路径。未引用的旧附件会从 `content/@files` 清除。

### 本地媒体处理

换电脑后在 PowerShell 安装一次。Vercel 只构建处理好的文件，无需 Python。

```powershell
python -m pip install Pillow PyMuPDF imageio-ffmpeg pillow-heif
```

如果有多个 Python 环境，在运行同步的终端用 `$env:GARDEN_PYTHON = (Get-Command python).Source` 指定已安装依赖的解释器。

- JPEG/MPO 只重新编码校正方向后的主图，舍弃缩略图、附加帧、实况音视频和文件尾。PNG 只写像素，保留透明度，清空完全透明区域的颜色。HEIC/HEIF、静态 AVIF、BMP 转 PNG。GIF、WebP 重新编码并保留动画。
- MP4/MOV/M4V/AVI/MKV/WebM 转 MP4，仅保留第一路主画面和第一路音频。音频转 M4A，WAV 保持 WAV。封面、字幕、章节、附加轨和标签不复制。单独提供的 MOV 视为视频；只想分享实况的静态图时，只选择照片文件。
- PDF 按页渲染为图像后重建。原文字层、链接、表单、签名、附件、作者、编辑历史均不保留，无法再直接选中文字。
- 处理失败或遇到不支持的格式时停止。发布前校验内容目录里的附件和摘要，拒绝手动放入的未处理文件。不要绕过同步直接推送原件。

可见文字、画面、水印、声音、文件尺寸和时长仍可能携带信息。此过程不检测隐写，也不处理外部链接上的文件。缓存 `.garden-sync/` 包含私有路径映射和密钥，不能上传。删掉缓存后，下次同步会重新生成附件和链接。

### 发给他人前单独处理

```powershell
python scripts/clean-media.py "D:\待分享\照片.jpg" "D:\待分享\视频.mp4" -o "D:\可分享"
python scripts/clean-media.py "D:\待分享" -o "D:\可分享"
```

第一行指定多个文件，第二行递归处理目录。输出使用随机文件名，终端列出对应关系。只发送输出目录中的副本。遇到不支持的文件时可单独指定需要的文件。

## 命令

```powershell
# 只检查将发生什么，不修改文件
node scripts/garden-sync.mjs --check

# 同步到 content，但不提交
node scripts/garden-sync.mjs

# 同步、构建、提交并推送；提交信息默认为 update
node scripts/garden-publish.mjs

# 自定义提交信息
node scripts/garden-publish.mjs "update 2026 diary"
```

也可使用：

```powershell
npm.cmd run garden:check
npm.cmd run garden:sync
npm.cmd run garden:publish -- "update"
```

如果想发布前手动预览：

```powershell
cd D:\project\Homepage\About-the-Tao
npm.cmd run garden:sync
node quartz/bootstrap-cli.mjs build --serve
```

首次使用先运行 `garden:check`，确认报告中的附件删除数量合理，再运行同步。检查只做预估，不执行转码。后续同步只检查配置中的 Markdown 和它们引用的附件，仅在找不到附件时重新扫描 Vault 的文件名。未变的媒体复用已校验副本。清理脚本变化时自动重新处理所有引用附件。

`garden:publish` 只暂存 `content/`、同步配置、同步脚本、本文档以及对应的 package/gitignore 配置。如果执行前已经暂存其他文件，命令会拒绝继续，避免把无关改动带进自动提交。
