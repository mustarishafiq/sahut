# Design system

White panes on a pale green-grey ground, one typeface, and one green for main actions. The other colours are lively but always mean something: a line, a person, a label, a ticket's status. Never colour for decoration alone. Tokens live in `resources/css/app.css`.

## Colour

| Token                | Light     | Dark      | Use                                                        |
| -------------------- | --------- | --------- | ---------------------------------------------------------- |
| `--background`       | `#f3f7f5` | `#121415` | The ground, the menu included                              |
| `--card`             | `#ffffff` | `#1a1d1e` | Panes you work in                                          |
| `--foreground`       | `#1b1f1e` | `#ecefee` | Ink                                                        |
| `--muted-foreground` | `#5c6563` | `#9fa8a5` | Secondary text                                             |
| `--primary`          | `#08795a` | `#5fdcab` | Main actions, unread counts, sender names on own messages  |
| `--bubble-out`       | `#d9f2e6` | `#1c4a3b` | The team's own messages                                    |
| `--accent`           | `#e6f3ed` | `#22302c` | The picked row in a list                                   |
| `--lamp`             | `#f0b21c` | `#f2c14a` | Internal notes and things that wait, never unread messages |
| `--ok`               | `#12a06a` | `#4fd59d` | Connected                                                  |

Line colours: `cobalt`, `teal`, `plum`, `ember`, `moss`, `rose`, `lagoon`, `saffron` (`Device::COLORS`). Put `data-line="<colour>"` on an element and use `bg-(--line)`, `text-(--line)` or `bg-(--line-soft)` inside it. Use a line's colour for its dot (`LineDot`, or `LineChip` for the dot with the name) and its bars in Reports; the rows in Settings borrow the same colours for their icons. No borders or tabs down one side of a row, card or quote.

People get their own colour too, softer than line colours: a hue from their name (`hue()` in `lib/chat.ts`), set as `style="--who: <hue>"` with `data-who`, read through `text-(--who-ink)` and `bg-(--who-soft)`. Avatars and sender names in group chats use it, so who said what reads at a glance. Labels are chips in a soft colour from their name, the same way. A customer whose picture the team added (`Avatar photo`) shows that instead of initials everywhere in the Inbox; a group shows people.

Tickets: "#12" with a status icon (open: filled dot, waiting: clock, resolved: check), and a priority badge where only High and Urgent take the destructive colour, so the eye goes to what is pressing. In a chat the ticket sits in a thin bar under the header; on a list row it shows only when High or Urgent, as a line of red words. Statuses are Open, Waiting and Resolved; a waiting ticket goes back to Open when the customer replies. Types are Order, Delivery, Payment, Complaint and Other. The Tickets page is a board of three columns, Open, Waiting and Resolved (the last seven days). A card moves by dragging or from its menu, which also deletes a ticket opened by mistake and, for owners and admins, blocks its sender from opening more (the bar in a chat has the same); a card opens its chat; there is no separate ticket screen. On a phone the columns are three tabs. Each column's ground has its status colour: blue for ours to do, amber for theirs, green for done.

The Inbox keeps to what a person needs to answer. A list row is the customer's picture (48px) with the line's dot on its edge, the name, the time and the last message; labels, the ticket number and who handles it wait inside the chat. Three tabs (Open, Mine, Done); the rest (mentions, all chats, line, label) is behind the one "Filter" button, a panel with words to tap, and what narrows the list shows as chips that drop it. An unseen mention says so in a lamp-coloured row above the list. The chat header has the customer, "Done", and one menu for the rest, in words; who handles the chat has its own line with "Take" and "Change" where the header is narrow. No rows of icons.

The customer panel sits to the right of a chat on wide screens and opens as a sheet on smaller ones; the customer's name in the chat header, or "Customer details" in its menu, shows and hides it (remembered on wide screens). On top is a banner made from their picture, or in their own colour, with the picture on it and "Add a picture"; the labels are here too. Its details belong to the phone number, not the chat, so they follow the person to every line; group chats have none. "Full history" leads to the customer's own page.

Today is the first page: how many customers wait for an answer, then who they are, longest wait first, with a bar that fills towards an hour and turns red past the target. Beside it: what is yours (mentions and tickets), the day so far, and who has how many open chats. "Take" assigns a chat without leaving.

Live is the page to keep open, on a desk or a TV on the wall: a tile for each chat going on, with its last messages as they come in. Those waiting come first, longest first, with one clock each: amber, then solid red past the target. That clock is the only loud thing in a tile. Answered chats follow with a check and stay for three hours. The team stands above as faces: a green light for who replied lately, a red number for who has customers waiting. "Full screen" hides the menu and keeps the screen awake. The page asks `/live/pulse` every two seconds and loads again only when something changed; when the server is out of reach the clock says so.

Customers lists people, not chats: one row per phone number or email address however many lines they used. A customer's page has what the team knows on the left and, on the right, everything that happened, newest first.

