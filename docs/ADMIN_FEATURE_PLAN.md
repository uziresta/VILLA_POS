# Airbnb Rental Management System — Admin Side Feature Plan

**Version:** 1.0  
**Date:** December 2026

---

## 1. System Purpose

Build an admin dashboard for managing short-term rental properties, reservations, guests, payments, property operations, and business performance.

The admin side provides one central place to:
- Monitor all properties and their availability.
- Create, update, confirm, and cancel bookings.
- Prevent double bookings.
- Track guest information and payment status.
- Coordinate cleaning and maintenance.
- Monitor revenue, expenses, and occupancy.
- Manage staff access and system settings.

---

## 2. Admin Dashboard

Recommended dashboard widgets:
- Total properties
- Available properties today
- Occupied properties
- Check-ins today
- Check-outs today
- Pending booking requests
- Unpaid or partially paid bookings
- Monthly revenue
- Monthly expenses
- Occupancy rate
- Upcoming reservations
- Recent admin activity
- Alerts requiring attention

Optional:
- Revenue chart by day, week, month, and year
- Booking source breakdown
- Property performance comparison
- Calendar preview
- Quick actions: Add Booking, Block Dates, Add Expense

---

## 3. Property Management

Manage every rental property and unit from one section.

Property/unit information:
- Property name and internal code
- Property type
- Address and map location
- Description
- Maximum guest capacity
- Number of bedrooms and bathrooms
- Bed configuration
- Amenities and facilities
- House rules
- Check-in and check-out times
- Base nightly rate
- Weekend and holiday rates
- Cleaning fee
- Security deposit
- Photos
- Active / inactive status

Property actions:
- Add property / unit
- Edit property details
- Archive property
- Upload and organize photos
- Set pricing
- Set availability
- Block dates for repairs or personal use

Optional advanced features:
- Different rates per season
- Extra guest fees
- Discounts for weekly or monthly stays
- Add-on services
- Multiple units under one property *(enabled from Phase 1 per ADR-001)*

---

## 4. Booking Management

Booking list:
- Booking reference number
- Guest name and contact details
- Property and unit booked
- Check-in and check-out dates
- Number of nights
- Number of guests
- Booking source
- Total amount
- Payment status
- Booking status

Booking statuses:
- `Inquiry`
- `Pending` *(holds inventory until confirmed or expired — see ADR-001)*
- `Confirmed`
- `Checked-in`
- `Checked-out`
- `Cancelled`
- `No-show`

Admin actions:
- Create a manual booking
- Edit booking details
- Confirm or reject a request
- Reschedule dates
- Cancel a booking
- Add internal notes
- Record a walk-in or direct booking
- Send booking confirmation
- Print or export booking details

Important rules:
- Prevent overlapping held/confirmed bookings for the same rentable unit.
- Recalculate the total when dates, rates, or guest count change.
- Keep a record of booking changes.
- Define cancellation and refund rules.

---

## 5. Calendar and Availability

Recommended views:
- Daily view
- Weekly view
- Monthly view
- Per-property / per-unit calendar
- Combined calendar for all properties

Calendar functions:
- Display confirmed bookings
- Display pending holds/requests
- Block dates manually
- Mark maintenance dates
- Show check-in and check-out
- Change booking dates with conflict checks
- Filter by property and booking status

Optional:
- Color-coded booking statuses
- Drag-and-drop date changes
- Sync with Airbnb, Booking.com, or Google Calendar
- Import/export calendar using iCal

---

## 6. Guest Management

Guest profile:
- Full name
- Phone number
- Email address
- Number of previous stays
- Booking history
- Guest preferences
- Internal notes
- Emergency contact, if required

Guest operations:
- Search guests
- View previous bookings
- Record special requests
- Track check-in requirements
- Flag unresolved issues or incidents

Privacy:
- Restrict access to sensitive guest information.
- Collect only information needed for legitimate rental operations.
- Set a retention policy for guest documents and personal data.

---

## 7. Payments and Financial Management

Payment tracking:
- Booking total
- Reservation deposit
- Remaining balance
- Payment deadline
- Payment method
- Payment reference
- Date paid
- Refund amount
- Payment status

Payment statuses:
- `Unpaid`
- `Deposit paid`
- `Partially paid`
- `Fully paid`
- `Refunded`
- `Overdue`

Financial functions:
- Record manual payments
- Upload payment proof
- Verify or reject submitted proof
- Track refunds
- Generate payment receipts
- View outstanding balances
- Export transaction records

