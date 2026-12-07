# 部署到 GitHub Actions（云端每日自动签到）

本说明教你把小黑盒自动签到放到 GitHub 上，每天在云端自动运行，**电脑不用开机**。

> 核心思路：代码（含脚本）推到 GitHub，账号 cookie 以**加密 Secret** 形式存储，工作流运行时读取后执行 `heybox_sign.js`。cookie 永不进入代码仓库。

---

## 一、前置条件

- 本地已有可运行的 `heybox-auto-sign/` 项目（本目录）。
- 已有一个 GitHub 账号。
- 已有通过授权取得、与签到脚本兼容的 App 会话。请参阅 [README 的本地会话说明](README.md#使用本地会话文件)。

---

## 二、在 GitHub 上准备仓库（二选一）

### 方案 A：Fork 原项目（推荐，最干净）

1. 打开 [HM2899/heybox-auto-sign](https://github.com/HM2899/heybox-auto-sign)，点右上角 **Fork**。
2. 已有 fork 时直接使用自己的 fork，例如 `TMHanFeng/heybox-auto-sign`。

### 方案 B：新建空白仓库

1. GitHub 右上角 **+ → New repository**，建议 **Private（私有）**，仓库名随意（如 `heybox-auto-sign`）。
2. **不要**勾选 Initialize with README（保持空仓库）。
3. 由于本地是浅克隆，推送前建议补全历史：
   ```bash
   git fetch --unshallow
   ```

---

## 三、添加 Cookie 密钥（关键，必须做）

1. 进入你的仓库 → **Settings → Secrets and variables → Actions → New repository secret**。
2. Name 填：`HEYBOX_CK`
3. 由仓库管理员在 GitHub 的 Secret 界面管理会话。避免在终端、日志、提交或 PR 中显示会话内容。

签到返回 `relogin` 表示会话已过期。由本人在官方客户端重新登录后，使用已获授权的兼容会话更新 Secret。本地会话命令只操作本机文件。

---

## 四、推送代码

在项目目录确认 `git remote -v` 的推送目标是自己的仓库。代码变更推送到自己的分支并提交 PR。

---

## 五、开启并验证

以下步骤适用于决定启用定时签到的仓库。手动停用期间可通过 PR 的离线测试验证本地会话工具。

1. 仓库 → **Settings → Actions → General → Workflow permissions** 确认允许运行（默认即可）。
2. 仓库 → **Actions** 标签页，应能看到 `小黑盒每日签到` 工作流。
3. 点 **Run workflow** 手动跑一次验证：
   - 绿色 ✓ = 成功，日志里能看到 `签到: 已完成` 和 `完成: 1/1`。
   - 红色 ✗ = 检查 Secret 是否正确、cookie 是否过期。
4. 之后每天 UTC 01:30（北京 09:30）自动跑。

---

## 六、注意事项

- **定时精度**：GitHub cron 可能延迟几分钟。公开仓库连续 60 天无活动时，GitHub 可能自动停用定时任务。
- **私有仓库**：强烈建议 Private，避免 cookie 逻辑和账号暴露（即使 cookie 在 Secret 里，仓库公开也会增加风险）。
- **免费额度**：公开仓库 Actions 免费；私有仓库有每月额度，单脚本每日跑一次完全够用。
- **扩展**：想顺便自动领奖，可在工作流里再加一步 `node heybox_claim.js`（同样依赖 `HEYBOX_CK`）。
- **依赖外部签名服务** `hkey.qcciii.com`，若其不可用，签到会失败。
