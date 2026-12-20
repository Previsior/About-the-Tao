import assert from "node:assert/strict"
import fs from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import test from "node:test"
import sharp from "sharp"
import { stripObsidianComments, syncGarden, verifyGardenMedia } from "./garden-sync.mjs"

test("stripObsidianComments removes inline and multiline comments but preserves code fences", () => {
  const source = [
    "公开 %%私密%% 文字",
    "%%",
    "私密附件 ![[secret.png]]",
    "%%",
    "```text",
    "%% 代码示例需要保留 %%",
    "```",
    "结尾",
    "",
  ].join("\n")

  const output = stripObsidianComments(source)
  assert.match(output, /公开  文字/)
  assert.doesNotMatch(output, /私密附件|secret\.png/)
  assert.match(output, /%% 代码示例需要保留 %%/)
  assert.match(output, /结尾/)
})

test("stripObsidianComments rejects an unclosed private comment", () => {
  assert.throws(() => stripObsidianComments("公开\n%%没有结束"), /未闭合/)
})

test("a motion JPEG becomes an oriented still and a failed batch leaves the last export intact", async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "garden-photo-"))
  try {
    const vaultRoot = path.join(root, "vault")
    const configPath = path.join(root, "garden-sync.config.json")
    const note = path.join(vaultRoot, "photo.md")
    const published = path.join(root, "content", "photo.md")
    await fs.mkdir(vaultRoot)
    await fs.writeFile(configPath, JSON.stringify({ vaultRoot, publish: [{ source: "photo.md" }] }))
    await fs.writeFile(note, "![[IMG20000101000000.jpg||500]]")
    const jpeg = await sharp({ create: { width: 20, height: 30, channels: 3, background: "red" } })
      .withMetadata({ orientation: 6 })
      .withExifMerge({ IFD0: { Model: "PrivatePhone" } })
      .jpeg()
      .toBuffer()
    const raw = Buffer.concat([jpeg, Buffer.from("watermark.device\0ftypmp42\0private")])
    await fs.writeFile(path.join(vaultRoot, "IMG20000101000000.jpg"), raw)
    const options = { configPath, log: false }
    const check = await syncGarden({ ...options, mode: "check" })
    assert.equal(check.assetsChanged, 1)
    await assert.rejects(fs.stat(published), /ENOENT/)
    await syncGarden(options)
    const text = await fs.readFile(published, "utf8")
    assert.match(text, /^!\[\[[a-f0-9]{32}\.jpg\|\|500\]\]$/)
    const file = path.join(root, "content", "@files", text.match(/[a-f0-9]{32}\.jpg/)[0])
    const data = await fs.readFile(file)
    const meta = await sharp(data).metadata()
    assert.deepEqual([meta.width, meta.height], [30, 20])
    assert.equal(meta.exif, undefined)
    assert.equal(meta.icc, undefined)
    assert.equal(data.indexOf(Buffer.from([0xff, 0xd9])), data.length - 2)
    assert.ok(!data.includes("watermark.device"))

    await fs.writeFile(note, "![[broken.jpg]]")
    await fs.writeFile(path.join(vaultRoot, "broken.jpg"), "invalid")
    await assert.rejects(syncGarden(options), /媒体处理失败/)
    assert.equal(await fs.readFile(published, "utf8"), text)
    assert.deepEqual(await fs.readFile(file), data)
  } finally {
    await fs.rm(root, { recursive: true, force: true })
  }
})