Optional:
- Online payment gateway
- Automated payment reminders
- Automatic receipt generation
- Daily, weekly, and monthly financial reports

---

## 8. Expense Management

Track operating expenses by property.

Expense categories:
- Cleaning
- Laundry
- Utilities
- Internet
- Repairs and maintenance
- Supplies and toiletries
- Staff payments
- Property rent or mortgage
- Marketing
- Other expenses

Expense fields:
- Property
- Category
- Description
- Amount
- Date
- Vendor or payee
- Receipt attachment
- Notes

Reports:
- Expenses by property
- Expenses by category
- Monthly expense totals
- Revenue versus expenses
- Estimated net operating income

---

## 9. Cleaning and Maintenance

Cleaning task information:
- Property / unit
- Booking reference
- Scheduled date
- Assigned cleaner
- Task status (`Not scheduled`, `Scheduled`, `In progress`, `Completed`, `Issue reported`)
- Checklist
- Completion time
- Photos or proof of completion
- Notes

Maintenance functions:
- Create maintenance requests
- Set priority
- Assign a staff member or contractor
- Record costs
- Attach photos
- Track resolution

Optional:
- Automatic cleaning task after checkout
- Cleaner notifications
- Recurring maintenance reminders
- Inspection checklist

---

## 10. Staff and User Access

Roles:
- **Owner / Super Admin**: full access
- **Property Manager**: bookings and property operations
- **Booking Staff**: bookings and guest records
- **Finance Staff**: payments, expenses, and reports
- **Cleaner**: assigned cleaning tasks only
- **Maintenance Staff**: assigned maintenance tasks only

Access controls:
- Role-based permissions
- Activate or deactivate accounts
- Password reset
- Login history
- Admin activity log

---

## 11. Messaging and Notifications

Channels:
- In-system notifications
- Email
- SMS
- Facebook Messenger integration
- Other messaging integrations, if supported

Message templates:
- Inquiry response
- Booking confirmation
- Payment instructions
- Payment reminder
- Pre-arrival instructions
- Check-in instructions
- Checkout reminder
- Thank-you message
- Review request

Rule: Do not assume a message was delivered unless the connected provider confirms delivery.

---

## 12. Reports and Analytics

Recommended reports:
- Revenue by date range
- Revenue by property
- Occupancy rate by property
- Average nightly rate
- Average length of stay
- Booking count
- Cancellation rate
- Booking source performance
- Outstanding payments
- Expenses by category
- Revenue versus expenses
- Property profitability

Filters: Date range, Property, Booking status, Booking source, Payment status.  
Export options: CSV, Excel, PDF.

---

## 13. System Settings

- Business name and contact details
- Currency (`PHP`)
- Time zone (`Asia/Manila`)
- Default check-in and checkout times
- Default cancellation policy
- Tax and fee settings
- Booking reference format
- Notification preferences
- Payment instructions
- Message templates
- Staff roles and permissions
- Data backup and retention settings

---

## 14. Recommended Admin Navigation

1. Dashboard
2. Calendar
3. Bookings
4. Properties
5. Guests
6. Payments
7. Expenses
8. Cleaning and Maintenance
9. Messages
10. Reports
11. Staff
12. Settings
13. Activity Log

---

## 15. Feature Priority

### Phase 1 — MVP (Build First)
- Admin login and role permissions
- Dashboard summary
- Property & rentable unit management
- Manual booking management
- Availability calendar
- Double-booking prevention
- Guest records
- Payment status tracking
- Basic revenue report

### Phase 2 — Operations
- Expense tracking
- Cleaning schedules and checklists
- Maintenance requests
- Message templates
- Staff task assignments
- CSV/Excel exports
- Admin activity log UI

### Phase 3 — Automation and Integrations
- Messenger integration
- Automated guest reminders
- Payment gateway
- Airbnb and Booking.com calendar synchronization
- Automated cleaning task creation
- Advanced analytics
- Multi-property performance reports

---

## 16. Important Business Rules

- A rentable unit cannot have overlapping held/confirmed reservations.
- Check-out date is not counted as an occupied night for the next booking (`[check_in, check_out)`).
- A booking must store its agreed price so later price changes do not alter old bookings.
- Every payment must be linked to a booking or recorded as a clearly categorized adjustment.
- Refunds must be recorded separately from the original payment.
- Cancelled bookings must remain in the booking history.
- Manual calendar blocks must prevent new reservations.
- Only authorized roles can view or change financial and guest information.
- Important changes must be recorded in an activity log.
- Reports must clearly distinguish gross revenue, refunds, expenses, and net results.
