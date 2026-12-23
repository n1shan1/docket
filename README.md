# Lead-to-booking system

A lead board for a service business. Every enquiry becomes one clear lead, even when a customer asks twice.

This is a concept project. Harrow & Pike Roofing, its team and its customers are invented. Nothing is sent to anyone.

**Status:** step 1 of 4, the lead inbox. Next: automatic replies and follow-ups, then booking, then a split-screen demo. No messages are sent yet, and "Booked" is only a status until step 3.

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

## Decisions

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

## Tests

```bash
npm test             # rules, access and simultaneous enquiries (needs the local database)
npm run test:e2e     # browser tests on a production build
npm run lint
npm run typecheck
```

The simultaneous tests send 20 enquiries at once. With the lock removed, two of them fail, as they should.

## Known limits

- Someone who enquires from a second phone number becomes a second customer. Matching on email could join two people who share an address, so it isn't done.
- People who share one phone number become one customer.
- The board refreshes when you come back to its tab, not while you watch it. Live updates come in step 4.
- The owner can accept details from an enquiry but can't type a correction.
- There is no sign-in for real staff. The demo has one owner, who can do everything.
- Tested in Chromium only. Safari, Firefox, real phones and screen readers haven't been tested.
