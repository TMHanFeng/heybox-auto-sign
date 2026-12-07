const { toText } = require("../core/tools");
const { OK_STATE } = require("./constants");

const PATH_LIST = "/task/list_v2/";

class SignSessionError extends Error {}

async function fetchSignTaskList(client, options) {
  const payload = await client.getJson(PATH_LIST, {}, options);
  const status = toText(payload?.status);
  if (status === "login") {
    throw new SignSessionError("login：小黑盒要求登录。请确认当前会话适用于 App 签到。");
  }
  if (status === "relogin") {
    throw new SignSessionError("relogin：小黑盒会话已失效。请在官方客户端重新登录，再更新本地会话。");
  }
  if (status !== OK_STATE || !Array.isArray(payload.result?.task_list)) {
    throw new Error("无法读取签到任务列表。");
  }
  return payload.result;
}

module.exports = { PATH_LIST, SignSessionError, fetchSignTaskList };
