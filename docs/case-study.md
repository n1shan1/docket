# Every enquiry answered at once, followed up until the visit is booked, and asked for a review

**Concept project** | Sales system

I built this for small service businesses that reply late or forget to follow up. Each enquiry gets a reply with free times, up to three follow-ups, and one card on the owner's board. When the job is done, every customer is asked for an honest review.

Live demo: https://docket.nishantdev.online | [60-second video](demo.webm) | Source code: private

![The customer's phone beside the owner's board. The first reply has arrived, and a new card hangs under New.](images/desktop-reply.png)

## The problem

Enquiries come in while the owner is on a job. The reply waits until evening, and a second message is easy to forget. Some customers ask twice and end up on the list twice.

## What I built

- Reply at once, with real free times
- Follow up after 1 hour, 1 day and 3 days, in opening hours
- Let customers book, change or cancel a visit from a link
- Join repeated enquiries into one card
- Show failed messages, with a button to try again
- Ask for a review after each job, once, with the same page for everyone
- Print a QR code for doors, invoices and vans

![When follow-ups are sent and what stops them](follow-up-rules.svg)

## Try it

1. Choose **Try the demo**, then **Fill in an example** and **Send enquiry**.
2. Open the booking page in the reply and choose a time.
3. The card moves to Booked, and the follow-ups stop.
4. Choose **Finish the job**, then **Skip ahead to then**, and open the review page in the message.

![A door hanger with a QR code on a dark front door, beside three rules for asking fairly.](images/desktop-landing-reviews.png)

## Key decisions

**The database holds the rules.** It refuses two visits for one person at the same time, whichever program writes them. The rules are harder to change than app code.

**Messages are fixed texts, not AI.** The owner always knows what a customer was told. The texts are less personal.

**A complaint doesn't cancel the review request.** Google forbids asking only happy customers. Stopping when someone writes back would do that by accident. The price: an unhappy customer may get the request while waiting for an answer.

## What went wrong

The demo offered visits on Christmas Day, because I had only modeled weekly opening hours. I added days off, and now free times and follow-ups both skip them.

Later, a screenshot showed a visit being confirmed after it was over. The confirmation had waited for opening time, and the job was finished before that. Such news is now dropped, and a test covers it.

## Results I measured

| Check | Result | How it was tested |
|---|---|---|
| Time to finish the demo story | 71 seconds | Script reading 200 words a minute, 2 seconds before each click, Dec 23, 2026 |
| Rules for messages, visits, duplicates and reviews | 140 tests pass | Fake clock and a real database, Dec 25, 2026 |
| Same page for every customer | 27 of 27 identical | All requests in the demo compared, Dec 25, 2026 |
| QR codes readable | 23 of 23 texts, and the printed door hanger in 8 of 8 bad conditions | macOS's own reader on pictures, Dec 25, 2026. Not on paper |
| Accessibility problems found | 0 on 15 page views, and 0 on 27 for reviews | axe-core scan at 360, 768 and 1440 px, Dec 23 and 25, 2026 |

No real visitor has been timed. Messages go to a simulated phone.

## What a client version would add

- The client's WhatsApp Business number, email and Google review link
- Their calendar, for example through Cal.com
- Their own hours, services, crew and wording

## Built with

Next.js, TypeScript, Supabase, Vitest and Playwright

## Need something similar?

[LinkedIn](https://www.linkedin.com/in/nishantdev/) | [GitHub](https://github.com/n1shan1) | [Portfolio and email](https://www.nishantdev.online/#contact)
