const { spawnSync } = require("node:child_process");
const { readSessions, importSessions } = require("../src/heybox/local-session");

const site = "https://www.xiaoheihe.cn/";

function openLogin() {
  const command = {
    win32: ["cmd.exe", "/d", "/c", "start", "", site],
    darwin: ["open", site],
    linux: ["xdg-open", site],
  }[process.platform];
  if (!command || spawnSync(command[0], command.slice(1), { stdio: "ignore", windowsHide: true }).status !== 0) {
    throw new Error(`无法打开浏览器，请访问 ${site}`);
  }
  console.log("已打开小黑盒官网。点击「登录」，在官网完成扫码或验证码登录。");
}

async function verifySessions(sessions) {
  const { HeyboxAccount } = require("../src/heybox/account");
  const { HeyboxAppClient } = require("../src/heybox/api");
  const { fetchSignTaskList, SignSessionError } = require("../src/heybox/sign-tasks");
  let exitCode = 0;
  for (const [index, session] of sessions.entries()) {
    const label = `账号 ${index + 1}`;
    try {
      const client = new HeyboxAppClient(new HeyboxAccount(session));
      await fetchSignTaskList(client, { followRedirect: false });
      console.log(`${label}：签到任务列表可读取。`);
    } catch (error) {
      const detail = error instanceof SignSessionError ? error.message : "无法确认会话，签到任务列表检查失败。";
      console.error(`${label}：${detail}`);
      exitCode = 1;
    }
  }
  return exitCode;
}

async function main(args) {
  const [action, sourcePath] = args;
  if (action === "login" && args.length === 1) {
    openLogin();
  } else if (action === "status" && args.length === 1) {
    console.log(`本地文件格式正确，共 ${readSessions().length} 个账号。会话有效期需要由小黑盒确认。`);
  } else if (action === "import" && args.length === 2 && sourcePath) {
    console.log(`已更新本地会话文件，共 ${importSessions(sourcePath)} 个账号。`);
  } else if (action === "verify" && args.length <= 2) {
    return verifySessions(readSessions(sourcePath));
  } else {
    throw new Error("用法：npm run session -- login | status | import <本地文件路径> | verify [本地文件路径]");
  }
  return 0;
}

if (require.main === module) {
  main(process.argv.slice(2))
    .then((code) => { process.exitCode = code; })
    .catch((error) => {
      console.error(error.message);
      process.exitCode = 1;
    });
}

module.exports = { main };
