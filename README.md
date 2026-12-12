# Local LLM Chat

A chat app for language models running on your own computer with [Ollama](https://ollama.com). It works with any chat model you install in Ollama, such as Qwen, Llama, Gemma, Mistral or DeepSeek. The setup steps below use Qwen3 as the example.

- **Private:** conversations stay on your machine.
- **More than a chat box:** web search, a calculator, chatting with your own documents, and file and image attachments.
- **Modern stack:** a React + TypeScript front end built with Vite, and a small Node.js server.

![Local LLM Chat in dark mode](docs/screenshot-dark.png)

<details>
<summary>Light mode</summary>

![Local LLM Chat in light mode, answering from a document](docs/screenshot-light.png)

</details>

## Features

| | |
|---|---|
| **Saved chats** | Kept in your browser. Search, rename and delete them, or export them all as JSON. A reply keeps generating if you switch to another chat. |
| **Tools** | The model can search the web, read web pages and use a calculator, if it supports tool calling. It always knows today's date. |
| **Your documents** | Add PDFs, text, Markdown or code files. They're indexed locally with an embedding model, and the most relevant passages are added to your questions. |
| **Attachments** | Attach, drag in or paste files and images. Images need a vision model, e.g. `qwen2.5vl`. |
| **Thinking** | For reasoning models such as Qwen3 or DeepSeek-R1, turn step-by-step reasoning on or off. See how long it thought, and expand it to read. |
| **Message actions** | Copy, edit & resend, regenerate and stop (Esc). |
| **Formatting** | Markdown, tables, syntax-highlighted code with copy buttons, and LaTeX math. |
| **Settings** | Light, dark or system theme. System prompt presets, temperature, and context window size (default 16K tokens instead of Ollama's 4K), plus a meter showing how full the context is. |

## Requirements

- [Ollama](https://ollama.com/download), running
- [Node.js](https://nodejs.org) 20.19+ or 22.12+
- A chat model, and optionally an embedding model for documents. For example, with Qwen3:

```bash
ollama pull qwen3:14b              # or qwen3:8b on GPUs with less than ~12 GB
ollama pull qwen3-embedding:0.6b   # for the "Docs" feature
```

### Choosing a model

Any chat model from the [Ollama library](https://ollama.com/library) works. Pick one from the model menu in the message box. The app asks Ollama what each model supports and turns features on to match:

| To use | The model needs | Examples |
|---|---|---|
| Web search, page reading, calculator | Tool calling (tagged `tools` on ollama.com) | `qwen3`, `llama3.1`, `mistral` |
| The Thinking toggle | Reasoning (tagged `thinking`) | `qwen3`, `deepseek-r1` |
| Image attachments | Vision (tagged `vision`) | `qwen2.5vl`, `gemma3` |

A model without tool calling still chats normally, but it can't search the web or use the calculator.

## Quick start

```bash
git clone https://github.com/<your-username>/local-llm-chat.git
cd local-llm-chat
npm install
npm start
```

`npm start` builds the app, then opens it at http://localhost:8000. Press Ctrl+C in the terminal to stop it.

| Command | What it does |
|---|---|
| `npm start` | Builds the front end, then starts the server and opens your browser. |
| `npm run dev` | Development mode: the page updates as you edit the files in `src/`. Restart it after editing `server/`. |
| `npm run serve` | Starts the server without rebuilding, using the last build. |
| `npm run build` | Builds the front end into `dist/`. |
| `npm run typecheck` | Type-checks the TypeScript. |

## Configuration

All settings are optional. Copy `.env.example` to `.env` and fill in what you need. `.env` is ignored by git.

| Variable | Default | What it does |
|---|---|---|
| `OLLAMA_HOST_URL` | `http://localhost:11434` | Where Ollama is running. |
| `PORT` | `8000` | Port for this app. |
| `NO_BROWSER` | | Set to `1` to stop the browser opening on start. |

### About web search

The app searches with [search100x](https://github.com/AdvRahulAR/search100x), which runs inside the server. It queries several free engines at once (DuckDuckGo, Bing, Mojeek, Wikipedia, Google News and others), then merges and ranks the results. It needs no key, but these engines sometimes rate-limit automated searches, so results can be uneven.

## How it works

```
React app (src/)  ──►  server/index.js  ──►  Ollama (localhost:11434)
                            │
                            ├──►  web search   (server/search.js: search100x)
                            └──►  page reader  (server/fetch-page.js)
```

- **The server** (`server/`) serves the built app, streams chat requests to Ollama, and provides the `/tool/search` and `/tool/fetch` endpoints that the model's tools call. In dev mode it runs Vite inside the same server, so the app has one port in both modes.
- **The chat loop** (`src/lib/engine.ts`) streams the reply and runs any tool calls the model asks for. It sends the results back to the model and repeats until the model answers.
- **Documents** (`src/lib/docs.ts`) are split into passages and embedded with Ollama. Retrieval uses cosine similarity, with a relevance cutoff tuned for `qwen3-embedding`. Another embedding model may need a different cutoff (`MIN_SCORE` in that file).
- **Storage** (`src/lib/db.ts`): chats and documents are kept in IndexedDB, and settings in localStorage.

### Security notes

- The server only listens on `127.0.0.1`, so other devices on your network can't reach it.
- It rejects requests that scripts on other websites send to it from your browser (it checks the `Origin` header).
- The page reader refuses `localhost` and private network addresses, including after redirects, so a malicious web page can't make the model probe your network.

### Privacy notes

- Chats and documents are stored in your browser's IndexedDB. Clearing the site's data deletes them.
- Prompts go only to your local Ollama. The exceptions are web searches and the pages the model chooses to read. Each search query is sent to several public engines at once (including DuckDuckGo, Bing, Brave, Mojeek, Wikipedia and Google News), and each page is fetched from its website.
- All libraries (KaTeX, highlight.js, pdf.js) are bundled, so the app makes no CDN requests and works offline. Web search is the only feature that needs internet.

## Project structure

```
server/
  index.js           HTTP server: Ollama proxy, tool endpoints, static files / Vite dev server
  config.js          Settings from environment variables / .env
  search.js          Web search (search100x)
  fetch-page.js      Safe page reader (blocks local and private addresses)
  html.js            HTML-to-text helpers
src/
  App.tsx            Layout and top-level state
  components/        Sidebar, MessageList, Composer, Markdown, dialogs…
  hooks/useChats.ts  Chat list, streaming updates, send / edit / regenerate / stop
  lib/               Ollama client, chat loop, tools, documents, storage, settings
  styles.css         Design tokens, light and dark themes
public/favicon.svg
index.html           Vite entry
.env.example         Optional settings: copy to .env
```

## License

[MIT](LICENSE)
