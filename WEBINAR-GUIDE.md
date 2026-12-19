# How to schedule and run a webinar

Updated 19 December 2026.

Each webinar is its own event. Each person books the webinar they want. A booking and a payment belong to that webinar only. A new webinar starts with no bookings.

## 1. Sign in as host

1. Go to https://ict.ocatech.workers.dev/portal/admin/
2. Sign in with the host email (`ocatechskill@gmail.com`) and its password. Other accounts can view the dashboard but cannot start or end a webinar.
3. Open https://ict.ocatech.workers.dev/instructor/dashboard/
4. Check that **Signed in as** shows the host email.

## 2. Schedule the first webinar

Open the **Schedule & capacity** group.

1. **Session title** (in the **Live control** group): type a short name, for example “Excel formulas for daily work”. It shows on the public page.
2. **Next session date and time**: pick the date and start time. Times use the clock on your device.
3. **Length in minutes**: 15 to 240 minutes. The default is 90.
4. **Maximum registrants (optional)**: 0 means no limit. A number sets the seat limit. Free webinar seats count when the email is verified. Paid seats count when payment is confirmed.
5. **Webinar type**: pick **Free webinar** or **Paid webinar**. For a paid webinar, enter the price in Naira.
6. Click **Save schedule**.

The public page https://ict.ocatech.workers.dev/webinar/ now shows the date and the booking button.

## 3. Edit a scheduled webinar

When one or more scheduled webinars exist, the **Webinar to edit** list appears.

1. Pick the webinar in **Webinar to edit**.
2. Change the title, date, length, limit, type or price.
3. Click **Save schedule**.

To remove the date, clear the date field and click **Save schedule**, or click **Clear schedule**. You cannot edit or clear the schedule while a webinar is live. End the live webinar first.

## 4. Add another webinar

1. In **Webinar to edit**, pick **New webinar (new bookings)**. The form resets.
2. Fill in the date, time, length, limit, type and title.
3. Click **Save schedule**.

You can keep more than one future webinar in the list. Each one has its own bookings, attendance and payment status.

The public page shows one webinar at a time: the live webinar first. If none is live, it shows the webinar you picked in **Public page**. If you leave that on **Automatic**, it shows the scheduled webinar with the earliest date. New bookings go to the webinar shown on the public page.

## 5. Choose the webinar on the public page

1. Open the **Public page** group in the dashboard.
2. In **Webinar shown on the public page**, pick the webinar you want visitors to see.
3. Click **Save public webinar**.

Visitors then see that webinar and can book it, even if it is a paid webinar with a later date. The dashboard list and counts also show that webinar. Pick **Automatic** and save to go back to the earliest scheduled webinar. A live webinar always shows first. If the picked webinar ends or loses its date, the page goes back to Automatic.

## 6. Paid webinars

- Set **Webinar type** to **Paid webinar** and enter the price in Naira before you save.
- A paid seat opens only after payment is confirmed for that booking. Paystack confirms card payments. For a bank transfer, open the booking in the dashboard and click **Mark as paid** after you check the receipt.
- To show bank details on the paid page, fill **Payment details** and tick the box. Save the details. Details stay hidden until the bank name, account name and account number are filled.
- A later webinar starts unpaid for everyone, even if the person paid for an earlier one.

## 7. Start and end the live webinar

1. In **Webinar to edit**, pick the webinar you want to start.
2. In **Live control**, type the **Session title** if it is empty.
3. Click **Start webinar**. The host room opens in a new tab. Allow camera and microphone access when the browser asks.
4. When you finish, click **End webinar** in the room or in the dashboard.

Only booked people can enter the room. Unbooked people see a **Register** link. Unpaid people on a paid webinar see a payment message.

## 8. Invite people and send reminders

- Use **Invite & reminders** to copy the invite link, share on WhatsApp, or copy confirmed emails.
- **Send reminder now** sends email only to people booked for the current webinar who verified their email and did not unsubscribe. It does not go to the whole old list.
- Automatic reminder emails are off. The host sends them by hand.

## 9. Check bookings and attendance

- The dashboard shows **Bookings for this webinar**, **Registered**, **Joined**, and **Email verified** for each person.
- Download **Registrations (CSV)** and **Attendance (CSV)** when you need a file.
- Joining a webinar does not count toward portal progress or certificates.

## Quick checklist

- [ ] Sign in as the host at `/portal/admin/`.
- [ ] Open `/instructor/dashboard/`.
- [ ] Pick **New webinar (new bookings)** or the webinar to edit.
- [ ] Fill title, date, length, limit, type and price.
- [ ] Click **Save schedule**.
- [ ] In **Public page**, pick the webinar to show and click **Save public webinar**.
- [ ] Open `/webinar/` and check the public page.
- [ ] Share the link.
- [ ] Pick the webinar, then click **Start webinar**.
