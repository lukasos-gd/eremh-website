# EREMH website

Static pages in `public/`, plus a small API in `functions/` that Cloudflare Pages runs for you.

| Page | Who | What |
|---|---|---|
| Home, Rulebook, Join & Support | everyone | public pages |
| Dashboard | logged in with Discord | your balance and rank |
| Leaderboard | logged in with Discord | richest members |
| Staff area | staff roles only | moderation log + session stats |

How data gets here: the **bot** sends moderation records, session info sheets and balances to `/api/ingest`
(protected by a secret), and the site stores them in a Cloudflare D1 database. The site never talks to the bot directly,
so the bot can stay on bot-hosting.net.

## Setup (about 20 minutes, all free)

**1. Discord login.** In the [Developer Portal](https://discord.com/developers/applications) open your bot's application →
*OAuth2* → *Redirects* → add `https://YOUR-SITE.pages.dev/api/auth/callback` (add your own domain's version later too).
Copy the **Client ID** and the **Client Secret** (press *Reset Secret* if you can't see it).

**2. Database.** Cloudflare dashboard → *Storage & databases* → *D1* → create a database called `eremh` →
open its *Console* and run everything in `schema.sql` (it has no comments and one statement per line, so it survives copy and paste).

**3. Site.** *Workers & Pages* → *Create* → *Pages* → *Connect to Git* → pick this repo.
Build command: leave empty. **Build output directory: `public`**. Deploy.

**4. Connect the pieces.** Your Pages project → *Settings*:
- *Bindings* → *Add* → *D1 database* → variable name **`DB`** → pick `eremh`.
- *Variables and secrets* → add (mark the first three as *Secret*):

| Name | Value |
|---|---|
| `DISCORD_CLIENT_SECRET` | the client secret from step 1 |
| `SESSION_SECRET` | a long random text, 40+ characters |
| `INGEST_SECRET` | another long random text (you'll paste it into the bot too) |
| `DISCORD_CLIENT_ID` | the client ID from step 1 |
| `DISCORD_GUILD_ID` | `1399391017727164577` |
| `STAFF_ROLE_IDS` | run `python3 tools/print_staff_roles.py path/to/config.py` and paste the output |

Then *Deployments* → *Retry deployment* so the new settings apply.

**5. Bot.** In the bot's `.env` add `SITE_INGEST_SECRET=` (same text as `INGEST_SECRET`). In `config.py` set
`SITE_URL = "https://YOUR-SITE.pages.dev"`. Restart the bot, then run `/site-sync` once (owner only) to send everything that already exists.
After that the bot sends new records by itself, and balances every 10 minutes.

**6. Discord invite / links.** Edit `public/assets/config.js`.

## If your site is a Worker (a `*.workers.dev` address) instead of Pages
The repo supports both. Cloudflare *Workers* don't run the `functions/` folder, so `src/worker.js` + `wrangler.toml` do the same job:
1. Open the D1 database `eremh` in Cloudflare and copy its **Database ID** (the long code at the top).
2. In `wrangler.toml`, replace `PASTE-THE-DATABASE-ID-HERE` with it. The `name` must be the same as your Worker's name.
3. Commit and push. Cloudflare rebuilds the Worker by itself.
4. The variables from step 4 above go in the Worker's *Settings → Variables and secrets*. The database comes from `wrangler.toml`, so you don't add a binding by hand.
The Discord redirect is then `https://YOURWORKER.YOURACCOUNT.workers.dev/api/auth/callback`.

## Staff tools and tickets (phase 3)
The site can ask the bot to do things: log a moderation (staff), open a ticket (members) and close a ticket (staff). The website puts each request in the `requests` table, and the bot (on bot-hosting) collects it every ~10 seconds through `/api/bot/pending`, does it in Discord, and reports back through `/api/bot/result`. Both routes use the same secret as `/api/ingest`.
- Run the new lines of `schema.sql` once in the D1 console (`live`, `requests`, `tickets`).
- No new variables are needed.
- The bot decides who may do what: only the `/moderate` roles can log moderations, only the ticket support roles can close tickets.
- The ticket questions live in `lib/forms.js`. If you change `TICKET_FORMS` in the bot, change them there too.

## Applications and the HR area

`apply.html` lets logged-in members apply (moderator application + any form HR made). `hr.html` is for people with the HR role: review/accept/deny, add an application for someone, make/open/close/delete forms. HR is the role `1551281688376643605` by default; to change it, add a Worker variable `HR_ROLE_IDS` (role IDs separated by commas). The bot does the real work (the website only asks), and re-checks the HR role. People who just got the role must log out and in again.

## SSU page

`ssu.html` (link "SSU" for people with the SSU role `1551576889275981844`, change with a Worker variable `SSU_ROLE_IDS`) lets them start, post a vote for, and end normal, snowball and Christmas sessions. The bot posts it in Discord exactly like the slash commands and re-checks the role. Log out and in again after getting the role.

## Who counts as staff
Anyone with a role listed in `STAFF_ROLE_IDS`. It's checked when someone logs in (their login lasts 6 hours), and the API checks it again on every staff request.
Change the list in Cloudflare and redeploy; people get the new access the next time they log in.

## Day to day
- Changed the rules in the bot? `python3 tools/build_rules.py path/to/cogs/rules.py`, commit `public/assets/rules-data.js`.
- Tests (no Cloudflare account needed): `node --no-warnings test/api.test.js`.

## Privacy / security notes
- Login only asks Discord for your name, avatar and your roles in this one server. Discord's login token is thrown away right after; only a signed 6-hour cookie is kept.
- The staff pages and moderation data are only served after the server has checked the signed cookie.
- Pages have a strict Content-Security-Policy (`public/_headers`): no inline scripts or styles, so keep it that way when editing.
- Balances and moderation records are personal data of server members. Keep the Cloudflare account protected with 2FA.