test("syncGarden incrementally publishes notes and only their referenced assets", async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "garden-sync-"))
  try {
    const vault = path.join(root, "vault")
    const noteDirectory = path.join(vault, "个人", "日记")
    const content = path.join(root, "content")
    await fs.mkdir(noteDirectory, { recursive: true })
    await fs.mkdir(path.join(content, "@files"), { recursive: true })
    const original = Buffer.concat([
      Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
        "base64",
      ),
      Buffer.from("watermark.device private data"),
    ])
    await fs.writeFile(path.join(noteDirectory, "public.png"), original)
    await fs.writeFile(path.join(noteDirectory, "secret.png"), "secret asset")
    await fs.writeFile(path.join(content, "@files", "legacy.png"), "legacy")
    await fs.writeFile(path.join(content, "index.md"), "manual home")
    await fs.writeFile(
      path.join(noteDirectory, "2026.md"),
      [
        "公开 ![[public.png]]",
        "![[public.png||500]]",
        "![public.png](public.png)",
        '<img src="public.png">',
        "[[个人/日记/2026#^public|自己]]",
        "公开块 ^public",
        "%%",
        "私密 ![[secret.png]]",
        "%%",
        "",
      ].join("\n"),
    )

    const configPath = path.join(root, "garden-sync.config.json")
    await fs.writeFile(
      configPath,
      JSON.stringify({
        vaultRoot: vault,
        contentRoot: "content",
        assetDirectory: "@files",
        preserve: ["index.md"],
        publish: [{ source: "个人/日记/2026.md", target: "日记/2026.md" }],
      }),
    )

    const first = await syncGarden({ configPath, mode: "write", log: false })
    assert.equal(first.notesChanged, 1)
    assert.equal(first.assetsChanged, 1)
    assert.equal(first.assetsRemoved, 1)

    const published = await fs.readFile(path.join(content, "日记", "2026.md"), "utf8")
    const [name] = await fs.readdir(path.join(content, "@files"))
    assert.match(name, /^[0-9a-f]{32}\.png$/)
    assert.ok(published.includes("![[" + name + "||500]]"))
    assert.ok(published.includes("![](../@files/" + name + ")"))
    assert.ok(published.includes('<img src="../@files/' + name + '">'))
    assert.ok(!published.includes("public.png"))
    assert.match(published, /\[\[日记\/2026#\^public\|自己\]\]/)
    assert.doesNotMatch(published, /私密|secret\.png/)
    const output = path.join(content, "@files", name)
    const clean = await fs.readFile(output)
    assert.ok(!clean.includes("watermark.device"))
    assert.deepEqual(await fs.readFile(path.join(noteDirectory, "public.png")), original)
    await verifyGardenMedia(configPath)
    await assert.rejects(fs.stat(path.join(content, "@files", "secret.png")), /ENOENT/)
    await assert.rejects(fs.stat(path.join(content, "@files", "legacy.png")), /ENOENT/)

    const second = await syncGarden({ configPath, mode: "write", log: false })
    assert.equal(second.notesChanged, 0)
    assert.equal(second.notesUnchanged, 1)
    assert.equal(second.assetsChanged, 0)
    assert.equal(second.assetsUnchanged, 1)

    await fs.writeFile(output, original)
    await assert.rejects(verifyGardenMedia(configPath), /未经处理/)
    const repaired = await syncGarden({ configPath, log: false })
    assert.equal(repaired.assetsChanged, 1)
    assert.deepEqual(await fs.readFile(output), clean)
    await fs.writeFile(path.join(content, "outside.png"), original)
    await assert.rejects(verifyGardenMedia(configPath), /未经处理/)
    await fs.unlink(path.join(content, "outside.png"))

    await fs.writeFile(
      configPath,
      JSON.stringify({
        vaultRoot: vault,
        contentRoot: "content",
        assetDirectory: "@files",
        preserve: ["index.md"],
        publish: [{ source: "个人/日记/2026.md", target: "公开/2026.md" }],
      }),
    )
    const moved = await syncGarden({ configPath, mode: "write", log: false })
    assert.equal(moved.notesChanged, 1)
    assert.equal(moved.notesRemoved, 1)
    assert.equal(
      await fs.readFile(path.join(content, "公开", "2026.md"), "utf8").then(Boolean),
      true,
    )
    await assert.rejects(fs.stat(path.join(content, "日记", "2026.md")), /ENOENT/)

    await fs.writeFile(path.join(noteDirectory, "2026.md"), "![[private.zip]]")
    await fs.writeFile(path.join(noteDirectory, "private.zip"), "sensitive")
    await assert.rejects(syncGarden({ configPath, log: false }), /无法安全处理/)
    assert.deepEqual(await fs.readFile(output), clean)
  } finally {
    await fs.rm(root, { recursive: true, force: true })
  }
})
