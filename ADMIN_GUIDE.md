# AUREXA — Owner & Administrator Management Guide

This guide explains how to configure your personal owner administrator account, authenticate securely, manage your password, and operate every section of the AUREXA Admin Dashboard.

---

## 1. Administrator Account Creation Instructions

Administrator accounts can **never** be created through public customer registration (`/register`) or customer profile APIs. Instead, AUREXA provides a one-time server-side CLI setup tool that hashes your chosen password locally with **bcrypt** (10 salt rounds) and assigns `role = 'admin'` directly in SQLite (`backend/data/aurexa.db`).

### Interactive One-Time Owner Setup (Recommended)
Open a terminal on the server/machine hosting the backend and run:

```powershell
cd backend
npm run setup:admin
```

What happens when you run `npm run setup:admin`:
1. **If no administrator exists yet**: You are prompted for your **Owner Full Name**, **Owner Email Address**, and a **hidden password** (masked with `*`, minimum 8 characters containing both letters and numbers).
2. **If the initial seeded account (`admin@aurexa.com`) is present**: The CLI asks whether you want to create your personal owner account and **deactivate `admin@aurexa.com`** (automatically revoking any previous tokens for that account while preserving all historical database records). You can also run this non-interactively in one step via:
   ```powershell
   cd backend
   npm run setup:admin -- --replace-seeded
   ```
3. **Repeated Setup Protection**: Once your personal owner administrator account is active, repeated runs of `npm run setup:admin` are **blocked by default** so additional administrators cannot be created accidentally.
   - To explicitly add a trusted secondary administrator from the server shell:
     ```powershell
     npm run setup:admin -- --add-admin
     ```

---

## 2. Administrator Login URL

The Admin Portal is completely separate from the customer storefront navigation.

- **Local Development Login URL**: `http://localhost:5173/admin/login`
- **Post-Login Redirect**: `http://localhost:5173/admin` (Overview)

### Security Behavior
- Only accounts with `role = 'admin'` and `active = 1` in SQLite can sign in at `/admin/login`.
- Customer accounts attempting to sign in at `/admin/login` receive `403 Access denied: Admin authorization required`.
- Administrator sessions issue a 12-hour session-scoped JWT and an `HttpOnly`, `SameSite=Lax` cookie (`aurexa_session`), verified against the live SQLite `users` record on every `/api/admin/*` request (`requireAdmin`).

---

## 3. Password Change Instructions

### Option A — Inside the Admin Dashboard (Recommended)
1. Sign in at `http://localhost:5173/admin/login`.
2. Click your **Admin Profile Menu** in the top-right navigation bar and select **Change Password** (or navigate to **Store Settings** → scroll to **Administrator Password & Session Security** at `/admin/settings#security`).
3. Enter your **Current Password**, choose a **New Password** (minimum 8 characters with letters and numbers), confirm it, and click **Update Administrator Password**.
4. Your password is re-hashed with bcrypt and your account's `token_version` increments automatically, revoking all older sessions on other devices while issuing a fresh session for your active browser.

### Option B — Server-Side CLI Recovery
If you ever need to rotate your administrator password directly from the server console:

```powershell
cd backend
npm run setup:admin -- --reset-password
```

---

## 4. Dashboard Navigation

The Admin Dashboard (`/admin`) includes a responsive left sidebar (collapsible drawer on mobile) and a top operational bar featuring:
- **Live SQLite Status Pill**: Confirms real-time connectivity to the backend database.
- **Sync Control**: Refreshes catalog items, store settings, and operational alerts.
- **Notifications Bell**: Displays live unread alerts for orders awaiting verification, out-of-stock/low-stock SKUs, and open customer support tickets.
- **Admin Profile Menu**: Displays your verified administrator identity, quick links to Overview, Store Settings, Change Password, View Storefront, **Revoke All Sessions**, and **Sign Out**.

### Sidebar Sections
1. **Overview** (`/admin`) — Real-time KPIs (Total Revenue, Verified Paid Revenue, Total/Pending/Completed Orders, Customers, Active SKUs, Low/Out-of-Stock counts), date-filtered revenue & order volume charts, recent orders, best sellers, top categories, stock alerts, and recent customer registrations.
2. **Products** (`/admin/products`)
3. **Categories** (`/admin/categories`)
4. **Orders** (`/admin/orders`)
5. **Customers** (`/admin/customers`)
6. **Inventory** (`/admin/inventory`)
7. **Coupons** (`/admin/coupons`)
8. **Reviews** (`/admin/reviews`)
9. **Reports** (`/admin/reports`)
10. **Store Settings** (`/admin/settings`)

---

## 5. Product Management (`/admin/products`)

- **Create & Edit Products**: Configure product name, unique SKU code (auto-generated as `AUX-SKU-XXXX` if left blank), category, brand, badge, selling price, regular (original) price, stock quantity, description, comma-separated specifications, hex color swatches, and category-specific variations (**Sizes**, **Models**, **Storage**).
- **Image Uploads**: Upload JPG, PNG, WEBP, or GIF product photos (up to 5 MB; verified via binary magic-byte signatures) or pick from studio presets.
- **Search, Filter & Sort**: Filter by category or stock status (`Active`, `Low Stock`, `Out of Stock`, `Archived`) and sort by newest, price, stock, or name.
- **Safe Deletion vs. Archiving**: Deleting a product that has never been ordered removes it permanently. Deleting a product referenced by historical orders automatically **soft-archives** it (`archived = 1`), hiding it from the storefront while keeping historical customer orders intact.

---

## 6. Category Management (`/admin/categories`)

