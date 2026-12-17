# 🦞 龍蝦辦公室 AI（Lobster Office AI）

像素風多 AI 群組自主開發虛擬辦公室 PWA — 專為 **Windows 電腦 App** 與 **Android 手機 App** 雙端即時雲端同步設計。

## ✨ 核心功能
- **原創像素龍蝦辦公室**：5 大功能區（咖啡休息區、群組會議桌、工程師開發工位、雲端伺服器機房、Bug 排查角落）＋辦公室小貓＋可點擊「昨日小記」海報牆。
- **自由切換 8 大 AI 引擎 + 免 Key 展示模式**：
  - Google Gemini (`aistudio.google.com/apikey`)
  - Anthropic Claude (`console.anthropic.com`)
  - OpenAI GPT (`platform.openai.com/api-keys`)
  - **xAI Grok** (`console.x.ai`)
  - **Grok Bot**（支援 xAI Responses API 內建 Web + X 搜尋工具，或自訂 Bot Endpoint）
  - **Manus AI**（`api.manus.ai/v1/tasks` 非同步代理任務派工與輪詢回報）
  - **OpenRouter**（一把 Key 呼叫全部 AI：`openrouter.ai/keys`）
  - DeepSeek (`platform.deepseek.com/api_keys`)
- **自主專案開發迴圈**：會議討論 → 任務拆解 → 系統架構 → 撰寫程式碼 → QA 審查抓 Bug → 自動修復 → 雲端同步 → 自動產出「昨日小記」與一鍵匯出 ZIP。
- **跨裝置安裝與即時同步**：採用 Firebase（Auth + Firestore + Hosting）與 PWA 規格，Windows Chrome/Edge 與 Android Chrome 均可一鍵安裝成桌面獨立 App，並支援 Web Crypto AES-GCM PIN 碼加密同步 API Key。

## 🚀 本地啟動與部署至 Firebase

```bash
npm install
npm run dev
```

### 一鍵部署到你的 Firebase 專案（Spark 免費版即可）
1. 至 [Firebase Console](https://console.firebase.google.com/) 建立專案，開啟 **Authentication（Google 登入）** 與 **Cloud Firestore**。
2. 複製 `.env.example` 為 `.env` 並填入你的 Firebase Web App 設定（或部署後直接在 App 內的「AI 帳號中心 → Firebase 雲端雙端同步」貼入）。
3. 執行建置與部署：
```bash
npm run build
npx -y firebase-tools@latest deploy --project <YOUR_FIREBASE_PROJECT_ID>
```
部署完成後，在 Windows 電腦與 Android 手機打開 `https://<YOUR_FIREBASE_PROJECT_ID>.web.app` 即可一鍵安裝成 App！
