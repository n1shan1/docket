# Docket

A lead board for a service business. Every enquiry becomes one clear lead, gets a reply at once, and is followed up until a visit is booked. The customer books on a page with real free times, and no time can be booked twice. When the job is done, every customer is asked for an honest review in the same way.

This is a concept project. Harrow & Pike Roofing, its team and its customers are invented. Nothing is sent to anyone.

**Status:** all four steps are built: the lead inbox, automatic messages, booking and a split-screen demo. An add-on asks for reviews after the job. The demo is live at https://docket.nishantdev.online, with the reviews since December 25, 2026. Messages go to a simulated phone, and the calendar is the app's own. Real WhatsApp, email and Cal.com are not connected.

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

The main story takes about a minute, on one screen.

1. Choose **Try the demo**. The customer's phone is on the left and the owner's board on the right.
2. On the phone, choose **Fill in an example** and **Send enquiry**. The reply arrives at once with free times, and a card appears under New.
3. Choose **open booking page** in the message, then a time, then **Book this time**. The card moves to Booked, and the follow-ups stop.

The landing page explains the app to a visitor and has the follow-up rules to play with. Portfolio files are in `docs`: a [case study](docs/case-study.md), a 60-second recording and screenshots. `npm run assets` makes the recording and screenshots again from the running app.

Then try the rest of the demo. **Start over** gives you a fresh board at any point.

- **Follow-ups:** before booking, choose **Skip ahead to then**. The demo's clock moves, and the next follow-up arrives. Reply as the customer, and the rest stop.
- **A failed message:** choose **See it and try again** after booking, then **Try again** on Andre Whitlock's lead.
- **A customer who asks twice:** open **Enquiry form** and send the example again with the phone number written as `614.555.0190` and another address. There is still one card, marked "Asked 2 times". The lead has a button to use the new address.
- **A changed visit:** open the lead and choose **Change or cancel the visit**.
- **A review:** after booking, choose **Finish the job**, then **Skip ahead to then**. Open the review page in the message. The owner sees that it was opened.
- **All requests:** open **Reviews**. Each number opens its records, one request has failed, and **Print the code** shows the printed versions.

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

![Up to four messages after an enquiry: at once, after 1 hour, 1 day and 3 days. Each follow-up is checked again before it is sent. Replies, bookings, STOP, a quote or a closed lead stop them.](docs/follow-up-rules.svg)

| Message | When |
|---|---|
| First reply | At once, day or night |
| Three follow-ups | 1 hour, 1 day and 3 days after the enquiry. If the business is closed then, at the next opening time. Never two on one day |
| News about a visit | When it's booked, changed or canceled. In opening hours, and never after the visit has begun |
| Answer to a repeated enquiry | In opening hours, and only if the customer had no automatic message in the last 24 hours |

Each customer gets messages on one channel they agreed to: WhatsApp first, then email. Without agreement, nothing is sent.

Follow-ups stop when the customer replies, asks again or opts out, when a visit is booked, a quote is sent or the lead is closed, and when the owner stops them. Moving a lead to Contacted doesn't stop them.

- **Every rule is checked twice:** when something changes, and again at the moment of sending.
- **Nothing is sent twice.** Each message has a unique key, and the database gives a due message to only one sender.
- **A failed message waits for a person.** It's recorded, it pauses the follow-ups, and **Try again** sends it once. If the connection was lost while sending, the app says it may have arrived and doesn't send it again by itself.
- **STOP, UNSUBSCRIBE and similar words** end all messages. A form can't undo that. Only START from the customer can.

## Rules for visits

| What happens | Result |
|---|---|
| Two customers choose the same time at once | Both get it if two people are free. Otherwise one gets it, and the other chooses again |
| A customer clicks twice | One visit |
| A customer uses an old page after the visit was changed | Nothing changes, and the page shows the latest |
| A visit is moved to a time that was just taken | The customer keeps the old time |
| A visit is canceled | The time is free again. The lead goes back to Contacted, and the board says it has no next action |
| A lead with a visit ahead is marked as lost | Refused until the visit is canceled, so nobody waits for a visit that isn't coming |

- **Free times** are the opening hours minus days off and everything already in the calendar, for the next two weeks, with two hours' notice. Each visit takes 90 minutes of a person's time, which includes the drive.
- **The person who visits** is the one assigned to the lead if they're free, or else the one with the fewest appointments that day.
- **Double booking is prevented by the table itself.** A PostgreSQL exclusion constraint refuses overlapping appointments for one person, whichever program writes them.
- **The booking page needs no account.** Its address holds a random ID, which is only sent to the customer. The enquiry form never shows it, because a stranger could type someone else's phone number there. The page shows the service, the time and who is coming, but not the customer's name, phone or address.

