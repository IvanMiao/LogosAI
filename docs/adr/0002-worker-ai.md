# ADR 0002 — Worker 内执行 Gemini 请求，按需增加 Python 计算服务

2026-12-11 · TypeScript 迁移已采纳。Python 扩展处于调研阶段，尚未部署。

## 决策

保留 [ADR 0001](0001-cloud-auth-and-reading-sessions.md) 的同源认证和数据边界。
Hono 继续负责公开路由、鉴权和错误处理。选段与精读在同一个 Worker 内调用
TypeScript 模块，省去独立 AI 服务和跨服务密钥转发。
最初使用原生 fetch 直连 Gemini。后续改用官方 SDK 的 Web 入口
`@google/genai/web`，由 SDK 负责生成请求和解析流式响应，Worker 保留
每次请求的密钥隔离、传输控制和业务事件转换。
共享代码放在 `packages/shared/src`，由 Vite 和 Wrangler 直接打包，各应用通过 npm workspaces 共用根目录的
锁文件。协议见[共享 AI 事件定义](../../packages/shared/src/ai-events.ts)及[后端路由测试](../../backend/tests/ai-routes.test.ts)，发布验证与回退见[运维文档](../ops.md#worker-ai-release-checks)。

当前任务以网络等待和文本处理为主。HTTP 流式响应在客户端保持连接期间没有固定的
总时长上限，CPU、内存和断线仍会限制任务。发布前需实测长推理的流式响应。
[Workers 资源限制](https://developers.cloudflare.com/workers/platform/limits/)

## 哪些需求值得引入 Python

| 需求 | 建议 | 验证重点 |
| --- | --- | --- |
| Gemini 编排、文本规则、简单分段 | 留在现有 Worker | 响应延迟、CPU 和内存 |
| 有现成 Python 算法且输入短，例如特定语言的分词 | 私有 Python Worker | 包能否导入，真实语料的 CPU、峰值内存和冷启动 |
| 依赖系统二进制、原生库或大文件，例如 Tesseract、Poppler | 展开为独立的 Cloudflare Container | 镜像大小、启动时间、实例上限、运行费用 |
| 离线质量评估或实验脚本 | 独立开发工具 | 无需开放线上接口 |

[Python Workers](https://developers.cloudflare.com/workers/languages/python/how-python-workers-work/)
在 Pyodide 中执行。先查[包兼容范围](https://developers.cloudflare.com/workers/languages/python/packages/)，
锁定依赖和兼容日期后做真实导入测试。原后端的 LangChain 依赖链包含 grpcio，
需逐项验证这些依赖在 Pyodide 中的兼容性。

## 轻量计算的最小验证方案

以下示例仅用于验证私有调用和坐标语义，不会给当前应用增加运行依赖。

1. 在独立目录运行 `uvx --from workers-py pywrangler init`，保留生成的
   `main` 和兼容日期，命名为 `logosai-compute`，启用 `python_workers`。
   将 `workers_dev` 和 `preview_urls` 设为 `false`，不配置公开路由或域名。
   [Python Worker 工具链](https://developers.cloudflare.com/workers/languages/python/)
2. 计算端只实现版本化的小接口。下例用 UTF-16 长度验证前端选段与 Python 的差异。
   后续若返回词边界，所有起止位置也应换算为 UTF-16 码元。

```python
import json
from urllib.parse import urlsplit
from workers import Response, WorkerEntrypoint


class Default(WorkerEntrypoint):
    async def fetch(self, request):
        if request.method != "POST" or urlsplit(request.url).path != "/v1/measure":
            return Response("Unknown operation", status=404)
        raw = await request.text()
        if len(raw) > 65536:
            return Response("Input too large", status=413)
        try:
            body = json.loads(raw)
        except ValueError:
            return Response("Invalid JSON", status=400)
        text = body.get("text") if isinstance(body, dict) else None
        if not isinstance(text, str) or not text:
            return Response("Invalid text", status=422)
        units = len(text.encode("utf-16-le", errors="surrogatepass")) // 2
        return Response(json.dumps({"units": units}), headers={"Content-Type": "application/json"})
```

3. 在主 Worker 的实验配置中新增
   `"services": [{ "binding": "PY_COMPUTE", "service": "logosai-compute" }]`，
   并给绑定类型增加 `PY_COMPUTE: Fetcher`。通过
   [HTTP Service Binding](https://developers.cloudflare.com/workers/runtime-apis/bindings/service-bindings/http/)
   调用私有服务。URL 仅供内部路由。鉴权与归属检查仍由主 Worker 执行。

```ts
async function measure(compute: Fetcher, text: string, signal: AbortSignal) {
  const body = JSON.stringify({ text });
  if (new TextEncoder().encode(body).length > 65536) throw new Error('Input too large');
  const response = await compute.fetch('https://compute.internal/v1/measure', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body,
    signal: AbortSignal.any([signal, AbortSignal.timeout(3000)]),
  });
  if (!response.ok) throw new Error('Compute failed');
  return z.object({ units: z.number().int().nonnegative() }).parse(await response.json());
}
```

4. 分别运行 `uv run pywrangler dev` 和主 Worker 的 `npm run dev`。在实验分支
   通过绑定调用，检查 `A😀中` 返回 4，覆盖无效 JSON、超限、超时和服务不可用。
   比较真实算法与纯 TS 实现的结果、延迟和资源消耗。若决定采用，先单独发布计算端，
   再发布带绑定的主 Worker。回退时先移除主端调用，再撤销绑定和计算服务。

不转发浏览器请求、Cookie、用户身份、D1 凭证或 Gemini Key。只传必要的片段。
计算失败时保留原文与用户笔记，允许独立重试。避免将文本或响应写入日志。

## 原生库和长任务

若 Pyodide 验证失败，使用[Containers 入门指南](https://developers.cloudflare.com/containers/get-started/)
的 Durable Object 方案。在独立计算 Worker 中声明容器镜像和 Durable Object 绑定，
由对象启动 Python 容器并转发固定端口的请求。主 Worker 继续使用相同的私有服务接口。
镜像内只安装需要的解析器，限制文件类型、页数、解压后大小、执行时间和并发，
配置空闲关闭。先核对[实例限制](https://developers.cloudflare.com/containers/platform-details/limits/)
及[付费计划和计费](https://developers.cloudflare.com/containers/pricing/)。

需要在浏览器断开后继续的批量 OCR 可单独设计异步任务。主 Worker 记录任务归属，
临时文件进入私有 R2，队列仅传任务 ID，消费者按任务 ID 幂等执行并记录结果。
对重复投递、失败重试、过期清理和跨账户读取做测试。当前迁移没有创建这些资源。
