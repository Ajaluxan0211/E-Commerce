# AUREXA Fullstack E-Commerce Platform

Fullstack E-Commerce application structured with two completely separate interfaces (**Customer Storefront UI** and **Protected Admin Console UI**) communicating with a Node.js / Express MVC REST API and SQLite database.

## Routes Overview

| Route | Purpose | Access |
| :--- | :--- | :--- |
| `/` | Customer Homepage (Hero, Features, Specs, Special Offers, Why Choose Us, Reviews, Shop, Support, Newsletter) | Everyone |
| `/shop` | Browse, Search & Filter Products | Everyone |
| `/product/:id` | Full Product Details & Specifications | Everyone |
| `/cart` | Shopping Cart & Promo Coupons | Customer / Everyone |
| `/checkout` | Shipping & Encrypted Payment Checkout | Customer / Everyone |
| `/track-order` | Live 5-Stage Order & Delivery Tracker | Customer / Everyone |
| `/profile` | Manage Customer Profile & Order History | Authenticated Customer |
| `/login` | Customer Login | Everyone |
| `/register` | Customer Registration | Everyone |
| `/admin/login` | Dedicated Admin Login (hidden from Customer Navbar) | Everyone can view login |
| `/admin/dashboard` | Executive Overview & Sales KPIs | **Admin Only** |
| `/admin/products` | Product CRUD, Image Upload & Inventory Stock | **Admin Only** |
| `/admin/categories` | Category CRUD & Department Stock Counts | **Admin Only** |
| `/admin/orders` | Order Verification, Payments & Delivery Pipeline | **Admin Only** |
| `/admin/customers` | Customer Account Management & Support Tickets | **Admin Only** |
| `/admin/reports` | Sales Analytics, CSV Export & Promo Campaigns | **Admin Only** |

## Architecture

- **`frontend/src/`**: Organized into `assets/`, `components/`, `pages/`, `admin/` (`pages/`, `components/`, `layouts/`), `layouts/`, `routes/`, `context/`, `services/`, and `hooks/`.
- **`backend/src/`**: Organized into `config/`, `models/`, `controllers/`, `middleware/`, and `routes/` backed by SQLite (`users`, `categories`, `products`, `orders`, `order_items`, `payments`, `promo_codes`, `support_tickets`, `newsletter_subscribers`).

## Seeded Accounts

- **Admin Portal (`/admin/login`)**: `admin@aurexa.com` / `Admin@123`
- **Customer Portal (`/login`)**: `demo@aurexa.com` / `Customer@123`

## Running Locally

```powershell
# Terminal 1 — Backend (http://localhost:5000)
cd backend
npm run dev

# Terminal 2 — Frontend (http://localhost:5173)
cd frontend
npm run dev
```
