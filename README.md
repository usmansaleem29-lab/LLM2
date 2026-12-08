# Groq Chat

A ChatGPT-style chatbot built with Next.js and the free Groq API.

**Features:** streaming replies, Markdown and code blocks with copy buttons, multiple chats saved in the browser, model picker, stop and regenerate buttons, mobile friendly.

## Run locally

1. Get a free API key at https://console.groq.com/keys
2. Install and configure:

   ```bash
   npm install
   cp .env.example .env.local
   # edit .env.local and paste your key
   npm run dev
   ```

3. Open http://localhost:3000

## Push to GitHub

```bash
git init
git add .
git commit -m "Initial commit"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/groq-chatbot.git
git push -u origin main
```

`.env.local` is git-ignored, so your key is never uploaded.

## Deploy on Vercel

1. Go to https://vercel.com/new and import your GitHub repository.
2. Framework preset: **Next.js** (detected automatically).
3. Under **Environment Variables**, add `GROQ_API_KEY` with your key.
4. Click **Deploy**.

## Change the models

Edit `lib/models.js`. Groq's lineup changes often, so check https://console.groq.com/docs/models for current model IDs. The first entry is the default, or set `GROQ_MODEL` to override it.

## Project structure

```
app/api/chat/route.js   Server route that calls Groq (keeps your key secret)
app/layout.js, page.js  App shell and home page
components/Chat.js      Chat UI, history, streaming
components/Message.js   Message bubble with Markdown rendering
lib/models.js           Model list
```
