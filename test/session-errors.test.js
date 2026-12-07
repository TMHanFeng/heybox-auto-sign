const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const { test } = require("node:test");
const { HttpClient } = require("../src/core");
const { API_BASE, HeyboxAppClient, HKEY_API } = require("../src/heybox");
const sign = require("../heybox_sign");
const { main: session } = require("../scripts/session");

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

test("HTTP client honors the option to stop at a redirect", async (t) => {
  let redirected = false;
  const server = http.createServer((request, response) => {
    if (request.url === "/redirect") {
      response.writeHead(302, { Location: "/target" });
    } else {
      redirected = true;
    }
    response.end();
  });
  server.listen(0, "127.0.0.1");
  t.after(() => server.close());
  await new Promise((resolve) => server.once("listening", resolve));
  const url = `http://127.0.0.1:${server.address().port}/redirect`;
  await assert.rejects(new HttpClient().get({ url, followRedirect: false }), { message: "HTTP错误 302" });
  assert.equal(redirected, false);
});

test("session verify only reads App sign tasks and safely reports mixed account results", async (t) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "heybox-verify-test-"));
  t.after(() => fs.rmSync(directory, { force: true, recursive: true }));
  const source = path.join(directory, "candidate.txt");
  const ids = ["12345", "12346", "12347", "12348", "12349"];
  const contents = ids.map((id) => {
    const pkey = Buffer.from(`fixture_${id}`).toString("base64url");
    return `pkey=${pkey};x_xhh_tokenid=fixture-private-value;`;
  }).join("\n");
  fs.writeFileSync(source, contents);
  const get = t.mock.method(HeyboxAppClient.prototype, "get", async ({ url }) => {
    const requestUrl = new URL(url);
    if (requestUrl.origin === new URL(HKEY_API).origin) {
      return { result: { status: "ok", result: { hkey: "fixture", version: "test", build: "1" } } };
    }
    switch (requestUrl.searchParams.get("heybox_id")) {
      case "12345": return { result: { status: "ok", result: { task_list: [] } } };
      case "12346": return { result: { status: "login", msg: contents } };
      case "12347": return { result: { status: "relogin", msg: contents } };
      case "12348": return { result: { status: "ok", result: null } };
      default: throw new Error(contents);
    }
  });
  const post = t.mock.method(HeyboxAppClient.prototype, "post", async () => {
    throw new Error("unexpected write request");
  });
  const logs = t.mock.method(console, "log", () => {});
  const errors = t.mock.method(console, "error", () => {});

  assert.equal(await session(["verify", source]), 1);
  assert.equal(fs.readFileSync(source, "utf8"), contents);
  assert.equal(post.mock.callCount(), 0);
  assert.equal(get.mock.callCount(), ids.length * 2);
  for (const [index, { arguments: [request] }] of get.mock.calls.entries()) {
    const url = new URL(request.url);
    assert.equal(request.followRedirect, false);
    if (index % 2 === 0) {
      assert.equal(url.origin + url.pathname, HKEY_API);
      assert.equal(request.headers.Cookie, undefined);
    } else {
      assert.equal(url.origin + url.pathname, `${API_BASE}/task/list_v2/`);
      assert.match(request.headers.Cookie, /x_xhh_tokenid=fixture-private-value/);
    }
  }

  const output = logs.mock.calls.flatMap(({ arguments: args }) => args).join("\n");
  const stderr = errors.mock.calls.flatMap(({ arguments: args }) => args).join("\n");
  assert.match(output, /账号 1：签到任务列表可读取/);
  assert.match(stderr, /账号 2：login：小黑盒要求登录/);
  assert.match(stderr, /账号 3：relogin：小黑盒会话已失效/);
  assert.match(stderr, /账号 4：无法确认会话/);
  assert.match(stderr, /账号 5：无法确认会话/);
  assert.doesNotMatch(output + stderr, /pkey=|fixture-private-value|1234[5-9]/);

  fs.writeFileSync(source, contents.split("\n")[0]);
  assert.equal(await session(["verify", source]), 0);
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
