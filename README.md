# Sahut

One inbox for many WhatsApp numbers and mailboxes. Add them as lines, then read, assign and reply to every chat from one place. Replies go out through the line the chat came in on.

![A customer who is waiting gets an answer and writes back, then the live page shows every conversation](docs/images/demo.gif)

<details>
<summary>The same on a phone</summary>

<img src="docs/images/demo-phone.gif" alt="The same steps on a phone" width="320">

</details>

<p>
  <a href="https://ko-fi.com/mustarishafiq"><img src="docs/images/ko-fi.png" alt="Support on Ko-fi" width="160"></a>
</p>

For numbers linked by QR code it uses the WhatsApp Gateway (a separate service) to talk to WhatsApp.

> Those numbers are linked the way WhatsApp Web is, which WhatsApp does not officially allow for automated clients. Use it for ordinary conversations; never for bulk or broadcast sending, or the number may be banned.

## Run locally

1. Start the gateway (`../whatsapp-gateway`): `npm start`, with `WA_GATEWAY_TOKEN` set in its `.env`.
2. In this folder:

```bash
composer install
npm install
cp .env.example .env   # set WA_GATEWAY_TOKEN to the gateway's token
php artisan key:generate
php artisan migrate
npm run build          # or: npm run dev
```

Run the scheduler too (every minute it checks the lines for alerts and fetches new email): `php artisan schedule:work`. In production, add the usual cron entry for `php artisan schedule:run`.

Herd serves it at http://sahut.test. Make the first account with `php artisan sahut:owner you@example.com`, sign in, open **Settings › Lines** (`/settings/lines`), add a number and scan the QR code from the phone (WhatsApp › Settings › Linked devices › Link a device).

To look around with made-up chats: `php artisan db:seed --class=DemoSeeder`. Then `php artisan demo:live` makes that shop's customers write and its team reply for half an hour, to watch on the **Live** page. It writes only to the demo lines and sends nothing.

To put it on a server, with a public demo beside it: [DEPLOY.md](DEPLOY.md).

## Official WhatsApp (Meta Cloud API)

The number must be registered on Meta's WhatsApp Business Platform. A number in use in the WhatsApp app usually has to leave it first, so try with a test number.

1. In the Meta app, note the phone number ID, the WhatsApp Business account ID and the app secret, and make a permanent token for a system user with `whatsapp_business_messaging` and `whatsapp_business_management`.
2. In **Settings › Lines › Add line › Official WhatsApp**, fill them in. Sahut checks them with Meta before saving.
3. Copy the callback URL and verify token it shows into the Meta app (WhatsApp › Configuration › Webhook) and subscribe to the fields `messages` and `standby`. `APP_URL` must be a public https address.

If another system (a bot, another inbox) answers on the same number, Meta sends its replies to Sahut only through `standby`, and only once the business allows it in Meta Business Suite › Conversation Routing:

- Accept the Meta Business Agents and Platform terms; the options below stay hidden until then.
- Keep the other system as the primary responder, so the bot goes on answering.
- Give Sahut's app **standby visibility**, so the other system's replies show in the Inbox as "Another app".
- Make Sahut's app the **escalation partner**. Otherwise Meta refuses replies from Sahut in chats the other system owns. A reply from Sahut then takes the chat over, and the other system stops getting its messages until the chat has been idle for 24 hours.

Replies sent before this was set up cannot be fetched.

Staff can write freely for 24 hours after the customer's last message. After that the reply box offers the account's approved text templates.

## Email

**Settings › Lines › Add line › Email**. New mail in the mailbox's inbox arrives as chats, one per thread; replies go out from the mailbox in the same thread, with the others kept in copy. Mail is never marked read, moved or deleted, and mail from before connecting is left out.

| Mailbox       | What it needs                                                                                                                                                               |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Gmail         | 2-Step Verification and an app password                                                                                                                                     |
| Mail hosting  | IMAP and SMTP server, port and password (cPanel › Email accounts › Connect devices)                                                                                         |
| Microsoft 365 | An Entra app with the application permissions `Mail.Read` and `Mail.Send` and admin consent. Limit it to the mailbox in Exchange, as these permissions cover every mailbox. |

To open tickets by themselves, turn on an auto-ticket rule for the line: its keywords are looked for in the subject and the text. Newsletters, bounces and out-of-office replies never open one, nor do senders blocked from a ticket's menu (listed in Settings, under Auto-tickets). The server must run the scheduler and be able to reach the mail servers (ports 993 and 465 or 587).

