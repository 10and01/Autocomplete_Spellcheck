# 自动补全与拼写检查

这是一个离线演示项目：在浏览器里提供 Python 编辑器，集成 LSP 自动补全/诊断，并对注释与字符串做拼写检查。右侧面板展示后端本地存储的状态（symbols、diagnostics、completion pool、dictionary），便于理解数据流。

## 功能
- LSP（pyright）自动补全与诊断
- 注释/字符串拼写检查 + 本地词典
- 右侧面板实时可视化后端存储
- 前后端分离，离线可用

## 演示
![demo](demo.png)

## 运行环境
- Node.js 18+（已在 18/20 测试）

## 安装

```bash
npm install
```

可选：单独安装子项目依赖。

```bash
npm install --prefix backend
npm install --prefix frontend
```

## 开发运行

```bash
npm run dev
```

可选：分别运行后端与前端。

```bash
npm run dev --prefix backend
npm run dev --prefix frontend
```

## 访问地址
- http://localhost:5173

后端 WebSocket：
- ws://localhost:3001/lsp
- ws://localhost:3001/app

## 测试

```bash
npm test
```

## 词典扩展
在右侧面板的拼写诊断里点击 "Add"，即可把单词加入本地词典并广播给所有客户端。

## 目录结构（简要）
- backend/：后端服务（spellchecker/storage/WS）
- frontend/：前端应用（Vite + React + Monaco）
- backend/tests/：示例测试
"# Autocomplete_Spellcheck" 
