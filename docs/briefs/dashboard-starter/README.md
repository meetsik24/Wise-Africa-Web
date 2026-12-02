# WiseAfrica Travel & Tours — Dashboard UI Starter

This is a responsive front-end prototype for a booking and payment management dashboard.

## Run locally
1. Extract the ZIP file.
2. Open `index.html` in a modern browser.
3. Internet access is required for the Chart.js CDN chart library.

## Included in this prototype
- Responsive admin layout and sidebar navigation
- Dashboard KPI cards
- Revenue and booking-status charts (sample figures)
- Recent bookings table with search and status filter
- Create-booking modal (browser-memory demo only)
- Sample booking detail pop-up
- Placeholder pages for Payments, Customers, Tours, Calendar, Reports, Staff, Notifications and Settings

## Important: not production-ready
This package is a UI starter, not a complete booking/payment system. All displayed bookings, names, amounts, charts and statistics are sample data. The create-booking form only adds a row in the browser's memory; refreshing the page clears it. No real customer data is collected or stored, no payment is processed, and no email/WhatsApp is sent.

## Developer implementation requirements
The developer should integrate this UI with the existing WiseAfrica website, WordPress/WooCommerce setup and actual booking data.

### Suggested backend/API modules
- `GET /api/dashboard/summary` — KPI totals and date-filtered statistics
- `GET /api/bookings` — paginated/filterable booking list
- `POST /api/bookings` — create a booking
- `GET /api/bookings/{id}` — booking detail and timeline
- `PATCH /api/bookings/{id}` — update booking status/details
- `GET /api/payments` — payment transactions
- `POST /api/payment-links` — create a secure payment link
- `POST /api/payments/webhook/selcom` — verified Selcom callback/webhook endpoint
- `GET /api/customers` — customer records
- `GET /api/reports/revenue` — revenue reporting

These are suggested endpoint names, not existing endpoints. Developer should adapt them to the site's current architecture.

### Required booking lifecycle
New Inquiry → Pending Review → Awaiting Customer Confirmation → Awaiting Payment → Partially Paid → Payment Received → Confirmed → In Progress → Completed

Also support Cancelled and Refunded states.

### Payment and security requirements
- Do not mark a booking as paid based only on the customer's browser redirect or screenshot.
- Verify payment server-to-server using the payment provider's official API/webhook signature and transaction reference.
- Make webhook handling idempotent so duplicate callbacks do not duplicate payments.
- Store payment amount, currency, provider, transaction reference, timestamp and status.
- Keep an audit trail of staff actions and booking status changes.
- Use role-based permissions (Super Admin, Manager, Sales, Accountant, Operations).
- Protect admin routes with authentication, CSRF protection where applicable, input validation, rate limiting and secure session handling.
- Never place API keys, secret keys or database credentials in front-end JavaScript.
- Follow applicable privacy and data-protection requirements for customer data.

## Brand styling
The current UI uses a navy/teal palette as a placeholder. Developer should apply WiseAfrica's official logo, fonts and brand colours supplied by the company.

## Suggested integration approach
1. Review the existing WordPress theme, booking plugin and WooCommerce data model.
2. Map current booking and payment fields to the dashboard.
3. Build authenticated backend endpoints or WordPress REST API routes.
4. Connect the UI to real API data and remove all hard-coded demo records.
5. Integrate Selcom using server-side credentials and verified webhooks.
6. Implement permissions, audit logs, exports and automated notifications.
7. Test payment success, pending, failure, duplicate webhook, partial payment, refund and cancellation scenarios before launch.
