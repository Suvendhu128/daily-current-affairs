# Daily Current Affairs

A bilingual (English + Hindi) current-affairs dashboard for India, World, Technology and Business.

## Features
- Responsive news dashboard with category navigation
- RSS collection from configured publishers
- AI-generated English and Hindi summaries (OpenAI API)
- Browser text-to-speech for article summaries
- Daily multiple-choice quiz generated from collected articles
- Automatic refresh at 6:00 AM Asia/Kolkata time
- Source links on every article

## Run locally
1. Install Node.js 18 or later.
2. In this folder run `npm install`.
3. Copy `.env.example` to `.env` and add your OpenAI API key.
4. Run `npm start`.
5. Open `http://localhost:3000`.

Without an OpenAI key, RSS articles still load with short feed excerpts, but AI summaries and the generated quiz are unavailable. The frontend includes a small clearly-labelled demo fallback for previewing the interface.

## Automatic daily updates
The server uses node-cron and must remain running for the 6:00 AM IST schedule to execute. Deploy it to an always-on Node hosting service (or use a server scheduler). The `/api/refresh` POST endpoint can also be called by an external scheduler.

## Sources and editorial notes
RSS sources are configured in `server.js` under `FEEDS`. Check each publisher's terms and feed availability before production use. RSS availability, feed terms, article access, and geographic restrictions can change. The site links to original publishers and summarizes feed-provided text; it does not republish full articles. Summaries are AI-generated and should be checked against the linked original source, especially for fast-moving or consequential stories.

## Security
Keep `OPENAI_API_KEY` on the server in `.env` or your hosting provider's secret manager. Never put it in browser JavaScript or commit `.env` to source control.
