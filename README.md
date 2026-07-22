# WeChat Clone - 微信界面复刻

一个使用纯 HTML/CSS/JavaScript 打造的微信手机界面高保真复刻版，支持 GitHub Pages 部署。

## ✨ 功能特性

- 🎨 **高保真 UI**：完整复刻微信 4 个主要 Tab 界面
  - 微信（聊天列表）
  - 通讯录
  - 发现
  - 我（个人中心）
- 📱 **手机外壳效果**：精美的手机边框和刘海屏设计
- 🔄 **实时交互**：
  - 底部 Tab 切换
  - 点击按压反馈效果
  - 实时更新的状态栏时间
  - 搜索弹窗
- 📐 **响应式**：在桌面端显示手机外壳，移动端自动全屏
- 🚀 **零依赖**：纯原生 HTML/CSS/JS，无需构建

## 🚀 GitHub Pages 部署

### 方法一：仓库 Settings 开启（推荐）

1. 将此仓库推送到 GitHub
2. 进入仓库 **Settings** → **Pages**
3. 在 **Build and deployment** 下，Source 选择 **Deploy from a branch**
4. Branch 选择 **main**（或 master），目录选择 **/ (root)**
5. 点击 **Save**
6. 等待约 1 分钟，访问 `https://<你的用户名>.github.io/<仓库名>/`

### 方法二：本地预览

直接用浏览器打开 `index.html` 即可。

## 📁 项目结构

```
.
├── index.html    # 主页面（包含所有 CSS 和 JS）
└── README.md
```

## 🎯 界面截图

- 微信聊天列表页
- 通讯录列表页（含字母索引）
- 发现页（朋友圈、视频号、扫一扫等）
- 个人中心页
