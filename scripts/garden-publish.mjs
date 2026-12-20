import { spawnSync } from "node:child_process"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { syncGarden, verifyGardenMedia } from "./garden-sync.mjs"

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const message = process.argv.slice(2).join(" ").trim() || "update"
const managedPaths = [
  "content",
  "garden-sync.config.json",
  "scripts/garden-sync.mjs",
  "scripts/garden-publish.mjs",
  "scripts/garden-sync.test.mjs",
  "scripts/clean-media.py",
  "GARDEN_SYNC.md",
  "package.json",
  ".gitignore",
]

function isManaged(file) {
  return managedPaths.some((managed) => file === managed || file.startsWith(`${managed}/`))
}

function run(command, args, { capture = false } = {}) {
  const result = spawnSync(command, args, {
    cwd: repoRoot,
    encoding: "utf8",
    stdio: capture ? ["ignore", "pipe", "pipe"] : "inherit",
    shell: false,
  })
  if (result.status !== 0) {
    const detail = capture ? `${result.stdout ?? ""}${result.stderr ?? ""}`.trim() : ""
    throw new Error(`${command} ${args.join(" ")} 执行失败${detail ? `:\n${detail}` : ""}`)
  }
  return capture ? result.stdout.trim() : ""
}

async function main() {
  const preStaged = run("git", ["diff", "--cached", "--name-only"], { capture: true })
    .split(/\r?\n/)
    .filter(Boolean)
  const unexpected = preStaged.filter((file) => !isManaged(file))
  if (unexpected.length)
    throw new Error(`已有与发布无关的暂存文件，请先处理后再运行:\n- ${unexpected.join("\n- ")}`)

  const configPath = path.join(repoRoot, "garden-sync.config.json")
  await syncGarden({ configPath, mode: "write" })
  await verifyGardenMedia(configPath)
  run(process.execPath, [path.join(repoRoot, "quartz", "bootstrap-cli.mjs"), "build"])
  run("git", ["add", "-A", "--", ...managedPaths])

  const staged = run("git", ["diff", "--cached", "--name-only"], { capture: true })
  if (staged) run("git", ["commit", "-m", message])
  else console.log("发布内容没有变化，跳过 commit")

  run("git", ["push"])
  console.log("数字花园已同步并推送到 GitHub")
}

main().catch((error) => {
  console.error(`garden-publish 失败: ${error.message}`)
  process.exitCode = 1
})
