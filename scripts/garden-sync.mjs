import crypto from "node:crypto"
import { spawnSync } from "node:child_process"
import fs from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

const CACHE_VERSION = 1
const PROCESSOR_VERSION = 4
const cleaner = fileURLToPath(new URL("./clean-media.py", import.meta.url))

const slash = (value) => value.replaceAll("\\", "/")
const withoutMd = (value) => value.replace(/\.md$/i, "")
const hash = (value) => crypto.createHash("sha256").update(value).digest("hex")
const isExternal = (value) => /^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(value)
const isWithin = (root, candidate) => {
  const relative = path.relative(root, candidate)
  return (
    relative === "" ||
    (!path.isAbsolute(relative) && relative !== ".." && !relative.startsWith(`..${path.sep}`))
  )
}

function safeDecode(value) {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

function cleanRelative(value, label) {
  const normalized = slash(value).replace(/^\.\//, "")
  if (path.posix.isAbsolute(normalized) || normalized.split("/").includes("..")) {
    throw new Error(`${label} 必须是安全的相对路径: ${value}`)
  }
  return normalized
}

async function exists(file) {
  try {
    return (await fs.stat(file)).isFile()
  } catch {
    return false
  }
}

async function fingerprint(file) {
  const stat = await fs.stat(file)
  return { size: stat.size, mtimeMs: Math.trunc(stat.mtimeMs) }
}

function sameFingerprint(a, b) {
  return !!a && !!b && a.size === b.size && a.mtimeMs === b.mtimeMs
}

async function readJson(file, fallback) {
  try {
    return JSON.parse(await fs.readFile(file, "utf8"))
  } catch (error) {
    if (error?.code === "ENOENT") return fallback
    throw error
  }
}

async function writeJson(file, value) {
  await fs.mkdir(path.dirname(file), { recursive: true })
  await fs.writeFile(file, `${JSON.stringify(value, null, 2)}\n`, "utf8")
}

export function stripObsidianComments(markdown) {
  const lines = markdown.match(/.*(?:\r\n|\n|\r|$)/g)?.filter(Boolean) ?? []
  let inComment = false
  let fence = null
  let result = ""

  for (let lineNumber = 0; lineNumber < lines.length; lineNumber++) {
    const line = lines[lineNumber]
    const ending = line.match(/(?:\r\n|\n|\r)$/)?.[0] ?? ""
    const body = ending ? line.slice(0, -ending.length) : line
    const fenceMatch = !inComment && body.match(/^\s*(`{3,}|~{3,})/)

    if (fenceMatch) {
      const marker = fenceMatch[1][0]
      if (fence === null) fence = marker
      else if (fence === marker) fence = null
      result += line
      continue
    }

    if (fence !== null) {
      result += line
      continue
    }

    let visible = ""
    for (let index = 0; index < body.length; ) {
      if (body.slice(index, index + 2) === "%%") {
        inComment = !inComment
        index += 2
      } else {
        if (!inComment) visible += body[index]
        index++
      }
    }
    result += visible + ending
  }

  if (inComment) throw new Error("发现未闭合的 Obsidian %% 注释，已停止同步以防隐私泄露")
  return result.replace(/\r\n?/g, "\n").replace(/\n{3,}/g, "\n\n")
}

function protectFencedCode(markdown) {
  const blocks = []
  const lines = markdown.match(/.*(?:\r\n|\n|\r|$)/g)?.filter(Boolean) ?? []
  let fence = null
  let buffer = ""
  let output = ""

  for (const line of lines) {
    const match = line.match(/^\s*(`{3,}|~{3,})/)
    if (fence === null && match) {
      fence = match[1][0]
      buffer = line
    } else if (fence !== null) {
      buffer += line
      if (match?.[1][0] === fence) {
        const token = `\u0000GARDEN_CODE_${blocks.length}\u0000`
        blocks.push(buffer)
        output += token
        buffer = ""
        fence = null
      }
    } else {
      output += line
    }
  }

  if (buffer) output += buffer
  return {
    text: output,
    restore: (value) =>
      blocks.reduce((v, block, i) => v.replace(`\u0000GARDEN_CODE_${i}\u0000`, block), value),
  }
}

async function replaceAsync(value, regex, replacer) {
  let output = ""
  let lastIndex = 0
  for (const match of value.matchAll(regex)) {
    output += value.slice(lastIndex, match.index)
    output += await replacer(...match)
    lastIndex = match.index + match[0].length
  }
  return output + value.slice(lastIndex)
}

function splitTarget(value) {
  const hashIndex = value.indexOf("#")
  return hashIndex === -1
    ? { pathname: value, fragment: "" }
    : { pathname: value.slice(0, hashIndex), fragment: value.slice(hashIndex) }
}

function markdownDestination(value) {
  const trimmed = value.trim()
  if (trimmed.startsWith("<")) {
    const end = trimmed.indexOf(">")
    return end === -1
      ? { target: trimmed, suffix: "" }
      : { target: trimmed.slice(1, end), suffix: trimmed.slice(end + 1) }
  }
  const match = trimmed.match(/^(\S+)([\s\S]*)$/)
  return { target: match?.[1] ?? "", suffix: match?.[2] ?? "" }
}

function buildNoteMaps(entries) {
  const sourceToTarget = new Map()
  const targetToTarget = new Map()
  const basenames = new Map()
  for (const entry of entries) {
    const source = withoutMd(entry.source)
    const target = withoutMd(entry.target)
    const value = { source, target }
    const sourceKey = source.toLocaleLowerCase()
    sourceToTarget.set(sourceKey, value)
    targetToTarget.set(target.toLocaleLowerCase(), value)
    const base = path.posix.basename(source).toLocaleLowerCase()
    const values = basenames.get(base) ?? []
    values.push(value)
    basenames.set(base, values)
  }
  return { sourceToTarget, targetToTarget, basenames }
}

function resolvePublishedNote(rawPath, sourceRel, maps) {
  if (!rawPath) return null
  const decoded = withoutMd(slash(safeDecode(rawPath)).replace(/^\//, ""))
  const key = decoded.toLocaleLowerCase()
  if (maps.sourceToTarget.has(key)) return { ...maps.sourceToTarget.get(key), matchedBy: "source" }
  if (maps.targetToTarget.has(key)) return { ...maps.targetToTarget.get(key), matchedBy: "target" }

  const relative = withoutMd(
    path.posix.normalize(path.posix.join(path.posix.dirname(sourceRel), decoded)),
  ).toLocaleLowerCase()
  if (maps.sourceToTarget.has(relative))
    return { ...maps.sourceToTarget.get(relative), matchedBy: "source" }

  if (!decoded.includes("/")) {
    const candidates = maps.basenames.get(path.posix.basename(key)) ?? []
    if (candidates.length === 1) return { ...candidates[0], matchedBy: "basename" }
  }
  return null
}

async function scanAssetIndex(vaultRoot) {
  const index = {}
  const ignored = new Set([".obsidian", ".trash", ".git"])
  async function walk(directory) {
    for (const entry of await fs.readdir(directory, { withFileTypes: true })) {
      if (entry.isDirectory() && ignored.has(entry.name)) continue
      const absolute = path.join(directory, entry.name)
      if (entry.isDirectory()) await walk(absolute)
      else if (entry.isFile() && path.extname(entry.name).toLowerCase() !== ".md") {
        const values = index[entry.name.toLocaleLowerCase()] ?? []
        values.push(slash(path.relative(vaultRoot, absolute)))
        index[entry.name.toLocaleLowerCase()] = values
      }
    }
  }
  await walk(vaultRoot)
  return index
}

async function resolveAsset(rawPath, entry, context) {
  const decoded = slash(safeDecode(rawPath)).replace(/^\//, "")
  const sourceDirectory = path.dirname(path.join(context.vaultRoot, entry.source))
  const candidates = [
    path.resolve(sourceDirectory, decoded),
    path.resolve(context.vaultRoot, decoded),
  ]
  for (const candidate of candidates) {
    if (isWithin(context.vaultRoot, candidate) && (await exists(candidate)))
      return registerAsset(candidate, context)
  }

  const basename = path.posix.basename(decoded).toLocaleLowerCase()
  let indexed = context.assetIndex[basename] ?? []
  indexed = indexed.filter(
    (relative) =>
      context.vaultRoot && isWithin(context.vaultRoot, path.resolve(context.vaultRoot, relative)),
  )
  let existing = []
  for (const relative of indexed)
    if (await exists(path.resolve(context.vaultRoot, relative))) existing.push(relative)

  if (existing.length === 0 && !context.assetIndexScanned) {
    context.assetIndex = await scanAssetIndex(context.vaultRoot)
    context.assetIndexScanned = true
    existing = context.assetIndex[basename] ?? []
  }
  if (existing.length === 0) throw new Error(`${entry.source}: 找不到附件 ${rawPath}`)
  if (existing.length > 1)
    throw new Error(
      `${entry.source}: 附件名 ${rawPath} 有多个候选，请在原文使用相对路径:\n- ${existing.join("\n- ")}`,
    )
  return registerAsset(path.resolve(context.vaultRoot, existing[0]), context)
}

function registerAsset(sourceAbsolute, context) {
  if (!isWithin(context.vaultRoot, sourceAbsolute)) throw new Error("附件超出 Vault 范围")
  const source = slash(path.relative(context.vaultRoot, sourceAbsolute))
  if (context.usedAssets.has(source)) return context.usedAssets.get(source)
  const ext = path.extname(source).toLowerCase()
  const format = [
    [".jpg", [".jpg", ".jpeg"]],
    [".png", [".png", ".heic", ".heif", ".avif", ".bmp"]],
    [".mp4", [".mp4", ".mov", ".m4v", ".avi", ".webm", ".mkv"]],
    [".m4a", [".m4a", ".mp3", ".aac", ".flac", ".ogg", ".opus", ".wma"]],
    [ext, [".gif", ".webp", ".pdf", ".wav"]],
  ].find(([, formats]) => formats.includes(ext))?.[0]
  if (!format) throw new Error(`无法安全处理附件: ${source}`)
  // The private key stays in the ignored cache. Names must not reveal timestamps or paths.
  const id = crypto.createHmac("sha256", context.assetKey).update(source).digest("hex").slice(0, 32)
  const target = path.posix.join(context.assetDirectory, id + format)
  const value = { sourceAbsolute, source, target }
  context.usedAssets.set(source, value)
  return value
}

async function transformMarkdown(markdown, entry, context) {
  const protectedCode = protectFencedCode(markdown)
  const assetRefs = new Map()
  const warnings = []
  const recordAsset = (asset) =>
    assetRefs.set(asset.target.toLocaleLowerCase(), { source: asset.source, target: asset.target })

  let text = await replaceAsync(
    protectedCode.text,
    /(!?)\[\[([^\]\n]+)\]\]/g,
    async (whole, embed, inner) => {
      const pipe = inner.indexOf("|")
      const rawTarget = (pipe === -1 ? inner : inner.slice(0, pipe)).trim()
      const alias = pipe === -1 ? "" : inner.slice(pipe)
      if (!rawTarget || isExternal(rawTarget)) return whole
      const { pathname: linkedPath, fragment } = splitTarget(rawTarget)
      const extension = path.posix.extname(safeDecode(linkedPath)).toLowerCase()

      if (extension && extension !== ".md") {
        const asset = await resolveAsset(linkedPath, entry, context)
        recordAsset(asset)
        const name = path.posix.basename(asset.target)
        const publicAlias = alias === "|" + path.basename(asset.source) ? "" : alias
        return `${embed}[[${name}${fragment}${publicAlias}]]`
      }

      const mapped = resolvePublishedNote(linkedPath, entry.source, context.noteMaps)
      return mapped?.matchedBy === "source" &&
        mapped.source.toLocaleLowerCase() !== mapped.target.toLocaleLowerCase()
        ? `${embed}[[${mapped.target}${fragment}${alias}]]`
        : whole
    },
  )

  text = await replaceAsync(
    text,
    /(!?)\[([^\]\n]*)\]\(([^)\n]+)\)/g,
    async (whole, embed, label, destination) => {
      const { target: rawTarget, suffix } = markdownDestination(destination)
      if (!rawTarget || rawTarget.startsWith("#") || isExternal(rawTarget)) return whole
      const { pathname: linkedPath, fragment } = splitTarget(rawTarget)
      const extension = path.posix.extname(safeDecode(linkedPath)).toLowerCase()
      if (extension && extension !== ".md") {
        const asset = await resolveAsset(linkedPath, entry, context)
        recordAsset(asset)
        const relative = path.posix.relative(path.posix.dirname(entry.target), asset.target)
        const publicLabel = label === path.basename(asset.source) ? "" : label
        return `${embed}[${publicLabel}](${relative}${fragment}${suffix})`
      }
      if (extension === ".md") {
        const mapped = resolvePublishedNote(linkedPath, entry.source, context.noteMaps)
        if (
          mapped?.matchedBy === "source" &&
          mapped.source.toLocaleLowerCase() !== mapped.target.toLocaleLowerCase()
        ) {
          const relative =
            slash(path.posix.relative(path.posix.dirname(entry.target), mapped.target)) ||
            path.posix.basename(mapped.target)
          return `${embed}[${label}](${relative}${fragment}${suffix})`
        }
      }
      return whole
    },
  )

  text = await replaceAsync(
    text,
    /\b(src|href)\s*=\s*(["'])([^"']+)\2/gi,
    async (whole, attribute, quote, rawTarget) => {
      if (!rawTarget || rawTarget.startsWith("#") || isExternal(rawTarget)) return whole
      const { pathname: linkedPath, fragment } = splitTarget(rawTarget)
      const extension = path.posix.extname(safeDecode(linkedPath)).toLowerCase()
      if (!extension || extension === ".md" || extension === ".html") return whole
      const asset = await resolveAsset(linkedPath, entry, context)
      recordAsset(asset)
      const relative = path.posix.relative(path.posix.dirname(entry.target), asset.target)
      return `${attribute}=${quote}${relative}${fragment}${quote}`
    },
  )

  text = protectedCode.restore(text)
  return { text, assets: [...assetRefs.values()], warnings }
}

export async function loadGardenConfig(configPath) {
  const absoluteConfig = path.resolve(configPath)
  const repoRoot = path.dirname(absoluteConfig)
  const raw = JSON.parse(await fs.readFile(absoluteConfig, "utf8"))
  const vaultRoot = path.resolve(
    process.env.OBSIDIAN_VAULT ||
      raw.vaultRoot ||
      path.join(os.homedir(), "Documents", "Obsidian Vault"),
  )
  const contentRoot = path.resolve(repoRoot, raw.contentRoot ?? "content")
  const assetDirectory = cleanRelative(raw.assetDirectory ?? "@files", "assetDirectory")
  const preserve = new Set((raw.preserve ?? []).map((value) => cleanRelative(value, "preserve")))
  const entries = (raw.publish ?? [])
    .filter((entry) => entry.enabled !== false)
    .map((entry) => ({
      source: cleanRelative(entry.source, "source"),
      target: cleanRelative(entry.target ?? entry.source, "target"),
    }))

  const sourceSet = new Set()
  const targetSet = new Set()
  for (const entry of entries) {
    if (!entry.source.toLowerCase().endsWith(".md") || !entry.target.toLowerCase().endsWith(".md"))
      throw new Error(`发布项必须是 Markdown: ${JSON.stringify(entry)}`)
    if (sourceSet.has(entry.source.toLocaleLowerCase()))
      throw new Error(`重复 source: ${entry.source}`)
    if (targetSet.has(entry.target.toLocaleLowerCase()))
      throw new Error(`重复 target: ${entry.target}`)
    sourceSet.add(entry.source.toLocaleLowerCase())
    targetSet.add(entry.target.toLocaleLowerCase())
  }
  return {
    raw,
    absoluteConfig,
    repoRoot,
    vaultRoot,
    contentRoot,
    assetDirectory,
    preserve,
    entries,
  }
}

function noteSignature(entry, mappingHash) {
  return hash(JSON.stringify({ processor: PROCESSOR_VERSION, entry, mappingHash }))
}

async function removeEmptyDirectories(root) {
  if (!(await existsDirectory(root))) return
  const entries = await fs.readdir(root, { withFileTypes: true })
  for (const entry of entries)
    if (entry.isDirectory()) await removeEmptyDirectories(path.join(root, entry.name))
  if ((await fs.readdir(root)).length === 0) await fs.rmdir(root)
}

async function existsDirectory(directory) {
  try {
    return (await fs.stat(directory)).isDirectory()
  } catch {
    return false
  }
}

async function listFiles(directory, ignoreObsidian = false) {
  if (!(await existsDirectory(directory))) return []
  const files = []
  async function walk(current) {
    for (const entry of await fs.readdir(current, { withFileTypes: true })) {
      const absolute = path.join(current, entry.name)
      if (ignoreObsidian && entry.name === ".obsidian") continue
      if (entry.isSymbolicLink()) throw new Error(`拒绝发布符号链接: ${absolute}`)
      if (entry.isDirectory()) await walk(absolute)
      else if (entry.isFile()) files.push(absolute)
    }
  }
  await walk(directory)
  return files
}

// Quartz copies every non-Markdown file in content, including manually added ones.
export async function verifyGardenMedia(configPath) {
  const config = await loadGardenConfig(configPath)
  const manifest = await readJson(path.join(config.repoRoot, ".garden-sync", "manifest.json"))
  const expected = new Map(Object.values(manifest.assets).map((a) => [a.target, a.digest]))
  for (const file of await listFiles(config.contentRoot, true)) {
    const rel = slash(path.relative(config.contentRoot, file))
    if (rel.endsWith(".md")) {
      if (
        /data:(?:image|video|audio)\/|data:application\/pdf/i.test(await fs.readFile(file, "utf8"))
      )
        throw new Error(`请将内嵌媒体改为本地附件: ${rel}`)
      continue
    }
    if (
      /^google[a-f0-9]+\.html$/.test(rel) &&
      (await fs.readFile(file, "utf8")).trim() === `google-site-verification: ${rel}`
    )
      continue
    if (!expected.has(rel) || expected.get(rel) !== hash(await fs.readFile(file)))
      throw new Error(`发现未经处理的附件，已停止发布: ${rel}`)
    expected.delete(rel)
  }
  if (expected.size) throw new Error("公开附件缺失，已停止发布")
}

async function cleanAssets(jobs, cacheRoot, config, nextAssets) {
  if (!jobs.length) return
  await fs.mkdir(cacheRoot, { recursive: true })
  const staging = await fs.mkdtemp(path.join(cacheRoot, "media-"))
  try {
    const python = process.env.GARDEN_PYTHON || "python"
    const batch = jobs.map(({ sourceAbsolute, target }) => [sourceAbsolute, path.basename(target)])
    const result = spawnSync(python, ["-X", "utf8", cleaner, "--batch", "-o", staging], {
      input: JSON.stringify(batch),
      stdio: ["pipe", "inherit", "inherit"],
    })
    if (result.status !== 0)
      throw new Error(`媒体处理失败，请检查 Python 和依赖。已停止同步。 ${result.error ?? ""}`)
    for (const asset of jobs) {
      const temp = path.join(staging, path.basename(asset.target))
      const record = nextAssets[asset.source]
      if ((await fs.stat(temp)).size >= 100 * 1024 * 1024)
        throw new Error(`处理后附件超过 GitHub 大小限制: ${asset.source}`)
      record.digest = hash(await fs.readFile(temp))
    }
    for (const asset of jobs) {
      const temp = path.join(staging, path.basename(asset.target))
      const target = path.resolve(config.contentRoot, asset.target)
      await fs.mkdir(path.dirname(target), { recursive: true })
      await fs.rename(temp, target)
      nextAssets[asset.source].targetFingerprint = await fingerprint(target)
    }
  } finally {
    await fs.rm(staging, { recursive: true, force: true })
  }
}

export async function syncGarden({
  configPath = "garden-sync.config.json",
  mode = "write",
  force = false,
  prune = true,
  log = true,
} = {}) {
  const config = await loadGardenConfig(configPath)
  const cacheRoot = path.join(config.repoRoot, ".garden-sync")
  const manifestPath = path.join(cacheRoot, "manifest.json")
  const previous = await readJson(manifestPath, {
    version: CACHE_VERSION,
    notes: {},
    assets: {},
    assetIndex: {},
  })
  const noteMaps = buildNoteMaps(config.entries)
  const assetKey = previous.assetKey ?? crypto.randomBytes(32).toString("hex")
  const cleanerHash = hash(
    await fs.readFile(cleaner, "utf8").then((text) => text.replaceAll("\r\n", "\n")),
  )
  const mappingHash = hash(
    JSON.stringify([
      assetKey,
      config.assetDirectory,
      config.entries.map(({ source, target }) => [source, target]).sort(),
    ]),
  )
  const context = {
    vaultRoot: config.vaultRoot,
    contentRoot: config.contentRoot,
    assetDirectory: config.assetDirectory,
    assetKey,
    noteMaps,
    usedAssets: new Map(),
    assetIndex: previous.assetIndex ?? {},
    assetIndexScanned: false,
  }
  const summary = {
    mode,
    notesChanged: 0,
    notesUnchanged: 0,
    notesRemoved: 0,
    assetsChanged: 0,
    assetsUnchanged: 0,
    assetsRemoved: 0,
    warnings: [],
  }
  const nextNotes = {}
  const writes = []
  const deletions = []
  const currentTargets = new Set(config.entries.map((entry) => entry.target.toLocaleLowerCase()))

  for (const entry of config.entries) {
    const sourceAbsolute = path.resolve(config.vaultRoot, entry.source)
    const targetAbsolute = path.resolve(config.contentRoot, entry.target)
    if (!isWithin(config.vaultRoot, sourceAbsolute) || !(await exists(sourceAbsolute)))
      throw new Error(`源文件不存在: ${entry.source}`)
    const sourceFingerprint = await fingerprint(sourceAbsolute)
    const old = previous.notes?.[entry.source]
    if (
      old?.target &&
      old.target.toLocaleLowerCase() !== entry.target.toLocaleLowerCase() &&
      !currentTargets.has(old.target.toLocaleLowerCase())
    ) {
      const oldTarget = cleanRelative(old.target, "cached target")
      if (config.preserve.has(oldTarget))
        throw new Error(`旧发布路径位于 preserve 列表，拒绝删除: ${oldTarget}`)
      const oldAbsolute = path.resolve(config.contentRoot, oldTarget)
      if (isWithin(config.contentRoot, oldAbsolute) && (await exists(oldAbsolute))) {
        summary.notesRemoved++
        deletions.push(oldAbsolute)
      }
    }
    const signature = noteSignature(entry, mappingHash)
    const targetFingerprint = (await exists(targetAbsolute))
      ? await fingerprint(targetAbsolute)
      : null
    const unchanged =
      !force &&
      old?.signature === signature &&
      sameFingerprint(old.sourceFingerprint, sourceFingerprint) &&
      sameFingerprint(old.outputFingerprint, targetFingerprint)

    if (unchanged) {
      nextNotes[entry.source] = old
      for (const asset of old.assets ?? []) {
        const sourceAbsoluteAsset = path.resolve(config.vaultRoot, asset.source)
        registerAsset(sourceAbsoluteAsset, context)
      }
      summary.notesUnchanged++
      continue
    }

    const raw = await fs.readFile(sourceAbsolute, "utf8")
    const stripped = stripObsidianComments(raw)
    const transformed = await transformMarkdown(stripped, entry, context)
    const oldText = (await exists(targetAbsolute))
      ? await fs.readFile(targetAbsolute, "utf8")
      : null
    const changed = oldText !== transformed.text
    if (changed) summary.notesChanged++
    else summary.notesUnchanged++
    if (changed) writes.push({ entry, targetAbsolute, text: transformed.text })
    nextNotes[entry.source] = {
      source: entry.source,
      target: entry.target,
      signature,
      sourceFingerprint,
      outputFingerprint: targetFingerprint,
      outputHash: hash(transformed.text),
      assets: transformed.assets,
    }
  }

  const currentSources = new Set(config.entries.map((entry) => entry.source))
  for (const [source, record] of Object.entries(previous.notes ?? {})) {
    if (currentSources.has(source)) continue
    const target = cleanRelative(record.target, "cached target")
    if (config.preserve.has(target))
      throw new Error(`已移除的发布项指向 preserve 文件，拒绝删除: ${target}`)
    const absolute = path.resolve(config.contentRoot, target)
    if (isWithin(config.contentRoot, absolute) && (await exists(absolute))) {
      summary.notesRemoved++
      deletions.push(absolute)
    }
  }

  const nextAssets = {}
  const jobs = []
  for (const asset of context.usedAssets.values()) {
    const sourceFingerprint = await fingerprint(asset.sourceAbsolute)
    const targetAbsolute = path.resolve(config.contentRoot, asset.target)
    const targetFingerprint = (await exists(targetAbsolute))
      ? await fingerprint(targetAbsolute)
      : null
    const old = previous.assets?.[asset.source]
    const unchanged =
      !force &&
      previous.cleanerHash === cleanerHash &&
      sameFingerprint(old?.sourceFingerprint, sourceFingerprint) &&
      old?.target === asset.target &&
      sameFingerprint(old?.targetFingerprint, targetFingerprint) &&
      old.digest === hash(await fs.readFile(targetAbsolute))
    if (unchanged) summary.assetsUnchanged++
    else {
      summary.assetsChanged++
      jobs.push(asset)
    }
    nextAssets[asset.source] = {
      source: asset.source,
      target: asset.target,
      sourceFingerprint,
      targetFingerprint,
      digest: unchanged ? old.digest : null,
    }
  }

  if (mode === "write") {
    await cleanAssets(jobs, cacheRoot, config, nextAssets)
    for (const { entry, targetAbsolute, text } of writes) {
      await fs.mkdir(path.dirname(targetAbsolute), { recursive: true })
      await fs.writeFile(targetAbsolute, text, "utf8")
      nextNotes[entry.source].outputFingerprint = await fingerprint(targetAbsolute)
    }
    for (const file of deletions) await fs.rm(file, { force: true })
  }

  if (prune) {
    const usedTargets = new Set(
      Object.values(nextAssets).map((asset) => asset.target.toLocaleLowerCase()),
    )
    const assetRoot = path.resolve(config.contentRoot, config.assetDirectory)
    for (const absolute of await listFiles(assetRoot)) {
      const relative = slash(path.relative(config.contentRoot, absolute))
      if (usedTargets.has(relative.toLocaleLowerCase()) || config.preserve.has(relative)) continue
      summary.assetsRemoved++
      if (mode === "write") await fs.rm(absolute, { force: true })
    }
    if (mode === "write") await removeEmptyDirectories(assetRoot)
  }

  const manifest = {
    version: CACHE_VERSION,
    cleanerHash,
    assetKey,
    processorVersion: PROCESSOR_VERSION,
    generatedAt: new Date().toISOString(),
    notes: nextNotes,
    assets: nextAssets,
    assetIndex: context.assetIndex,
  }
  if (mode === "write") await writeJson(manifestPath, manifest)

  if (log) {
    const action = mode === "write" ? "同步完成" : "检查完成（未写文件）"
    console.log(
      `${action}: 笔记 ${summary.notesChanged} 变更 / ${summary.notesUnchanged} 未变 / ${summary.notesRemoved} 删除`,
    )
    console.log(
      `附件: ${summary.assetsChanged} 清理生成 / ${summary.assetsUnchanged} 未变 / ${summary.assetsRemoved} 删除`,
    )
    for (const warning of summary.warnings) console.warn(`警告: ${warning}`)
  }
  return summary
}

function parseCliArgs(argv) {
  const result = { mode: "write", force: false, prune: true, configPath: "garden-sync.config.json" }
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--check" || argv[i] === "--dry-run") result.mode = "check"
    else if (argv[i] === "--force") result.force = true
    else if (argv[i] === "--no-prune") result.prune = false
    else if (argv[i] === "--config") result.configPath = argv[++i]
    else throw new Error(`未知参数: ${argv[i]}`)
  }
  return result
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  syncGarden(parseCliArgs(process.argv.slice(2))).catch((error) => {
    console.error(`garden-sync 失败: ${error.message}`)
    process.exitCode = 1
  })
}
