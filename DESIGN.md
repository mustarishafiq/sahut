# Design system ("Sentral")

A switchboard: many numbers come into one room. Every number (a "line") owns a colour, and everything that came through it carries that colour. Everything else stays quiet ink on cool paper. Tokens live in `resources/css/app.css`.

## Colour

| Token                | Light     | Dark      | Use                                                |
| -------------------- | --------- | --------- | -------------------------------------------------- |
| `--background`       | `#edf0f3` | `#121821` | The room (paper)                                   |
| `--card`             | `#ffffff` | `#19202a` | Panes you work in                                  |
| `--foreground`       | `#16202c` | `#e5eaf0` | Ink                                                |
| `--muted-foreground` | `#5a6576` | `#8f9aaa` | Secondary text                                     |
| `--primary`          | `#2b48c6` | `#7891ff` | Main actions                                       |
| `--lamp`             | `#e39a0b` | `#f2b33d` | Unread counts, unseen mentions, and internal notes |
| `--ok`               | `#1f9d55` | `#44c07a` | Connected                                          |

Number colours: `cobalt`, `teal`, `plum`, `ember`, `moss`, `rose`, `lagoon`, `saffron` (`Device::COLORS`). Put `data-line="<colour>"` on an element and use `bg-(--line)`, `text-(--line)` or `bg-(--line-soft)` inside it. Use a number's colour only to say which number something belongs to: the tab on a conversation row, the chip in the thread header, the send button, the top of a card and the left edge of a list row on the Lines page.

People get their own colour too, softer than number colours: a hue from their name (`hue()` in `lib/chat.ts`), set as `style="--who: <hue>"` with `data-who`, read through `text-(--who-ink)` and `bg-(--who-soft)`. Avatars and sender names in group chats use it, so who said what reads at a glance. Labels use the same treatment, from the label's name, so one label looks the same in the list, the chat header and Settings.

Tickets: "#12" with a status icon (open: filled dot, waiting: clock, resolved: check), and a priority badge where only High and Urgent take the destructive colour, so the eye goes to what is pressing. In a chat the ticket sits in a thin bar under the header; on a list row it shows only when High or Urgent besides the number. Statuses are Open, Waiting and Resolved; a waiting ticket goes back to Open when the requester replies. The Tickets page is a list and a detail, like the Inbox: the list on the left (subject, then priority when pressing, number and requester, a red dot while nobody has replied), and on the right the picked ticket with its status, type, assignee and line changeable in place, its chat and notes with a box to reply or add a note, and the requester panel on wide screens. On a wide screen the first ticket opens by itself; on a phone the list and the ticket are two screens.

The requester panel sits to the right of a chat on wide screens (the panel button in the chat header shows or hides it, remembered) and opens as a sheet on smaller ones. Its details belong to the phone number, not the chat, so they follow the person to every line; group chats have none.

Reports are a dashboard: six figure tiles (each with its change against the period before, red only when it got worse, message counts never red, and a small trend line where there is one), then charts: messages in (columns) with replies sent (a line) by day, or by hour for Today; first reply by day against the target (dashed, `--ok`; dots red when slower); messages by hour of day with the busiest hour drawn stronger; lines as bars in their own colours, busiest first; tickets by priority (one stacked bar) and by type; then the team table with a bar in each person's colour. Charts are drawn by hand (`components/reports/charts.tsx`, no chart library): HTML bars, SVG lines, a glass tooltip on hover. Reply times are medians, counted around the clock, in Malaysia time (`config/reports.php`).

Settings › System check lists what the server still needs, grouped, one row per check: a red cross for what is broken, a lamp-coloured warning for what to look at, a dashed circle for optional things not set up, a green check for the rest. Every row that is not fine says how to fix it, with settings and commands as code that selects in one click. A summary line on top counts what is left, with "Check again".

Pictures in a chat open in a lightbox over the Inbox, not a new tab: a near-black scrim so the picture reads true, who sent it and when, "2 of 5" with arrows (and ← →) through the chat's pictures, download and open-in-new-tab, the caption below. A click on the picture shows it at full size; Esc or a click beside it closes. Stickers stay in the bubble.

Voice notes: when the reply box is empty its send button is a microphone. Recording turns the box into a red-edged bar: delete (Esc), a pulsing red dot with the time, send (Enter). The note goes out like any reply, with a clock until WhatsApp has it, and plays as a voice note there (the server makes it Ogg Opus with ffmpeg). Opening another chat or switching to Note throws a recording away.

Internal notes are set apart from messages in the lamp colour: a centred card with a lock, "Note by …", and @mentions highlighted. The reply box turns lamp-coloured in Note mode, so nobody mistakes a note for a reply.

Emails are cards, not bubbles (`components/chat/email.tsx`): full width on plain paper, without the chat doodles. The subject stands above the first one, and again only where it changes. Each card has the sender with their address, To, Cc and the time, then the text, the attachments as chips, and earlier quoted text folded under "Earlier text"; the team's own emails carry the outgoing tint. In the list the subject comes before the preview. The reply box says who the reply goes to ("To … · Cc …"); Enter makes a new line there and Ctrl or ⌘ + Enter sends, as an email is longer than a chat message and cannot be unsent. It has no microphone.

