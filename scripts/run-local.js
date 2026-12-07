const { spawnSync } = require("node:child_process");
const path = require("node:path");
const { root } = require("../src/core/paths");
const { DATA_NAME } = require("../src/heybox/constants");
const { readSessions } = require("../src/heybox/local-session");

try {
  const args = process.argv.slice(2);
  if (args.length && (args.length !== 1 || args[0] !== "--sign-only")) {
    throw new Error("用法：npm run heybox_local -- [--sign-only]");
  }
  const signOnly = args.length === 1;
  process.env[DATA_NAME] = readSessions().join("\n");
  if (signOnly) delete process.env.heybox_sign_data;
  const scripts = signOnly ? ["heybox_sign.js"] : ["heybox_sign.js", "heybox_roll.js"];
  let exitCode = 0;
  for (const script of scripts) {
    const result = spawnSync(process.execPath, [path.join(root, script), ...args], {
      cwd: root,
      stdio: "inherit",
    });
    const code = result.status ?? 1;
    console.log(`[${script}] 退出码 ${code}`);
    exitCode ||= code;
  }
  process.exitCode = exitCode;
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