Reports ask four questions: how fast do we answer, how busy is it, who does the work, what do they need. Each is one row, with the answer as one figure that starts a sentence and its change on the left, and the picture behind it on the right. No tiles. Charts are drawn by hand (`components/reports/charts.tsx`, no chart library), with a tooltip on hover. Reply times are medians, counted around the clock, in Malaysia time (`config/reports.php`).

Settings is one page of rows, each saying how the thing stands now, so most visits end there; a row that needs attention says so in red. The pages behind it are Account, Lines, Team, Labels and tickets, Connections and System, each with a way back on top.

Settings › System lists what the server still needs, grouped, one row per check: a red cross for what is broken, a lamp-coloured warning for what to look at, a dashed circle for optional things not set up, a green check for the rest. Every row that is not fine says how to fix it, with settings and commands as code that selects in one click. A summary line on top counts what is left, with "Check again".

Pictures in a chat open in a lightbox over the Inbox, not a new tab: a near-black scrim so the picture reads true, who sent it and when, "2 of 5" with arrows (and ← →) through the chat's pictures, download and open-in-new-tab, the caption below. A click on the picture shows it at full size; Esc or a click beside it closes. Stickers stay in the bubble.

Voice notes: when the reply box is empty its send button is a microphone. Recording turns the box into a red-edged bar: delete (Esc), a pulsing red dot with the time, send (Enter). The note goes out like any reply, with a clock until WhatsApp has it, and plays as a voice note there (the server makes it Ogg Opus with ffmpeg). Opening another chat or switching to Note throws a recording away.

Internal notes are set apart from messages in the lamp colour: a centred card with a lock, "Note by …", and @mentions highlighted. The reply box turns lamp-coloured in Note mode, so nobody mistakes a note for a reply.

Emails are cards, not bubbles (`components/chat/email.tsx`): full width on the ground. The subject stands above the first one, and again only where it changes. Each card has the sender with their address, To, Cc and the time, then the text, the attachments as chips, and earlier quoted text folded under "Earlier text"; the team's own emails carry the outgoing tint. In the list the subject comes before the preview. The reply box says who the reply goes to ("To … · Cc …"); Enter makes a new line there and Ctrl or ⌘ + Enter sends, as an email is longer than a chat message and cannot be unsent. It has no microphone.

"Add line" is one dialog for every kind of line. Its top is the name plate: the start of the new line's card, with the name typed straight onto it. Below it the kind is picked in place and its fields follow; changing the kind keeps the name and colour. The dialog hangs from the top of the screen, so it grows downwards and nothing moves under the pointer. "Edit line" has the same plate (`components/lines/name-plate.tsx`), then what the line is, which cannot change, and its auto-tickets.

When nobody can reply, a bar takes the place of the reply box, says why and offers the way out: red with "Open lines" when the line is disconnected, quiet with "Choose a template" when 24 hours have passed on an official WhatsApp line. "Write a note" is always there.

## Surfaces

- **Ground** (`bg-background`): behind everything.
- **Pane** (`.pane`): one white sheet with a hairline border that holds a whole page (Inbox, Tickets), edge to edge on phones.
- **Cards** (`bg-card`): Lines, Reports, the settings forms. Hairline borders (`border`), no shadows.
- **Dialogs** are panels from the bottom edge on phones and tablets (below `lg`), and sit in the middle of the screen on computers. Give their width with `lg:max-w-*`.
- **Floats**: menus, selects and popovers use `glass`; dialogs and sheets `glass-strong`; tooltips `glass-tip`; the layer behind a dialog `glass-scrim`; the phone's bottom bar `glass-bar`. They are solid, with a hairline edge and one soft shadow. The shadcn components in `components/ui` already use them; new floating components must too.

## Layout

- **Computers** (`lg`): a 216px menu with names, then every line with its open chats (click one to filter the Inbox).
- **Tablets** (`md`): the menu is a 64px rail of icons; list and chat side by side.
- **Phones** (from 320px): one thing at a time, and a bar of five at the bottom that leaves while a chat is open. Controls are at least 40px high. What does not fit in the bar (Customers, Reports, Settings, logging out) is a panel under More.
- Views of a list are a `Segmented` control. Handing a chat over is `AssignButton`: a panel below `lg`, a dialog above.
- Signing in: the form on the left, a sample chat on the right on computers only.

Nothing shows a scrollbar (`app.css`); wheel, touch and keyboard still scroll. Never use `overflow-hidden` to get rid of one where content can be longer than its box.

## Type

Geist, one family. Sizes in the Inbox: 12px only for the time in a bubble and chips, 14px for meta, 15–16px for lists and messages (16px on phones, so nothing zooms), 2xl for the page title. Other pages still use 2xs (11px) for meta; raise it when you work on them. `tabular-nums` on times, counts and phone numbers. Sentence case everywhere; no all-caps labels.

## Shape and motion