## Settings (`.env`)

| Name                           | Default                 |                                                                                          |
| ------------------------------ | ----------------------- | ---------------------------------------------------------------------------------------- |
| `WA_GATEWAY_URL`               | `http://127.0.0.1:3010` | Where the gateway listens                                                                |
| `WA_GATEWAY_TOKEN`             |                         | Same token as the gateway's `WA_GATEWAY_TOKEN`                                           |
| `WA_GATEWAY_WEBHOOK_BASE`      | `APP_URL`               | Address the gateway uses to post incoming messages here, if different from `APP_URL`     |
| `TELEGRAM_BOT_TOKEN`           |                         | Bot for line alerts when no WhatsApp number is online                                    |
| `ALERT_GRACE_MINUTES`          | `2`                     | How long a number must stay off before IT is told                                        |
| `ALERT_TIMEZONE`               | `Asia/Kuala_Lumpur`     | Time zone of the times written in alerts                                                 |
| `MCP_API_KEY`                  |                         | Optional fixed key for the AI gateway, besides the one made in Settings › Connections    |
| `MCP_API_KEYS`                 |                         | More accepted keys, comma-separated, for rotation                                        |
| `MCP_RATE_LIMIT`               | `60`                    | API requests per minute per key or token                                                 |
| `DEMO_MODE`                    | `false`                 | A public demo with made-up chats; see DEPLOY.md. Never where real chats are kept         |
| `TRUSTED_PROXIES`              |                         | The web server in front that handles https, or `*` when only it can reach Sahut          |
| `BACKUP_PATH`                  |                         | Folder for a nightly copy of the SQLite database                                         |
| `CHAT_SEND_TO_NUMBER_PER_HOUR` | `30`                    | Messages each line may send to a phone number through the API per hour (no bulk sending) |

## Public pages

`/privacy`, `/terms` and `/data-deletion` open without signing in, in the reader's language or the one in the link (`?lang=en`, `?lang=ms`). Give the `?lang=en` addresses to Meta (App settings › Basic) to take the app for official WhatsApp live. Set `LEGAL_COMPANY` and `LEGAL_EMAIL` in `.env`; the text is in `resources/views/legal`, and `updated` in `config/legal.php` is the date they show. Deletion requests are handled by hand: Sahut has no button for it yet.

## How it fits together

- **Lines** (`DeviceController`, `/settings/lines`): each QR-linked number is a gateway session `cc-<id>` with its own webhook secret. Adding or reconnecting a number registers the webhook and starts the session; the pairing dialog asks for the status every two seconds until the phone scans.
- **Incoming** (`GatewayWebhookController`): checks the `X-Sahut-Signature` HMAC (or `X-Nexus-Signature`, which older gateways send), files the message under its number and chat, stores media in `storage/app/private/media`, and ignores repeats.
- **Incoming, official WhatsApp** (`CloudWebhookController`, `WhatsAppCloud`): checks `X-Hub-Signature-256` with the line's app secret; also takes delivered, read and failed news.
- **Incoming, email** (`App\Services\Email\EmailFetcher`, `php artisan email:fetch` every minute): IMAP or Microsoft Graph, threaded by `Message-ID`, `In-Reply-To` and `References`.
- **Inbox** (`InboxController`): conversations by number, filter by Open / Mine / Done / All and by number; the page refreshes every 4 seconds. Opening a chat clears its unread count and marks it read on the phone.
- **Line alerts** (`LineMonitor`, `php artisan lines:check` every minute): a linked number that stays off past the grace period is reported once to a WhatsApp number or group, sent through any number still online; when none is online, or the gateway itself is down, to Telegram. Coming back is reported too. That number and the Telegram chat are set in **Settings › System** (`/settings/system`), with a test button and the latest alerts; the Lines page shows how many lines are up and where alerts go.
- **Replies** (`ReplySender`, used by `MessageController` and the API): text or one file (up to 16 MB) through the gateway, Meta or the mailbox. A failed send is shown in the reply box and not saved. Each reply records where it was written (`via`: app, api or ai).

## People and roles

There is no public sign-up. The first owner is made on the server with `php artisan sahut:owner you@example.com`; everyone else joins through an invite link from **Settings › Team**, which works once and for 7 days.

