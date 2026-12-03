# 部署 Tarot AI

## Vercel

1. 将源码根目录提交到 GitHub 目标分支。根目录包含 `package.json`、`vercel.json` 和 `api/ai.js`。原版 `api/index.py` 已移入 `tarot-backend/legacy-vercel.py`，更新原仓库时一并提交这项移动。
2. 在 Vercel 导入 GitHub 仓库，或打开已关联该仓库的原项目。框架选 **Vite**，运行时选 Node.js **22.x** 或 **24.x**。构建命令是 `npm run build`，输出目录是 `dist`。仓库中的路由重写支持直接进入页面和刷新，`/api/ai` 由 Vercel Node.js 函数处理。
3. 无需配置环境变量即可部署演示版。部署完成后，打开 Vercel 提供的 HTTPS 地址，检查首页、`/library`、`/history`、`/settings` 的刷新，以及抽牌、规则解读和预设示例。若用于公开作品集，确认 Vercel 的部署保护允许访客访问生产地址。
4. 如需使用管理员密钥，在 Vercel 的 **Environment Variables** 配置下列变量，并重新部署。访客可在「AI 设置」中选择相应服务商及模型，留空自带 API Key，再测试和保存配置。
5. 使用真实模型前完成一次连接测试、一次流式解读和一次多轮追问。服务商可能按模型、账户、额度和区域限制接口调用。

[Vercel 的 Vite 与 Functions 部署文档](https://vercel.com/docs/frameworks/frontend/vite)

## 环境变量

本机开发把 `.env.example` 复制为 `.env.local`，修改后重启开发或预览进程。将密钥填入服务端变量。Vite 会将带 `VITE_` 前缀的变量暴露给浏览器，因此这些凭据变量应沿用下表名称。

| 环境变量 | 作用 |
| --- | --- |
| `TAROT_ENABLE_SERVER_KEYS` | 默认 `false`。设为 `true` 后允许代理使用管理员密钥。公开演示站可保持默认设置，访客仍可在受信任的站点使用自己的密钥。 |
| `DEEPSEEK_API_KEY`、`DASHSCOPE_API_KEY`、`OPENAI_API_KEY`、`SILICONFLOW_API_KEY` | 对应官方服务端密钥。只发给对应的官方 API 根地址。 |
| `TAROT_AI_ALLOWED_URLS` | 自定义 HTTPS API 根地址白名单，多个地址用逗号分隔。使用与设置页一致的地址，如 `https://gateway.example.com/v1`。拒绝跟随重定向。 |
| `TAROT_COMPATIBLE_BASE_URL`、`TAROT_COMPATIBLE_API_KEY` | 管理员指定的 OpenAI-compatible 默认根地址和可选服务端密钥。访客使用自己密钥时，授权地址还可以来自上面的白名单。 |
| `TAROT_SERVER_KEY_REQUESTS_PER_MINUTE` | 管理员密钥请求每 IP、每实例的限速，默认每分钟 6 次。公开启用计费密钥时，请结合服务商额度与部署平台的全局限流使用。 |
| `TAROT_ENABLE_LOCAL_OLLAMA` | 可在本机开启。Ollama 需在同一台机器运行，默认 API 根路径为 `http://127.0.0.1:11434/v1`，模型填写本机已安装的模型名。Vercel 函数无法访问访客机器的 Ollama 回环地址。 |

| 服务商 | 默认模型示例 | 需要 |
| --- | --- | --- |
| DeepSeek | `deepseek-flash` | 自带密钥或已授权的服务端密钥 |
| 通义千问 / DashScope | `qwen-plus` | 自带密钥或已授权的服务端密钥 |
| OpenAI | `gpt-4.1-mini` | 自带密钥或已授权的服务端密钥 |
| SiliconFlow | `deepseek-ai/DeepSeek-V3` | 自带密钥或已授权的服务端密钥 |
| OpenAI-compatible | 在设置中输入 | 支持 Chat Completions 的已授权网关及其凭据 |
| Ollama | `qwen2.5:7b` | 本机运行 Ollama 和模型，开启本机代理 |

自带密钥仅保留在当前页面会话的内存中，浏览器刷新后需重新填写。历史、收藏和非敏感的模型偏好仍保留在浏览器内。遇到模型限额、超时或结果结构错误时，解读界面会显示失败原因及同副牌的规则解读。规则解读和预设示例明确注明来源。

[DeepSeek API](https://api-docs.deepseek.com/) · [OpenAI Chat Completions](https://developers.openai.com/api/reference/resources/chat) · [Ollama OpenAI 兼容接口](https://docs.ollama.com/api/openai-compatibility)

## 纯静态托管

在域名根路径发布 `dist/` 可以运行牌库、抽牌、预设示例、规则解读和浏览器历史。主机需要单页路由回退规则。若挂载到项目子路径，需要为应用的静态资源、路由和代理地址配置统一前缀。

GitHub Pages 等纯静态主机需独立的服务端或 Serverless 代理来保管管理员密钥并转发模型请求。Vercel 配置已包含完整功能所用的同源代理。