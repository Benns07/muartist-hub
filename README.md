# MUArtist Hub — WORKING Role-Based Fullstack Version

## Fixed
- Interfaces are functional again
- One login page for Client, Artist, and Admin
- Role-based redirect after login
- Client registration
- Client can book after login/register
- Artist dashboard shows assigned clients and revenue
- Admin dashboard contains Appointments, Schedule, Artist Dashboard, and Revenue sections
- Header no longer shows admin-only pages to normal users

## Run Locally

```bash
npm install
npm start
```

Open:

```text
http://localhost:3000
```

## Demo Accounts

Client:
- username: client
- password: client123

Artist:
- username: mia
- password: mia123

Admin:
- username: admin
- password: admin123

## Latest Adjustment

Client no longer has a Dashboard label. After login, Client opens a Client Appointment Page / My Booking History page. Artist and Admin still use dashboards.


## Client Receipt Update

Client page is now a Booking Receipt / My Booking History page. Each appointment appears as a receipt card with details, total fee, Print Receipt, and Re-book button.


## Final Cleanup
- Barcode removed from client receipt.
- Booking Summary is now sticky on desktop and follows the screen while scrolling.
- On mobile, Booking Summary returns to normal position for better responsiveness.


## Final Landing Page Booking Gate
- Professional Artist cards are now clickable.
- Make-Up Offer cards are now clickable.
- If a client is already logged in, clicking opens the Book Appointment page.
- If no client is logged in, clicking opens the login/register modal first.
- After client login, the selected artist or offer is carried into the booking page automatically.
