const assert = require("node:assert/strict");
const { test } = require("node:test");
const { $, tools } = require("../src/core");
const { HeyboxAppClient } = require("../src/heybox");
const sign = require("../heybox_sign");

test("sign-only submits the daily check-in and skips share and time-limited tasks", async (t) => {
  const previousCode = process.exitCode;
  t.after(() => { process.exitCode = previousCode; });
  $.args = ["--sign-only"];
  t.mock.method($, "read_env", async (AccountClass) => {
    assert.deepEqual($.args, []);
    const pkey = Buffer.from("fixture_12345").toString("base64url");
    $.userList = [new AccountClass(`pkey=${pkey};x_xhh_tokenid=fixture-private-value;`)];
    return true;
  });
  t.mock.method(tools, "sleep", async () => {});
  t.mock.method(HeyboxAppClient.prototype, "requestHkey", async () => ({ version: "fixture", build: "1" }));
  let signed = false;
  const getJson = t.mock.method(HeyboxAppClient.prototype, "getJson", async (requestPath) => {
    switch (requestPath) {
      case "/task/list_v2/":
        return {
          status: "ok",
          result: {
            task_list: [{
              tasks: [
                { title: "签到", type: "sign", state: signed ? "finish" : "waiting" },
                { title: "分享帖子", state: "waiting", report_extra: { task_id: "1", task_type: "daily" } },
                { title: "限时任务", state: "waiting", report_extra: { task_id: "33", task_type: "time_limit" } },
              ],
            }],
          },
        };
      case "/task/sign_v3/sign":
        signed = true;
        return { status: "ok", result: { state: "waiting" } };
      case "/task/sign_v3/get_sign_state":
        return { status: "ok", result: { state: "ok" } };
      default:
        throw new Error("unexpected API request");
    }
  });
  const logs = t.mock.method(console, "log", () => {});

  await sign.run();

  assert.equal(process.exitCode, 0);
  assert.deepEqual(getJson.mock.calls.map(({ arguments: [requestPath] }) => requestPath), [
    "/task/list_v2/",
    "/task/list_v2/",
    "/task/sign_v3/sign",
    "/task/sign_v3/get_sign_state",
    "/task/list_v2/",
    "/task/list_v2/",
  ]);
  const output = logs.mock.calls.flatMap(({ arguments: args }) => args).join("\n");
  assert.match(output, /RESULT: sign=ok tasks=1\/1/);
  assert.doesNotMatch(output, /pkey=|fixture-private-value|IMEI=|分享帖子|限时任务/);
});
