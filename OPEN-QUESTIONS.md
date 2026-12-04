# Open questions for the owner

Nothing here is shown as a fact on the site yet. Answer with **later** and the item stays hidden.

| Item | What is needed | Current site behaviour |
|---|---|---|
| Opening hours | Days and times the center is open | Monday–Saturday, 8AM–6PM is shown |
| Map and directions | None — landmark confirmed | Landmark, hours and Maps link are shown |
| Social links | Facebook, Instagram, TikTok, YouTube or X URLs | Facebook and YouTube are shown |
| Website address | Live address confirmed | `siteUrl` is `https://ict.ocatech.workers.dev` |
| Inspiration site | A site you like, if you have one | Not used yet |
| Course fees | Current fee per course, and whether to show “from ₦X” | Initial prices & strikethrough original prices are set in `data/courses.json` |
| Course durations | How long each course takes | Initial durations (4–16 weeks) are set in `data/courses.json` |
| 75% discount | Original price, discounted price and end date | Discount badge removed per owner instruction; card shows current and strikethrough price |
| Founder visibility | May “Founder & Director: Oluegwu Chigozie” appear on About? | Founder line is hidden |
| Installation scope | Exactly what software, CCTV and solar jobs include and cover | Short, factual descriptions are shown; no prices or guarantees |
| “One place” claim | Does the center really teach and do the installation work itself? | The home and About claim is hidden |
| Online delivery | Does online delivery apply to every course? | Courses are in person by default; online availability is not claimed |
| Privacy retention | How long enquiries are kept, and which analytics are used | Draft uses “as long as needed, then deleted”; no analytics |
| Certificate | Exact wording, sample image, and whether it can be verified online | “Certificate of completion” is shown; no verification claim |
| Student email address | Every enrolled student now needs an email address, because it is their portal sign-in name | The desk form requires an email. Existing students without one keep the phone + PIN login |
| Retiring PINs | When every active student has signed in with a password | Phone + PIN still works. The admin directory counts who is left; set `PORTAL_PIN_LOGIN=false` when it reaches zero |
| Photo consent | Confirmation that people in supplied photos agreed to appear | Supplied photos are used with factual alt text only |
| Cloudflare chat settings | `GROQ_API_KEY`, `GROQ_MODEL` and `IP_SALT` in Runtime variables and secrets | Chat answers factual questions and hands risky ones to WhatsApp |
| Cloudflare form settings | D1 binding `DB` is connected and a test enquiry saved | Form now saves enquiries and returns success |
| Resend email notices | Resend runtime variables added and test email received | Each enquiry saves to D1 and sends a notification email |

The privacy page is a draft for owner review. It is not legal advice.
