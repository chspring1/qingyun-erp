# 轻云 ERP

一套面向小团队的**绿色版桌面 ERP**：Electron 客户端 + 本地 SQLite + 配置驱动，解压即用，无需安装数据库或运行环境。

## 功能

| 模块 | 说明 |
|---|---|
| 进销存 | 商品/仓库档案、采购入库/退货、销售出库/退货、调拨、盘点、库存流水、安全库存预警 |
| 财务管理 | 应收应付自动生成、收付款核销、费用支出、收支流水、经营利润简表 |
| 生产制造 | BOM、生产工单、领料、成品入库，库存自动联动 |
| 客户供应商 | 统一档案，客户/供应商双重身份，自定义字段 |
| 配置驱动 | 模块开关、单据编号规则、自定义字段、状态流转、公司信息 |
| 实用功能 | 单据打印模板、Code128 条码与扫码录入、CSV/JSON 导出、全量备份还原 |

## 技术栈

- Electron 35 + React 19 + Vite 6 + TypeScript
- Node 内置 `node:sqlite`（`DatabaseSync`），无原生模块编译
- electron-builder 打包 Windows 免安装目录

## 目录结构

```
.
├── erp-portable/        # 源码工程
│   ├── src/
│   │   ├── main/        # 主进程：数据库、业务规则、IPC
│   │   ├── preload/     # contextBridge 安全接口
│   │   ├── renderer/    # React 界面
│   │   └── shared/      # 配置类型与默认值
│   ├── package.json
│   └── vite.config.ts
├── 轻云ERP-公众号文案.md          # 通俗版推广文案
├── 轻云ERP-公众号文案-技术版.md   # 技术版推广文案
└── 轻云ERP-公众号文章.html        # 带内嵌截图的完整 HTML5 文章
```

## 本地开发

```bash
cd erp-portable
npm install
npm run dev      # 开发调试
npm run build    # 构建绿色版到 release-v11/
```

> 国内网络建议设置镜像：
> `npm install --registry=https://registry.npmmirror.com`
> `ELECTRON_BUILDER_BINARIES_MIRROR=https://npmmirror.com/mirrors/electron-builder-binaries/`

> 本会话环境含有 `ELECTRON_RUN_AS_NODE=1`，直接启动 exe 会被当成 Node 运行，需用 `env -u ELECTRON_RUN_AS_NODE` 清除。

## 使用说明

- 首次启动自动载入演示数据；正式使用前到「系统设置 → 数据管理」点“清空业务数据”。
- 数据写在 exe 同目录 `data/erp.db`，拷贝整个目录即可迁移。
- 当前版本 v1.1.0 为单机版，不支持多人同时在线。

## 打包产物

绿色版 zip 约 117 MB，超过 GitHub 单文件 100 MB 限制，因此未纳入版本库。按上述 `npm run build` 即可本地生成，或单独通过 GitHub Releases 上传。

## 推送到 GitHub

本地已配置好 `origin`（`git@github.com:chspring1/qingyun-erp.git`）与一键推送脚本。首次需要先把本机 SSH 公钥添加到 GitHub：

```bash
cat ~/.ssh/id_ed25519.pub
```

之后在仓库根目录任选一种方式推送：

```bash
git pp                       # 默认提交信息
git pp "fix: 修复库存计算"    # 自定义提交信息
git sync                     # 同上
./push.sh                    # 直接跑脚本
push.bat                     # Windows 双击或命令行
```

脚本会自动 `git add -A` → 有变更则 `commit` → `git push -u origin main`。`git pp` / `git sync` 在任意子目录都能用。
