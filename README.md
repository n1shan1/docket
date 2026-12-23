# Lead-to-booking system

A lead board for a service business. Every enquiry becomes one clear lead, gets a reply at once, and is followed up until a visit is booked.

This is a concept project. Harrow & Pike Roofing, its team and its customers are invented. Nothing is sent to anyone.

**Status:** steps 1 and 2 of 4, the lead inbox and automatic messages. Next: booking, then a split-screen demo. Messages go to a simulated phone. No real WhatsApp or email sender is built. "Booked" is only a status until step 3.

## Run it

You need Node 24 or later and Docker. It was tested with Node 26.

```bash
npm install
npm run db:start
cp .env.example .env.local
npx supabase status -o env   # Copy SECRET_KEY and PUBLISHABLE_KEY into .env.local
npm run dev
```

Open http://localhost:3003. The local database uses ports 54620 to 54629, so it can run beside other Supabase projects.

## Demo steps

1. Choose **Try the demo**. You get a private board with 70 leads from the last 90 days.
2. Open **Enquiry form**, choose **Fill in an example** and send it.
3. Choose **Send another enquiry**. Fill in the example again, but write the phone number another way, such as `614.555.0190`. Change the address too.
4. Go to the lead board. There is one card for Marguerite Dell, marked "Asked 2 times".
5. Open it. The history shows both enquiries and the new address, with a button to use it.
6. Add a next action. The red warning goes away.

To see the messages, start a new demo or use a new phone number in the form:

1. Open the new lead. The customer's phone already shows the first reply.
2. Choose **Skip ahead to then**. The demo's clock moves to the next follow-up, and the phone receives it.
3. Reply as the customer. The follow-ups stop, and the board shows "Needs a reply".
4. On the board, choose **Message failed**, open Andre Whitlock and choose **Try again**.

## Rules for duplicates

| What arrives | What happens |
|---|---|
| The same form sent again, for example after a lost connection | Nothing changes |
| A new enquiry from a phone number with an open lead | It joins that lead. Its words are added to the history |
| A new enquiry after the last lead was won or lost | A new lead for the same customer |
| Different details from a known phone number | Blanks are filled. Saved details stay, and the owner can accept the new ones |
| A higher urgency | The lead's urgency goes up. It never goes down by itself |
| Several enquiries at the same moment | They are handled one after another |

The phone number decides who a customer is. `(614) 555-0190` and `+1 614.555.0190` are the same.

## Rules for automatic messages

| Message | When |
|---|---|
| First reply | At once, day or night |
| Three follow-ups | 1 hour, 1 day and 3 days after the enquiry. If the business is closed then, at the next opening time. Never two on one day |
| Answer to a repeated enquiry | In opening hours, and only if the customer had no automatic message in the last 24 hours |

Each customer gets messages on one channel they agreed to: WhatsApp first, then email. Without agreement, nothing is sent.

Follow-ups stop when the customer replies, asks again or opts out, when a visit is booked, a quote is sent or the lead is closed, and when the owner stops them. Moving a lead to Contacted doesn't stop them.

- **Every rule is checked twice:** when something changes, and again at the moment of sending.
- **Nothing is sent twice.** Each message has a unique key, and the database gives a due message to only one sender.
- **A failed message waits for a person.** It's recorded, it pauses the follow-ups, and **Try again** sends it once. If the connection was lost while sending, the app says it may have arrived and doesn't send it again by itself.
- **STOP, UNSUBSCRIBE and similar words** end all messages. A form can't undo that. Only START from the customer can.

## Decisions

- **Each business has its own clock.** Every rule reads the time from one database function. The tests move that clock through weeks in milliseconds, and a demo visitor can skip ahead without affecting anyone else.
- **Only the next follow-up is planned,** once the last message was sent. There is never a queue of old messages to clean up.
- **Texts are fixed.** Outside 24 hours of a customer's last message, WhatsApp allows only [approved templates](https://developers.facebook.com/documentation/business-messaging/whatsapp/messages/send-messages). A customer's name is used only if it looks like a name, so nobody can use the form to send a link to someone's phone.
- **The sender can be replaced.** `src/lib/messaging/types.ts` is the whole interface. The simulator is the only version so far.

