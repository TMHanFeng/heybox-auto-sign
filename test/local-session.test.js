const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { test } = require("node:test");
const { importSessions, readSessions } = require("../src/heybox/local-session");

function fakeSession(id, label) {
  const pkey = Buffer.from(`fixture_${id}`).toString("base64url");
  return `pkey=${pkey};x_xhh_tokenid=fixture-${label};`;
}

const first = fakeSession(12345, "first");
const second = fakeSession(23456, "second");

function tempDir(t) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "heybox-session-test-"));
  t.after(() => fs.rmSync(directory, { force: true, recursive: true }));
  return directory;
}

test("imports a multi-account snapshot and preserves it when a later account is invalid", (t) => {
  const directory = tempDir(t);
  const source = path.join(directory, "input.txt");
  const target = path.join(directory, "cookie.txt");
  fs.writeFileSync(target, fakeSession(34567, "old"));
  fs.writeFileSync(source, `\uFEFF${first}&${second}\r\n`);

  assert.equal(importSessions(source, target), 2);
  assert.deepEqual(readSessions(target), [first, second]);
  if (process.platform !== "win32") {
    assert.equal(fs.statSync(target).mode & 0o077, 0);
  }

  fs.writeFileSync(source, `${first}\n${second}x_xhh_tokenid=duplicate;`);
  assert.throws(() => importSessions(source, target), { message: "本地会话文件中的第 2 个账号格式无效。" });
  assert.deepEqual(readSessions(target), [first, second]);
  assert.deepEqual(fs.readdirSync(directory).sort(), ["cookie.txt", "input.txt"]);
});

test("cleans up the temporary file when the session cannot be replaced", (t) => {
  const directory = tempDir(t);
  const source = path.join(directory, "input.txt");
  const target = path.join(directory, "cookie.txt");
  fs.writeFileSync(source, first);
  fs.mkdirSync(target);
  assert.throws(() => importSessions(source, target), { message: "无法更新本地会话文件。" });
  assert.deepEqual(fs.readdirSync(directory).sort(), ["cookie.txt", "input.txt"]);
});

test("the local runner loads the full file once and reports the first failed task", (t) => {
  const directory = tempDir(t);
  const repo = path.join(__dirname, "..");
  const fixtureFiles = [
    "run_sign.bat",
    "scripts/run-local.js",
    "scripts/session.js",
    "src/core/paths.js",
    "src/core/tools.js",
    "src/heybox/constants.js",
    "src/heybox/cookie.js",
    "src/heybox/local-session.js",
  ];
  for (const file of fixtureFiles) {
    const target = path.join(directory, file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.copyFileSync(path.join(repo, file), target);
  }
  const initialSessions = `${first}\n${second}`;
  const target = path.join(directory, "cookie.txt");
  fs.writeFileSync(target, initialSessions);
  const status = spawnSync(process.execPath, ["scripts/session.js", "status"], { cwd: directory, encoding: "utf8" });
  assert.equal(status.status, 0);
  assert.match(status.stdout, /共 2 个账号/);
  assert.doesNotMatch(status.stdout + status.stderr, /pkey=|fixture-/);

  const checkLoadedSessions = `if (process.env.heybox_ck !== ${JSON.stringify(initialSessions)}) process.exit(5);\n`;
  fs.writeFileSync(path.join(directory, "heybox_sign.js"), checkLoadedSessions + `
    if (process.argv.includes("--sign-only")) {
      if (process.env.heybox_sign_data) process.exit(6);
      console.log("sign-only-ran");
    }
    require("node:fs").writeFileSync("cookie.txt", "");
    process.exitCode = 7;
  `);
  fs.writeFileSync(path.join(directory, "heybox_roll.js"), checkLoadedSessions + 'console.log("roll-ran");');

  const windows = process.platform === "win32";
  const command = windows ? "cmd.exe" : process.execPath;
  const args = windows ? ["/d", "/c", ".\\run_sign.bat"] : ["scripts/run-local.js"];
  const result = spawnSync(command, args, { cwd: directory, encoding: "utf8" });
  assert.equal(result.status, 7);
  const output = windows ? fs.readFileSync(path.join(directory, "sign_log.txt"), "utf8") : result.stdout;
  assert.match(output, /roll-ran/);
  assert.doesNotMatch(output + result.stderr, /pkey=|fixture-/);

  const invalid = spawnSync(process.execPath, ["scripts/run-local.js"], { cwd: directory, encoding: "utf8" });
  assert.equal(invalid.status, 1);
  assert.match(invalid.stderr, /本地会话文件没有账号/);
  assert.doesNotMatch(invalid.stdout, /roll-ran/);

  fs.writeFileSync(target, initialSessions);
  const signOnly = spawnSync(process.execPath, ["scripts/run-local.js", "--sign-only"], {
    cwd: directory,
    encoding: "utf8",
    env: { ...process.env, heybox_sign_data: "fixture-extra-account" },
  });
  assert.equal(signOnly.status, 7);
  assert.match(signOnly.stdout, /sign-only-ran/);
  assert.doesNotMatch(signOnly.stdout + signOnly.stderr, /roll-ran|pkey=|fixture-/);

  const unknown = spawnSync(process.execPath, ["scripts/run-local.js", "--sign"], { cwd: directory, encoding: "utf8" });
  assert.equal(unknown.status, 1);
  assert.match(unknown.stderr, /用法/);
  assert.doesNotMatch(unknown.stdout, /roll-ran|sign-only-ran/);
});
