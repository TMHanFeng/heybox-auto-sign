const assert = require("node:assert/strict");
const http = require("node:http");
const { test } = require("node:test");
const { HttpClient } = require("../src/core");
const { HeyboxAppClient } = require("../src/heybox");
const sign = require("../heybox_sign");

test("HTTP and invalid JSON errors omit response bodies and signed URLs", async (t) => {
  const marker = "fixture-private-value";
  const server = http.createServer((request, response) => {
    if (request.url.startsWith("/failure")) response.statusCode = 401;
    response.end(marker);
  });
  server.listen(0, "127.0.0.1");
  t.after(() => server.close());
  await new Promise((resolve) => server.once("listening", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const client = new HttpClient();
  await assert.rejects(client.get(`${base}/failure`), { message: "HTTP错误 401" });
  await assert.rejects(client.get(`${base}/ok?hkey=${marker}`), { message: "JSON解析失败" });
});

test("sign-in reports an expired session from the task list without echoing the response", async (t) => {
  const pkey = Buffer.from("fixture_12345").toString("base64url");
  const cookie = `pkey=${pkey};x_xhh_tokenid=fixture-private-value;`;
  const previousCookie = process.env.heybox_ck;
  const previousCode = process.exitCode;
  t.after(() => {
    process.exitCode = previousCode;
    if (previousCookie === undefined) delete process.env.heybox_ck;
    else process.env.heybox_ck = previousCookie;
  });
  process.env.heybox_ck = cookie;
  t.mock.method(HeyboxAppClient.prototype, "requestHkey", async () => ({ version: "fixture", build: "1" }));
  t.mock.method(HeyboxAppClient.prototype, "getJson", async () => ({ status: "relogin", msg: cookie }));
  const logs = t.mock.method(console, "log", () => {});

  await sign.run();
  const output = logs.mock.calls.flatMap(({ arguments: args }) => args).join("\n");
  assert.equal(process.exitCode, 1);
  assert.match(output, /relogin：小黑盒会话已失效/);
  assert.doesNotMatch(output, /pkey=|fixture-private-value/);
});