Radius follows hierarchy: chips and avatars round, controls `rounded-lg`, menus and cards `rounded-xl`/`rounded-2xl`, bubbles `rounded-2xl` with the corner nearest the sender cut to `rounded-md` on the first bubble of a run. Overlays open with a short fade and a 97% scale from their trigger (`ease-snap`, 100–200 ms).

Motion answers something that happened, never decorates (`motion/react`, one spring: stiffness 520, damping 38):

- A new message rises from its sender's side; messages already there when a chat opens stay still.
- Enter clears the reply box at once: the reply rises into the thread with a clock and gets its ticks when WhatsApp has it. Replies go out one at a time, in order. One that fails stays, marked "Not sent" with the reason, "Send again" and "Remove"; nothing is sent again unless someone asks.
- A conversation that gets a new message glides to the top; new ones drop in; removed ones fold away.
- The selected tab (Open / Mine / …) and the selected menu item slide to the new choice.
- Unread counts pop when they change. Opening a chat slides the thread in; changing page fades.
- Things that appear and go (attachment chip, the "line disconnected" banner and strip) open and fold in height.
- Pairing: each new QR sharpens in; linking ends with the check popping in and one ring.

Only the light beside the clock on Live, the red "disconnected" light, the waiting status dot and the red dot while a voice note records move on their own. `MotionConfig reducedMotion="user"` and the CSS rule in `app.css` turn motion off for people who ask their system for less.

## Words

Bahasa Melayu and English, plain and short, in the user's words. Write English in the code, inside `t('…')` in React or `__('…')` in PHP, and its Malay in `lang/ms.json`; `tn(count, one, many)` for counts. Whole sentences only, with `:name` for what changes, never pieces joined together. Malay is everyday office Malay with "anda".

- Names: Today, Live, Inbox, Tickets, Customers, Reports, Settings; a line is a WhatsApp number or a mailbox. People who write are customers. The switch is "AI can reply"; AI replies are signed "AI assistant".
- Kinds of line: "WhatsApp by QR code", "Official WhatsApp", "Email".
- Line states: Connected, Waiting for scan, Not linked, Disconnected. Conversation statuses: Open, Done.
- Buttons are verbs: "Scan QR", "Fix connection", "Reply via <line>", "Done".
- Toasts say what happened, in the past tense: "Line saved.", "Token revoked."
- Errors say what went wrong and how to fix it: "This line is not connected to WhatsApp. Scan the QR code in Settings › Lines, then try again."
- No jargon the staff would not use (session, webhook, JID) outside Settings › Connections and System.

## Lists and boards of people

Today, Tickets and Customers follow the Inbox: `CustomerAvatar` (48px, the line's dot on its edge when there is more than one line), the name at 16px, one or two lines of 14–15px text under it, and one `FilterPanel` with `FilterChips` for what is on.

- Today: a row says "Waiting for 4 hr" in words, red past the reply target. No bars. The first 8 show, then "Show all".
- Tickets: the columns are one quiet grey; the status colour is only on its sign. A card is the customer, the ticket, then who handles it.
- Customers: on phones a row is name, contact and up to two labels; the last message is for wide screens.
- A customer's page opens with `CustomerBanner wide`: banner, picture, name and "Open the chat" in one row where the card is wide enough (a container query), centred otherwise.

## Pages about the work itself

Account, Reports, Lines and System show one thing per block and keep the rest a tap away.

- People on the team are `StaffAvatar` everywhere: their picture (added in Account, shared as `staffPhotos`), or their initials.
- Account opens with the same `PhotoBanner` as a customer. Deleting the account is one quiet red row at the end.
- Reports: each card is a question, its answer in one large figure with a few words, then one picture. The line is chosen in the `FilterPanel`; numbers per line are under "See each line".
- Lines: one row each with name, number and state in words, and a button only when something must be done. Everything else about a line is in its panel (`LineDetails`).
- System: what is broken shows in full; things to look at and things that are fine are folded. How to fix something opens under it.

## Live, settings lists and signing in

- Live: a tile is the customer's picture, name, line, the wait, their last two messages and who handles it. The wait turns soft red past the reply target.
- Settings opens with the banner and picture of the person signed in. Team, Labels, Auto-tickets, Connections and Security are lists in one card: a name, how it stands in words, and an arrow. A tap opens a panel with everything else. A row holds at most one control (a switch, or one word such as "Cancel").
- Parts for this: `components/panel.tsx` (`panelAction`, `panelDanger`, `Fact`, `Fold`), `components/ui/switch.tsx` (`Switch`, `SwitchRow`), `Banner` in `customers/photo.tsx`.
- Adding is the last row of the list ("New rule", "New token"), or one button level with the title when the list is long (Team).
- Technical things (addresses, headers) stay in Connections, inside the panel or a `Fold`.
- Signing in: below `lg` the sample chat is a green banner on top of the form. Text is left-aligned; one main button.
- Public pages show one language: `?lang=en|ms`, else the reader's own. Give Meta the `?lang=en` links.
- Toasts come from the top below `lg`, so they never cover a panel's button.