## Rules for reviews

| What happens | Result |
|---|---|
| The owner marks a job as done | One request, 2 hours later, in opening hours |
| The same job is reported as done again, or five times at once | Still one request |
| The page isn't opened | One reminder, 3 days after the request. No third message |
| The page is opened | No reminder |
| The job turns out not to be done, or is canceled | A planned request is dropped. One that was sent isn't sent again |
| The customer wants no messages, or never agreed to any | Not asked, and the list says why |
| The customer had another job in the last year | Not asked again |
| The customer complains, before or after the request | Asked like everyone else |
| A request fails | It waits for a person, who can send it once more |

**Fair by design.** [Google's rules](https://support.google.com/contributionpolicy/answer/7400114) forbid paying for reviews, asking only happy customers and discouraging bad reviews. They were checked on December 25, 2026. Check them again before using this for a client, and get legal advice for the places you serve. In this app:

- A complaint doesn't cancel the request. Most rules stop all messages when a customer writes back. Here, that would leave out exactly the unhappy ones.
- The owner can't stop a single request. Only the customer's wish for no messages does.
- The page never asks whether the customer is happy. Google's form and private help stand side by side, and a test compares the page of every customer in the demo.
- The texts offer nothing and don't mention stars.

**What the numbers mean.** "Opened" means that the page was visible in a browser. Programs that fetch links to check them don't count. "Google's form" means that the button was used. Neither proves that a review was written, and Google doesn't report who wrote one.

**The printed code** leads to the same two choices, without knowing who scanned it. There is a door hanger, a strip for invoices and a large one for a van, each with its own count. The app draws the code itself (`src/lib/qr.ts`), at a level that still works when up to a quarter is damaged.

## Decisions

- **Each business has its own clock.** Every rule reads the time from one database function. The tests move that clock through weeks in milliseconds, and a demo visitor can skip ahead without affecting anyone else.
- **Only the next follow-up is planned,** once the last message was sent. There is never a queue of old messages to clean up.
- **Reviews reuse the messages.** A request is a message like the others, so opening hours, agreement, failures and "never twice" work the same way and were already tested.
- **No package for the QR code.** It's about 100 lines, and the result was checked with macOS's own reader: 23 of 23 texts from 1 to 151 characters.
- **Texts are fixed.** Outside 24 hours of a customer's last message, WhatsApp allows only [approved templates](https://developers.facebook.com/documentation/business-messaging/whatsapp/messages/send-messages). A customer's name is used only if it looks like a name, so nobody can use the form to send a link to someone's phone.
- **The split screen is made of the real parts.** The form, the messages, the booking page and the cards are the same components that customers and the owner use. Nothing in it is scripted.
- **The sender can be replaced.** `src/lib/messaging/types.ts` is the whole interface. The simulator is the only version so far. The calendar works the same way, in `src/lib/calendar/types.ts`.

- **The rules are in the database.** One function saves the customer, lead, message and history together or not at all. Unique indexes allow one customer for each phone number and one open lead for each customer, whichever program writes to them.
- **A public form can't change saved details.** Otherwise a stranger could type a customer's phone number with their own email and receive that customer's replies.
- **Agreement is kept for each channel.** Agreeing to email counts only for the address it was given with.
- **The form's answer is always the same.** It never shows whether a phone number already belongs to a customer.
- **History is written by the database** whenever a status, person or next action changes, so no screen can forget it.
- **Spam:** a hidden field, 10 enquiries an hour from one address and 200 a day for one business. Visitors who are refused see the phone number to call.
- **Hosting** is Vercel and Supabase. Any host that runs Node also works. There, set `CLIENT_IP_HEADER` to match the host, or the limits won't work.

## Put it on Vercel

The demo runs on Vercel and Supabase at https://docket.nishantdev.online. To put up your own copy:

1. **Create a Supabase project** and add the tables. Read the list of changes before you accept:

   ```bash
   npx supabase login
   npx supabase link
   npx supabase db push
   ```
2. **Change two settings in the Supabase dashboard**, under Authentication. Turn on anonymous sign-ins. Raise their hourly limit to about 300, because all visitors reach Supabase from your server's address. Don't use `supabase config push`: this project's file has local addresses in it.
3. **Choose a `CRON_KEY`**, for example with `openssl rand -hex 24`. Vercel stops the server between requests, so the app's own timer is off there.
4. **Import the repository in Vercel.** Keep the default build settings. Choose a function region close to your Supabase project. Add the environment variables for **Production** only, so preview copies can't reach the live database:

   | Name | Value |
   |---|---|
   | `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY` | From the Supabase dashboard |
   | `CRON_KEY` | From step 3 |
   | `CONTACT_URL` | Optional. Where the landing page's contact button goes |
5. **Deploy**, then open `/api/health`. It should return `{"ok":true}`. If a value is missing, every page returns an error and the log names it.
6. **Start the follow-ups.** Put your address and `CRON_KEY` in a copy of `supabase/schedule.sql` and run it in the Supabase SQL editor. It calls the site every minute. Don't commit the copy. Vercel's own scheduler would also work, but [its free plan runs jobs only once a day](https://vercel.com/docs/cron-jobs/usage-and-pricing).

`CLIENT_IP_HEADER` can stay empty: [Vercel overwrites `x-forwarded-for`](https://vercel.com/docs/headers/request-headers), so visitors can't fake their address. If you put another proxy in front of Vercel, every visitor shares that proxy's limits. Check that your [Vercel plan](https://vercel.com/docs/limits/fair-use-guidelines) allows your use, because the free one is meant for personal projects.

**If something goes wrong,** choose an earlier deployment in Vercel and promote it. Database changes only go forward, so back up before each new one.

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

- A Meta business account, a phone number and an approved template for each of the nine texts. Meta may count the two about reviews as marketing.
- An email provider with a verified domain.
- The review link from "Get more reviews" in the Google Business Profile, saved as `review_url`.
- A webhook that checks the provider's signature and calls `receive_reply`. Without it, STOP would not work.
- Delivery reports. "Sent" here means the sender accepted the message. WhatsApp reports later whether it arrived.
- Protection against repeats at the provider. Meta's documentation doesn't say that it ignores a repeated message, so a retry after a lost connection could arrive twice.
- Legal advice on consent wording and opt-out for the places you serve.

## Before connecting Cal.com

A Cal.com version would use its [slots](https://cal.com/docs/api-reference/v2/v1-v2-differences), [booking](https://cal.com/docs/api-reference/v2/bookings/create-a-booking), [reschedule](https://cal.com/docs/api-reference/v2/bookings/reschedule-a-booking) and [cancel](https://cal.com/docs/api-reference/v2/bookings/cancel-a-booking) calls. It needs an account, an event type, and a webhook for changes made in Cal.com. Check whether it ignores a repeated booking request before relying on retries. The pages linked here don't say.

## Tests

```bash
npm test             # rules, fake clock, access and simultaneous work (needs the local database)
npm run test:e2e     # browser tests on a production build
npm run lint
npm run typecheck
```

Run the first two one after the other, and not while a production server uses the same database. They share its messages.

Each of the nine ways to stop follow-ups is tested at four moments: before the first reply and before each follow-up. The clock then runs on for more than a week to check that nothing else arrives.

A browser test plays the whole story at 360 and 1440 px without a page reload. A script that read every new text at 200 words a minute, and took 2 seconds to find each button, finished in 71 seconds. No real visitor has been timed.

The tests were checked by breaking the rules on purpose. Without the enquiry lock 2 fail, without stopping 23 fail, without the calendar's lock and constraint 5 fail, and without the sending lock, the second check of opening hours or the second check of agreement 1 fails each. If a reply also stopped review requests 2 would fail, and without the check for a second report of a finished job 1 would.

## Known limits

- Someone who enquires from a second phone number becomes a second customer. Matching on email could join two people who share an address, so it isn't done.
- People who share one phone number become one customer.
- The board checks for changes every 15 seconds, and the split screen every 10. They aren't pushed the moment they happen.
- The owner can accept details from an enquiry but can't type a correction.
- A job is marked as done by hand. A crew's app could call `record_job_done` for it, but nothing does yet.
- The printed codes were read from pictures of the page, also tilted, blurred, dim and dirty. They haven't been printed on paper.
- A demo's printed code stops working when the demo is deleted, within 25 hours.
- The owner can't write messages in the app. They call, then choose **Mark as answered**.
- Opening hours, days off and visit length are in the database and have no screen. Days off start with four US holidays.
- Every service takes the same time, and nobody's outside calendar is read.
- There are no reminders before a visit.
- The owner can't choose who goes. Assign the lead first, and that person goes if they're free.
- There is no sign-in for real staff. The demo has one owner, who can do everything.
- Tested in Chromium only. Safari, Firefox, real phones and screen readers haven't been tested.
