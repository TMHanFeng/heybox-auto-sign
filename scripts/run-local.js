const { spawnSync } = require("node:child_process");
const path = require("node:path");
const { root } = require("../src/core/paths");
const { DATA_NAME } = require("../src/heybox/constants");
const { readSessions } = require("../src/heybox/local-session");

try {
  process.env[DATA_NAME] = readSessions().join("\n");
  let exitCode = 0;
  for (const script of ["heybox_sign.js", "heybox_roll.js"]) {
    const result = spawnSync(process.execPath, [path.join(root, script)], {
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
