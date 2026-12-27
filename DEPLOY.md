# Put Sahut on a server

One server can run two sites:

- **demo**, which anyone may open: every visitor gets their own copy of a made-up shop, and nothing is sent anywhere.
- **app**, your own Sahut with real chats.

They share nothing but the web server in front. You need a Linux server with 2 GB of memory (building needs it) and a domain name.

## 1. Point the names at the server

At the domain's DNS, add an `A` record for each site with the server's IP address, for example `demo-sahut` and `sahut`. Open ports 80 and 443 in the server's firewall.

## 2. Install

```bash
curl -fsSL https://get.docker.com | sh
git clone https://github.com/mustarishafiq/sahut.git && cd sahut
cat > .env <<'END'
COMPOSE_PROFILES=demo
DEMO_DOMAIN=demo-sahut.example.com
SAHUT_DOMAIN=sahut.example.com
END
docker compose up -d --build
```

The first build takes a few minutes. Certificates for https come by themselves once the names point here.

Only the demo runs until you change `COMPOSE_PROFILES` to `demo,app` and run the last line again.

## 3. Your own Sahut

Its settings go in `sahut.env` (the names are in the README's table), for example:

```bash
WA_GATEWAY_URL=http://host.docker.internal:3010
WA_GATEWAY_TOKEN=...
LEGAL_EMAIL=you@example.com
# To send "forgot password" emails:
MAIL_MAILER=smtp
MAIL_HOST=...
MAIL_PORT=587
MAIL_USERNAME=...
MAIL_PASSWORD=...
MAIL_FROM_ADDRESS=...
```

Make your account, then sign in and add a line:

```bash
docker compose exec sahut php artisan sahut:owner you@example.com
```

Official WhatsApp and email work without the WhatsApp Gateway; only numbers linked by QR code need it.

## Look after it

|                  |                                                                                                                                                                                                                                                                      |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Update           | `git pull && docker compose up -d --build`                                                                                                                                                                                                                           |
| See what it says | `docker compose logs -f sahut` (or `demo`)                                                                                                                                                                                                                           |
| Backups          | A copy of the database every night in `/data/backups`, the last seven kept. They are on the same server, so take them elsewhere now and then: `docker compose cp sahut:/data ./sahut-data` (chats, pictures and the key that opens saved passwords: keep it private) |

`/data/app.key` is made at the first start. Without it, saved mailbox and Meta passwords cannot be read again, so keep it with the backups.

## How the demo keeps to itself

`DEMO_MODE=true` turns on `config/demo.php`. The scheduler makes a fresh shop every ten minutes; `/demo` copies it for the visitor, and copies are deleted when they leave or after three hours (at most 300 at once). Replies are saved but not sent, all outgoing requests are faked, and uploads, passwords, API keys, new lines and the system page are refused (`LimitDemo`). Link to `https://<demo>/demo` to go straight in. Never set it where real chats are kept.