- **The rules are in the database.** One function saves the customer, lead, message and history together or not at all. Unique indexes allow one customer for each phone number and one open lead for each customer, whichever program writes to them.
- **A public form can't change saved details.** Otherwise a stranger could type a customer's phone number with their own email and receive that customer's replies.
- **Agreement is kept for each channel.** Agreeing to email counts only for the address it was given with.
- **The form's answer is always the same.** It never shows whether a phone number already belongs to a customer.
- **History is written by the database** whenever a status, person or next action changes, so no screen can forget it.
- **Spam:** a hidden field, 10 enquiries an hour from one address and 200 a day for one business. Visitors who are refused see the phone number to call.
- **Hosting** isn't chosen. It needs a Node server and Supabase with `pg_cron`. `CLIENT_IP_HEADER` must match the host, or the limits won't work.

## Sending enquiries from elsewhere

`POST /api/enquiries` with JSON. Any website may call it from the browser.

```json
{
  "form": "the ID at the end of the enquiry form's address",
  "submission": "a new UUID for each enquiry, and the same one for a retry",
  "name": "Marguerite Dell",
  "phone": "(614) 555-0190",
  "service": "Storm damage repair",
  "urgency": "soon",
  "email": "marguerite.dell@example.com",
  "address": "52 Larkhill Dr, Columbus, OH",
  "note": "The wind took some shingles off.",
  "emailConsent": true,
  "whatsappConsent": false
}
```

`urgency` is `emergency`, `soon` or `flexible`. The last five fields are optional. Mistakes come back as `{"error": "...", "fields": {"phone": "..."}}`.

The AI receptionist's server adds the header `Authorization: Bearer RECEPTIONIST_KEY`. Its leads are marked as coming from the receptionist, and it gets back the lead's ID. The receptionist project doesn't call this yet.

## Sending on time

The first reply is sent right after the enquiry. A production server also checks for due messages twice a minute, which covers follow-ups and anything that was cut short. `npm run dev` doesn't run that check, because it would disturb the tests. Use **Skip ahead** there.

If the host stops the server between requests, set `MESSAGE_TIMER=off` and a `CRON_KEY`, and have a scheduler call `GET /api/messages/run` every minute with `Authorization: Bearer CRON_KEY`.

To see failures in the simulator, enquire with a phone number ending in 0198, which fails once, or 0199, which always fails, and agree to WhatsApp.

## Before connecting real WhatsApp and email

- A Meta business account, a phone number and an approved template for each of the five texts.
- An email provider with a verified domain.
- A webhook that checks the provider's signature and calls `receive_reply`. Without it, STOP would not work.
- Delivery reports. "Sent" here means the sender accepted the message. WhatsApp reports later whether it arrived.
- Protection against repeats at the provider. Meta's documentation doesn't say that it ignores a repeated message, so a retry after a lost connection could arrive twice.
- Legal advice on consent wording and opt-out for the places you serve.

## Tests

```bash
npm test             # rules, fake clock, access and simultaneous work (needs the local database)
npm run test:e2e     # browser tests on a production build
npm run lint
npm run typecheck
```

Run the first two one after the other, and not while a production server uses the same database. They share its messages.

Each of the nine ways to stop follow-ups is tested at four moments: before the first reply and before each follow-up. The clock then runs on for more than a week to check that nothing else arrives.

The tests were checked by breaking the rules on purpose. Without the enquiry lock 2 fail, without stopping 23 fail, and without the sending lock, the second check of opening hours or the second check of agreement 1 fails each.

## Known limits

- Someone who enquires from a second phone number becomes a second customer. Matching on email could join two people who share an address, so it isn't done.
- People who share one phone number become one customer.
- The board refreshes when you come back to its tab, not while you watch it. Live updates come in step 4.
- The owner can accept details from an enquiry but can't type a correction.
- The owner can't write messages in the app. They call, then choose **Mark as answered**.
- Opening hours are fixed in the database and have no screen. Public holidays aren't known.
- There is no sign-in for real staff. The demo has one owner, who can do everything.
- Tested in Chromium only. Safari, Firefox, real phones and screen readers haven't been tested.
