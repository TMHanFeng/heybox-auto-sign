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

function main(args) {
  const [action, sourcePath] = args;
  if (action === "login" && args.length === 1) {
    openLogin();
  } else if (action === "status" && args.length === 1) {
    console.log(`本地文件格式正确，共 ${readSessions().length} 个账号。会话有效期需要由小黑盒确认。`);
  } else if (action === "import" && args.length === 2 && sourcePath) {
    console.log(`已更新本地会话文件，共 ${importSessions(sourcePath)} 个账号。`);
  } else {
    throw new Error("用法：npm run session -- login | status | import <本地文件路径>");
  }
}

try {
  main(process.argv.slice(2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
