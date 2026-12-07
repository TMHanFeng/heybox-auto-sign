const fs = require("node:fs");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { validateHeaderValue } = require("node:http");
const { root } = require("../core/paths");
const { splitEnv } = require("../core/tools");
const { buildAppCookie, decodePkeyToUserId, parseCookieMap } = require("./cookie");

const cookieFile = path.join(root, "cookie.txt");

function readSessions(filePath = cookieFile) {
  let text;
  try {
    text = fs.readFileSync(filePath, "utf8");
  } catch (error) {
    throw new Error(error.code === "ENOENT" ? "未找到本地会话文件。" : "无法读取本地会话文件。");
  }

  const sessions = splitEnv(text);
  if (!sessions.length) throw new Error("本地会话文件没有账号。");
  for (const [index, session] of sessions.entries()) {
    try {
      const fields = session.split(";").filter((field) => field.trim());
      const cookie = parseCookieMap(session);
      if (fields.length !== cookie.size || !decodePkeyToUserId(session)) throw new Error();
      for (const key of cookie.keys()) {
        if (!/^[!#$%&'*+.^_\x60|~0-9A-Za-z-]+$/.test(key)) throw new Error();
      }
      validateHeaderValue("Cookie", session);
      buildAppCookie(session);
    } catch {
      throw new Error(`本地会话文件中的第 ${index + 1} 个账号格式无效。`);
    }
  }
  return sessions;
}

function importSessions(sourcePath, targetPath = cookieFile) {
  const sessions = readSessions(sourcePath);
  const temporaryPath = `${targetPath}.${randomUUID()}.tmp`;
  let created = false;
  try {
    const file = fs.openSync(temporaryPath, "wx", 0o600);
    created = true;
    try {
      fs.writeFileSync(file, `${sessions.join("\n")}\n`, "utf8");
      fs.fsyncSync(file);
    } finally {
      fs.closeSync(file);
    }
    fs.renameSync(temporaryPath, targetPath);
    created = false;
  } catch {
    throw new Error("无法更新本地会话文件。");
  } finally {
    if (created) {
      try {
        fs.unlinkSync(temporaryPath);
      } catch {
        // 保留原有更新错误。
      }
    }
  }
  return sessions.length;
}

module.exports = { readSessions, importSessions };