- **Create & Edit Departments**: Manage category names, storefront descriptions, custom cover images, and active/archived visibility.
- **Automatic Cascade Rename**: Renaming a category transactionally updates assigned products to match the new department name.
- **Dependency Protection**: Categories containing assigned products are blocked from accidental deletion (`409 Conflict`)—archive the category or reassign its products first.

---

## 7. Order Management (`/admin/orders`)

- **Search & Multi-Filter**: Search by order reference (`AUX-...`), customer name, email, or phone; filter by order status, payment status (`pending`, `paid`, `refunded`), and date range.
- **Enforced Status Pipeline**: Advance orders step-by-step through valid transitions:
  `Pending Verification` → `Verified / Processing` → `Shipped` → `Out for Delivery` → `Delivered`.
- **Courier Logistics & Payment Verification**:
  - Save courier tracking numbers and dispatch notes at any stage.
  - Orders cannot be marked **Paid** without recording a verified **Payment Settlement Reference** (e.g., bank transfer slip or COD receipt ID).
- **Cancellation & Single Stock Restoration**: Cancelling an undelivered order transactionally restores purchased quantities back to SKU inventory **once** (`stock_restored = 1`), logs a `stock_movements` audit entry, and marks any settled payment as `refunded`.

---

## 8. Customer Management (`/admin/customers`)

- **Directory & Inspection**: Search and filter accounts by status (`Active`, `Deactivated`) or role (`Customer`, `Administrator`). Open any customer's **Profile** modal to view their saved addresses, order count, total spend, and complete order history.
- **Account Activation / Deactivation**: Deactivating a customer immediately revokes their active tokens and blocks login while preserving historical orders.
- **Self-Protection & Order-History Guards**: Administrators cannot demote/deactivate/delete their own active session account, and customer accounts with existing orders are protected against deletion (`409 Conflict`).
- **Support Tickets**: View customer inquiries submitted from the storefront and post administrative replies to mark tickets `resolved`.

---

## 9. Inventory Management (`/admin/inventory`)

- **SKU Health Monitoring**: View active SKUs, total units on hand, low-stock items (based on your configured threshold), and out-of-stock items. All variations of a product share its authoritative SKU stock pool.
- **Transaction-Safe Adjustments**: Choose **Add / Deduct (+/-)** or **Set Exact Stock**, select a mandatory audit reason (`Supplier Restock`, `Physical Inventory Audit`, `Damaged / Loss`, `Customer Return`, `Manual Adjustment`), and add an optional note. Negative resulting inventory is strictly rejected.
- **Movement History**: Filter the immutable `stock_movements` ledger by SKU to audit initial stock, customer order deductions, cancellation restorations, and manual adjustments.

---

## 10. Coupon Management (`/admin/coupons`)

- **Flexible Discount Rules**: Create **Percentage (`1%–90%`)** or **Fixed Amount** coupons with optional minimum purchase thresholds, maximum discount caps, start dates, expiry dates, and total redemption limits.
- **Lifecycle Controls**: Monitor real-time redemptions (`usageCount / usageLimit`) and lifecycle badges (`Active`, `Scheduled`, `Expired`, `Limit Reached`, `Paused`), or pause/edit/delete codes at any time. All cart, checkout, and order calculations validate against these exact backend rules.

---

## 11. Review Moderation (`/admin/reviews`)

- **Ratings Overview**: Track total submitted reviews, live average star rating, 5-star reviews, and low-rating reviews (`≤ 3★`) needing attention.
- **Filter & Moderate**: Search by reviewer name, comment text, product name, or SKU; filter by product or star rating; and delete spam or inappropriate reviews (which transactionally recalculates the product's aggregate rating and review count).

---

## 12. Reports & Store Settings (`/admin/reports` & `/admin/settings`)

- **Reports (`/admin/reports`)**: Inspect category revenue distribution, payment method breakdown, top-selling products, active promo campaigns, newsletter subscriber counts, total inventory retail valuation, and export category sales to **CSV**.
- **Store Settings (`/admin/settings`)**: Single source of truth for:
  - Store Name, Support Email, Support Phone, and Headquarters Address (synced to Navbar & Footer).
  - Currency Code & Symbol (`USD $`, `EUR €`, `GBP £`, `LKR Rs.`, `CAD CA$`, `AUD A$`).
  - Applicable Tax Rate (`%`), Standard Delivery Fee, Express Priority Fee, and Free Standard Delivery Threshold (immediately applied to Cart & Checkout totals).
  - Low-Stock Alert Threshold, Operational Status, and Order Processing SLA note.

---

## 13. Troubleshooting

- **`401 Authentication required` or redirected to `/admin/login`**:
  Your 12-hour admin session expired or your `token_version` changed after a password update. Sign in again at `/admin/login`.
- **`403 Admin privileges required`**:
  You are signed in with a `customer` account. Sign out and sign in at `/admin/login` using your owner administrator email.
- **`429 Too many failed login attempts`**:
  Brute-force protection temporarily locks repeated failed logins for 15 minutes (`Retry-After` header indicates remaining wait time).
- **CORS blocked when accessing backend from a custom port/domain**:
  Update `FRONTEND_ORIGIN` in `backend/.env` (comma-separated origins, e.g., `http://localhost:5173`) and restart the backend server (`npm run dev` in `backend/`).
- **Image upload rejected (`400`)**:
  Only genuine raster images (`JPG`, `PNG`, `WEBP`, `GIF` up to 5 MB for products / 3 MB for avatars) pass binary magic-byte verification; SVG or renamed non-image files are blocked for security.
- **Forgot administrator password**:
  Public `/forgot-password` is restricted to customer accounts to protect privileged access. Reset your owner password from the server terminal using `cd backend && npm run setup:admin -- --reset-password`.