| Role  | Can do                                                                                               |
| ----- | ---------------------------------------------------------------------------------------------------- |
| Owner | Everything, and change anyone's role. There is always at least one.                                  |
| Admin | Lines, labels, auto-tickets, blocked senders, alerts and the AI connection; invite and remove agents |
| Agent | Read and reply to chats, tickets, reports, and their own account                                     |

When an existing database is upgraded, the oldest account becomes the owner and the others become agents.

## Settings

One page (`/settings`) lists everything with how it stands now. Account (details, language, appearance, password) and personal API tokens are your own; Lines, Team, Labels and tickets, the AI gateway and System are for owners and admins.

Older addresses (`/lines`, `/settings/alerts`, `/settings/tokens`, …) redirect to the new ones.

## Languages

Bahasa Melayu and English, picked per person in Settings or on the sign-in page; before that the browser decides. English text is the key and `lang/ms.json` holds the Malay, for both the server (`__()`) and the pages (`t()` in `resources/js/lib/i18n.ts`). Messages to customers are never translated.

## API and AI access (MCP)

Sahut has a versioned REST API at `/api/mcp/v1` that an AI gateway or automation tool can discover through its catalog. This app calls no AI itself.

1. In **Settings › Connections**, generate the MCP key (shown once; only its hash is kept).
2. In your AI gateway, enter Base URL = `APP_URL`, the key as API Key, and Catalog URL = `APP_URL/api/mcp/v1/catalog`.
3. Check: `curl -s -H "X-API-Key: <key>" http://sahut.test/api/mcp/v1/catalog`

| Endpoint                                       | What it does                                                                                                                  |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/mcp/v1/catalog`                      | Every endpoint, with parameters and examples                                                                                  |
| `GET /api/mcp/v1/summary`                      | Open, unread, waiting for reply, today's counts, lines                                                                        |
| `GET /api/mcp/v1/lines`                        | The lines (`channel`) and whether each is online                                                                              |
| `GET /api/mcp/v1/agents`                       | Staff, with their open chats (`handled_by_id` values)                                                                         |
| `GET /api/mcp/v1/alerts`                       | Line offline/online alerts, newest first                                                                                      |
| `GET /api/mcp/v1/messages`                     | New messages across chats after `after_id`, oldest first (`direction`, `line_id`, `include_groups`, `limit`)                  |
| `GET /api/mcp/v1/messages/{id}/media`          | Download a message's file (voice note, picture, document) as raw bytes; `attachment.download` in a message row gives the path |
| `GET /api/mcp/v1/conversations`                | Chats: `status`, `line_id`, `handled_by_id`, `unread_only`, `search`, `sort_by`, `sort_order`, `page`, `per_page`             |
| `GET /api/mcp/v1/conversations/{id}`           | One chat with its 20 latest messages                                                                                          |
| `PATCH /api/mcp/v1/conversations/{id}`         | `status` open/done, `handled_by_id`                                                                                           |
| `GET /api/mcp/v1/conversations/{id}/messages`  | Messages, newest first, paged                                                                                                 |
| `POST /api/mcp/v1/conversations/{id}/messages` | Send a text reply (`text`)                                                                                                    |
| `POST /api/mcp/v1/lines/{id}/messages`         | Send one text to a phone number from a line (`to`, `text`), in its existing chat or a new one; limited per line per hour      |

- **Who is calling.** `X-API-Key` is the AI gateway: it reads everything, can mark done and assign, and may reply only when **AI can reply** is on (off by default); its replies show as "AI assistant". `Authorization: Bearer <token>` is a staff member's personal token (made in **Settings › Connections**): it acts as that person and replies in their name.
- **Answers** use `{success, message, data, meta}`, errors `{success: false, message, errors}`, lists carry `current_page`, `last_page`, `per_page`, `total`. Rows name the staff member (`handled_by`) rather than carrying user-id fields, which the AI gateway drops. E-mail addresses are never returned.
- Every call is logged to `storage/logs/api-*.log` (request id, client, status, time; never the body), and limited per key or token (`MCP_RATE_LIMIT`). `GET /api/health` is the public up-check.
- **Automation tools** such as n8n can use the REST API with a staff token, or poll `/messages` for new messages.
- A new route must be added to `app/Mcp/Documentation/McpV1Endpoints.php`; a test fails when routes and catalog differ.

Checks: `php artisan test`, `npm run types:check`, `npm run check`.
