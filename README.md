<div align="center">

<img src="assets/logo.svg" alt="Aurora Dock Logo" width="84" />

# 极光磁吸 · Aurora Dock (`agy-aurora-dock`) · `v0.3.1`

**Zero-Enable Ephemeral CDP 驱动的 Google Antigravity 桌面级灵动视觉增强插件**

120fps 磁吸悬浮滑块 · 4 套光学流光主题 · 3 档 240Hz 弹簧手感 · 3D 彩虹棱镜停止球 · 运行中对话星轨与 SQLite 底层模型角标

**简体中文** · [English](./README.en.md) · [MIT License](./LICENSE)

</div>

---

## ✨ 核心特性

- **120fps 磁吸悬浮滑块 (`dockEnabled`)**
  - 为 Antigravity 左侧边栏条目提供零 `backdrop-filter`、纯 GPU 合成的跟随浮块与指尖高光，固定 `240Hz` 子步长积分保证高刷/低刷屏幕手感一致。
  - 内置三档物理阻尼曲线：
    - `silky`（丝滑绸缎）：慢阻尼液态滑行，零回弹顺滑落位。
    - `snappy`（极速锁位）：高刚度弹簧直达，干脆利落。
    - `bouncy`（Q 弹果冻）：超距追赶、明显过冲压扁与急折返刹车回弹。
- **4 套光学流光主题 (`auraTheme`)**
  - `comet`（白金彗星，默认）：冰蓝 + 铂白 + 星紫的冷冽彗尾流光。
  - `siri`（液态极光）：苹果风格多段柔和虹彩流动光带。
  - `aurora`（极光丝绒）：翡翠绿、青蓝与紫粉交织的极光丝绒。
  - `prism`（水晶棱镜）：高饱和全光谱色散棱镜光环。
- **运行中聊天框彩虹流光 (`composerAuraEnabled`)**
  - 仅在对话任务实际运行期间点亮输入框外环流动光谱边框，支持 `0.5× ~ 2.5×` 流速与 `0.15 ~ 0.85` 外晕强度实时调节。
- **3D 彩虹棱镜停止球 (`prismOrbEnabled`)**
  - 将生成期间的取消按钮重塑为双环逆旋晶体棱镜停止球。
- **左侧对话星轨 + SQLite 模型角标 (`sidebarRunEnabled`)**
  - 使用 Node.js 内置 `node:sqlite` 直接以只读/不可变方式解析会话 Protobuf `gen_metadata`，在侧边栏运行中对话旁点亮双星轨图标并实时展示当前底层运行模型名称。
- **Zero-Enable Ephemeral CDP 零侵入共存架构**
  - **绝不修改 `app.asar`**、**绝不改写 `~/.gemini/config/config.json`**、**绝不强杀重启客户端**。
  - 通过本地环回 CDP 连接完成注入后立即关闭 WebSocket，可与 `agy-wallpaper-prism` 等桌面增强插件和平共存。