"Add line" is one dialog for every kind of line. Its top is the name plate: the start of the new line's card, in the line's colour, with the name typed straight onto it. Below it the kind is picked in place and its fields follow; changing the kind keeps the name and colour. The dialog hangs from the top of the screen, so it grows downwards and nothing moves under the pointer. "Edit line" has the same plate (`components/lines/name-plate.tsx`), then what the line is, which cannot change, and its auto-tickets.

When nobody can reply, a bar takes the place of the reply box, says why and offers the way out: red with "Open Lines" when the line is disconnected, quiet with "Choose a template" when 24 hours have passed on an official WhatsApp line. "Write a note" is always there.

## Surfaces

- **Paper** (`bg-background`): the app behind everything; the thread wall adds a faint dot grid (`.thread-wall`).
- **Sheet** (`bg-card`): lists, cards, the settings forms. Hairline borders (`border`), no heavy shadows.
- **Dialogs** are panels from the bottom edge on phones and tablets (below `lg`), and sit in the middle of the screen on computers. Give their width with `lg:max-w-*`.
- **Glass**: everything that floats over the work, so the conversation stays visible under it.
    - `glass`: dropdown menus, selects, popovers.
    - `glass-strong`: dialogs and sheets (more opaque, for forms).
    - `glass-tip`: tooltips (dark glass in light mode, light glass in dark mode).
    - `glass-scrim`: the dimmed, slightly blurred layer behind a dialog.
    - `glass-bar`: bars over scrolling content (phone bottom bar). The thread header and the reply box are docked on a sheet, so they never cover messages.
      Each has a lit top edge (`--glass-highlight`) and a layered shadow (`--glass-shadow`). Without `backdrop-filter`, or with reduced transparency, they fall back to solid surfaces. The shadcn components in `components/ui` already use them; new floating components must too.

Nothing shows a scrollbar (`app.css`); wheel, touch and keyboard still scroll. Never use `overflow-hidden` to get rid of one where content can be longer than its box.

## Type

Onest, one family. Sizes: 2xs (11px) for meta, xs/sm for lists, 15px for message text, lg–2xl for page titles. `tabular-nums` on times, counts and phone numbers. Sentence case everywhere; no all-caps labels.

## Shape and motion

Radius follows hierarchy: chips and avatars round, controls `rounded-lg`, menus and cards `rounded-xl`/`rounded-2xl`, bubbles `rounded-2xl` with the corner nearest the sender cut to `rounded-md` on the first bubble of a run. Overlays open with a short fade and a 97% scale from their trigger (`ease-snap`, 100–200 ms).

Motion answers something that happened, never decorates (`motion/react`, one spring: stiffness 520, damping 38):

- A new message rises from its sender's side; messages already there when a chat opens stay still.
- Enter clears the reply box at once: the reply rises into the thread with a clock and gets its ticks when WhatsApp has it. Replies go out one at a time, in order. One that fails stays, marked "Not sent" with the reason, "Send again" and "Remove"; nothing is sent again unless someone asks.
- A conversation that gets a new message glides to the top; new ones drop in; removed ones fold away.
- The selected tab (Open / Mine / …) slides as an underline, and the selected rail item and the Lines Grid / List switch as a pill, to the new choice.
- Unread counts pop when they change. Opening a chat slides the thread in; changing page fades.
- Things that appear and go (attachment chip, the "line disconnected" banner and strip) open and fold in height.
- Pairing: each new QR sharpens in; linking ends with the check popping in and one ring.

Only the red "disconnected" light, the waiting status dot and the red dot while a voice note records move on their own. `MotionConfig reducedMotion="user"` and the CSS rule in `app.css` turn motion off for people who ask their system for less.

## Words

English, plain and short, in the user's words. Sentence case everywhere ("API tokens", not "API Tokens").

- Names: Inbox, Tickets, Lines (a line is a WhatsApp number or a mailbox), Reports, Settings; settings pages Profile, Security, Appearance, API tokens, Alerts, Labels, Team, AI access, System check, grouped under "My account" and "System". The switch is "AI can reply"; AI replies are signed "AI assistant".
- Kinds of line: "WhatsApp by QR code", "Official WhatsApp", "Email".
- Line states: Connected, Waiting for scan, Not linked, Disconnected. Conversation statuses: Open, Done.
- Buttons are verbs: "Scan QR", "Fix connection", "Reply via <line>", "Mark done".
- Toasts say what happened, in the past tense: "Line saved.", "Token revoked."
- Errors say what went wrong and how to fix it: "This line is not connected to WhatsApp. Scan the QR code on the Lines page, then try again."
- No jargon the staff would not use (session, webhook, JID) outside Settings › AI access, API tokens and System check.
