# Tarot AI · 塔罗自我探索

在牌与牌之间，探索内心的答案。Tarot AI 将韦特塔罗的象征、具体牌位和现代 AI 的结构化分析结合起来，帮助用户审视当下的选择。

[打开 Tarot AI 公开站点](https://tarot-divination-theta.vercel.app/)

## 体验

- 筛选和收藏 78 张韦特塔罗牌，查看正位、逆位、象征和领域牌义。
- 从单张、过去现在未来、现状挑战建议、关系、马蹄和凯尔特十字六种牌阵中选择。手动选牌后确认，解读和后续对话沿用同一组牌与牌位。
- 按整体主题、单牌、牌间关系、专项分析、行动建议和总结阅读结果。
- 从 DeepSeek、通义千问、OpenAI、OpenAI 兼容服务及可选本地 Ollama 中选择模型。
- 保存本地历史与追问、搜索和导入导出 JSON，或下载一份 Markdown。分享文本只包含牌面和牌位。
- 演示模式无需 API Key。可浏览全套牌、完成抽牌及本地规则解读，也可打开明确标记的预设 AI 示例。

## 本地运行

需要 Node.js 22.12+（22.x）或 24.x，以及 npm。

```bash
npm ci
npm run dev
```

打开终端给出的本地地址。默认进入演示模式。验证构建或预览生产产物：

```bash
npm test
npm run build
npm run preview
```

## 配置 AI

在「AI 设置」中选择服务商，填写模型名和授权的 API Base URL，再输入自带 API Key，或使用站点管理员配置的服务端密钥。测试连接后保存配置。服务商自带密钥仅保留在当前页面会话的内存，刷新后需要重新输入。模型请求由站点的同源函数转发。

开发者可将 `.env.example` 复制为 `.env.local`，按部署文档设置服务端环境。生产变量保存在 Vercel 项目设置。通过 AI 解读或追问时，模型服务商会收到用于生成内容的问题、牌阵及相关对话。

[部署步骤、环境变量与服务商说明](docs/deploy.md)

## 代码结构

| 路径 | 职责 |
| --- | --- |
| `src/app/` | React + TypeScript 界面、路由与交互 |
| `src/data/`、`src/tarot/` | 78 张结构化牌义、牌阵、抽牌、上下文与规则解读 |
| `src/ai/`、`server/`、`api/` | Prompt、输出校验、模型适配、流式消费与服务端中转 |
| `src/storage/` | 浏览器历史、收藏及旧记录兼容 |
| `public/cards/rws/` | 原仓库的 Rider–Waite–Smith 牌图 |
| `tests/` | 知识库、抽牌、模型调用及存储的自动化测试 |

原版静态实现和 Python 后端保存在 `tarot-frontend/` 和 `tarot-backend/`，供追溯。

[原项目分析与新版数据流](docs/architecture.md)

牌图沿用原项目中的 Rider–Waite–Smith 图像，由 Arthur Edward Waite 设计、Pamela Colman Smith 绘制。下载来源记录在原仓库的 `download_tarot.py`。 [Wikimedia Commons 牌组来源](https://commons.wikimedia.org/wiki/Category:Rider-Waite-Smith_tarot_deck_(Geldard))