- **独立 Sidecar 控制台 + 紧急一键剥离**
  - 提供右侧 Auxiliary Pane 控制台（[Aurora Dock](sidecar://agy-aurora-dock/aurora_dock/)），内置实时光带预览条、模块独立开关、窗口挂载计数与一键恢复默认。
  - 在任何工作台窗口按 **`Ctrl + Alt + Shift + A`** 即可紧急剥离全部注入效果并恢复原生外观。

---

## 📦 安装与前置条件

> 运行环境要求：**Node.js >= 22.0.0**（使用内置 `node:sqlite` 与原生 `WebSocket`，零外部 npm 依赖）。

### 方式一：通过 AGY Market 安装（推荐）
在 **AGY Market** 侧边栏搜索 **Aurora Dock**，或点击「链接添加」粘贴本仓库地址：
`https://github.com/CXYY5688/agy-aurora-dock`

### 方式二：手动安装
1. 将本仓库下载或克隆到 Antigravity 全局插件目录：
   - **Windows**：`%USERPROFILE%\.gemini\config\plugins\agy-aurora-dock`
   - **macOS / Linux**：`~/.gemini/config/plugins/agy-aurora-dock`
2. 确保 Antigravity 启用了本地调试端口（默认自动读取 `DevToolsActivePort` 或回退探测 `127.0.0.1:9339`；若未开启，可在启动参数中添加 `--remote-debugging-port=9339`）。
3. 在 Antigravity 右侧边栏打开 **Aurora Dock** 面板即可自动注入生效。

---

## 🛠️ CLI 控制与诊断 (`cli.mjs`)

插件零外部依赖，可在插件根目录直接运行 CLI：

```bash
# 查看 CDP 连通性、已挂载窗口实时状态与近期 SQLite 模型缓存
node cli.mjs status [--json]

# 运行完整环境与端口自检
node cli.mjs doctor [--json]

# 立即将 Aurora Dock 注入当前所有 Antigravity 工作台窗口
node cli.mjs inject

# 从所有工作台窗口干净剥离并恢复原生外观
node cli.mjs strip

# 重置参数为默认值并重新注入
node cli.mjs reset
```

---

## 📂 目录结构

```text
agy-aurora-dock/
├── plugin.json                     # Antigravity 原生插件清单
├── agy-market.json                 # AGY Market 商店扩展元数据
├── cli.mjs                         # 零依赖 CLI（status / doctor / inject / strip / reset）
├── assets/
│   └── logo.svg                    # 插件图标
├── sidecars/aurora_dock/
│   ├── sidecar.json                # Auxiliary Pane Sidecar 清单
│   ├── main.mjs                    # 本地 HTTP 控制服务与自动热注入守护
│   ├── cdp-bridge.mjs              # Zero-Enable Ephemeral CDP 环回桥
│   ├── model-reader.mjs            # 只读 node:sqlite + Protobuf 模型解码器
│   ├── host-inject.js              # 零依赖 GPU 物理动效与光学流光宿主引擎
│   └── studio.html                 # 右侧控制台界面（含实时光带预览）
├── skills/aurora-dock/SKILL.md     # Antigravity 技能指引
├── test/aurora-dock.test.mjs       # node:test 自动化单测
├── README.md
├── README.en.md
└── LICENSE
```

---

## 📝 更新日志

### `v0.3.1`
- **修复切换模型后侧边栏模型角标显示滞后与小数版本号截断**：
  - 引入基于 SQLite `turnIdx` 基线对比的优先级仲裁，切换前台模型后在新回合尚未落库前不再被上一轮的 `gen_metadata` 覆盖，待新回合真实写入更高 `turnIdx` 后再无缝交接给 SQLite。
  - 修复 `readForegroundModel()` 解析 `aria-label` 时在第一个 `.` 处截断的问题，完整保留 `Claude Sonnet 5.5 (Medium)`、`Gemini 3.1 Pro (High)` 等含小数点的模型名。

### `v0.3.0`
- **新增 `cli.mjs doctor` / `reset` 与 `--json` 输出**：一键排查 Node.js 版本、`DevToolsActivePort`、CDP 窗口、配置与 SQLite 会话目录。
- **控制台新增实时光学预览条与窗口挂载计数**：`studio.html` 顶部显示 `已挂载 / 总窗口数`，新增「恢复默认」与实时流光速度/外晕预览条及操作回执。
- **完善商店与工程规范**：补全 `plugin.json` 元数据、`agy-market.json`、中英双语 README、MIT 协议与 `node:test` 单元测试；移除技能文件中的个人绝对路径。

### `v0.2.6`
- 统一 240Hz 固定步长物理积分，显著拉开 `silky` / `snappy` / `bouncy`（超距追赶、着陆压扁、急折返刹车）三档手感差异；新增 4 套光学流光主题（默认 `comet`）。
