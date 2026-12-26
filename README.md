# Vehicle Rental Management System (Veloce Fleet)

Full-stack Vehicle Rental Management System built with **Node.js**, **Express**, **MongoDB Atlas**, **Mongoose (CommonJS)**, and a **vanilla HTML/CSS/JS** frontend served from `frontend/`.

## Features

- Roles: **customer** and **admin** only.
- Uses **PUT** for all updates and state transitions (never `PATCH`).
- No payment module or SQLite dependency.
- Automatic server-side vehicle pricing (`type`, `category`, and `comfortLevel`).
- Driving licence upload (PDF or JPG/JPEG, max 2 MB) with extension, MIME, and magic-byte checks (`%PDF` / `FF D8 FF`) stored privately in `backend/uploads/licences/`.
- Overlap-safe bookings using Mongoose queries and atomic `bookingVersion` updates.
- Late fee rule: `ceil(lateDays) × pricePerDay × 1.5`.
- Strict rental status flow: `pending → approved → active → completed` (cancellation allowed only from `pending` or `approved`).
- Streaming CSV rental report (`GET /api/reports/rentals.csv`) using a Mongoose cursor, `Transform` stream, and `pipeline()`.
- Plain-text invoice download (`GET /api/rentals/:id/invoice`) for owners and admins.
- Automatic gzip compression of previous days' log files (`utils/compressLogs.js`).

## Folder Structure

```text
frontend/
  index.html        App layout and navigation shell
  styles.css        Apple-inspired vibrant dark UI styles
  app.js            Vanilla JS SPA client

backend/
  config/           Database connection (db.js)
  models/           User, Vehicle, Rental, Review, Maintenance, DamageReport
  controllers/      One controller file per feature
  routes/           Modular Express route files
  middleware/       auth, role, validate, upload, errorHandler
  utils/            logger.js, compressLogs.js
  scripts/          seed.js
  uploads/vehicles/ Publicly served vehicle JPG/JPEG images ONLY
  uploads/licences/ Private driving licence files (never served publicly)
  uploads/damages/  Private damage report photos (never served publicly)
  logs/             Daily app-YYYY-MM-DD.log files (older logs auto-gzipped)
  server.js         Express entry point
```

## Setup

1. Install dependencies:
   ```bash
   npm install
   ```

2. Create a `.env` file in the project root (see `.env.example`):
   ```env
   PORT=5000
   MONGO_URI=your_mongodb_atlas_connection_string
   JWT_SECRET=replace_with_a_long_random_secret_string
   ```
   *Note: MongoDB Atlas supports transactions out of the box (replica set).*

3. Seed sample vehicles:
   ```bash
   node backend/scripts/seed.js
   ```

4. Place your local JPG images inside `backend/uploads/vehicles/` using these exact filenames (no hotlinked URLs):
   - `hatchback-standard.jpg` (Maruti Suzuki Swift)
   - `hatchback-premium.jpg` (Hyundai i20 N Line)
   - `sedan-standard.jpg` (Honda City)
   - `sedan-luxury.jpg` (BMW 3 Series)
   - `suv-premium.jpg` (Mahindra XUV700)
   - `suv-luxury.jpg` (Toyota Fortuner Legender)
   - `muv-standard.jpg` (Maruti Suzuki Ertiga)
   - `muv-premium.jpg` (Toyota Innova Hycross)
   - `sports-premium.jpg` (Ford Mustang GT)
   - `sports-luxury.jpg` (Porsche 911 Carrera)
   - `bike-standard.jpg` (Royal Enfield Classic 350)
   - `scooter-standard.jpg` (Ather 450X)
   - `van-standard.jpg` (Force Traveller)

   If a vehicle image is missing, the UI displays an inline SVG placeholder.

5. Start the server:
   ```bash
   npm start
   # or with nodemon during development:
   npm run dev:server
   ```

   Open `http://localhost:5000` in your browser.

6. Manually compress old logs anytime:
   ```bash
   node utils/compressLogs.js
   ```
   *(This also runs automatically in the background on server startup.)*

## Creating the First Admin Account

Registration never accepts `role` or `isVerified` from the request body, so every new account starts as a `customer`. To promote your first admin:

1. Start the server and register a normal user account via the UI (`#/auth`) or `POST /api/auth/register`.
2. Open **MongoDB Atlas** → select your cluster → **Browse Collections**.
3. Open your database and click the **`users`** collection.
4. Find the user document by `email` and click the **Edit Document** (pencil) icon.
5. Change `"role": "customer"` to `"role": "admin"`.
6. Click **Update**.
7. Log in again via `POST /api/auth/login` or the UI so you receive a fresh JWT containing `{ id, role: "admin" }`.

## API Routes Summary

### Public
- `POST /api/auth/register` — Register a customer (`role` and `isVerified` ignored)
- `POST /api/auth/login` — Login and receive an `HS256` JWT
- `GET /api/vehicles` — List vehicles with filters (`type`, `category`, `comfortLevel`, `fuel`, `brand`, `status`, `minSeats`, `minPrice`, `maxPrice`, `sort`)
- `GET /api/vehicles/:id` — Vehicle details
- `GET /api/reviews/vehicle/:vehicleId` — Vehicle reviews and average rating

### Authenticated
- `GET /api/auth/me` — Current user profile

### Customer
- `POST /api/users/licence` — Upload driving licence (`licence` file field; resets `isVerified` to `false`)
- `POST /api/rentals` — Create rental booking (requires verified licence, available vehicle, no overlapping dates)
- `GET /api/rentals/my` — Current customer's rentals
- `PUT /api/rentals/:id/cancel` — Cancel own `pending` or `approved` rental
- `POST /api/reviews` — Review own non-cancelled rental (one review per rental; saves user name & email)

### Owner or Admin
- `GET /api/users/:id/licence` — View protected driving licence file
- `GET /api/rentals/:id/invoice` — Download plain-text invoice (includes rental charge, late fee, and damage fines)

### Admin
- `GET /api/users` — List all users
- `PUT /api/users/:id/verify` — Approve, reject (with reason), or revoke a customer's driving licence
- `POST /api/vehicles` — Create vehicle (`pricePerDay` auto-calculated)
- `PUT /api/vehicles/:id` — Update vehicle (`findById`, `set`, `save` recalculates `pricePerDay`)
- `DELETE /api/vehicles/:id` — Delete vehicle (blocked if pending/approved/active rentals exist)
- `POST /api/vehicles/:id/image` — Upload JPG/JPEG vehicle image (`image` file field, max 2 MB)
- `GET /api/rentals` — List all rentals (optional `?status=`)
- `PUT /api/rentals/:id/status` — Update rental status (`pending → approved → active → completed`, or cancel from `pending`/`approved`)
- `GET / POST /api/maintenance`, `GET / PUT / DELETE /api/maintenance/:id`
- `GET / POST /api/damages`, `GET / PUT / DELETE /api/damages/:id`, `GET /api/damages/:id/photos/:filename`
- `GET /api/reports/rentals.csv` — Stream rentals CSV report

## Frontend Auth Note

The frontend stores your JWT strictly in JavaScript memory (never in `localStorage` or `sessionStorage`). Refreshing the browser tab signs you out so tokens are not left persisted in browser storage.

## Backend Syllabus Coverage (Modules 1–10)

| Module | Topic | Files |
| :--- | :--- | :--- |
| Module 1 | Node.js, Express, HTTP Methods & Modular Routing | `backend/server.js`, `backend/routes/*.js` |
| Module 3 | RESTful APIs, Query/Route Params & Validation | `backend/routes/*.js`, `backend/middleware/validate.js` |
| Module 4 | Auth, Password Hashing (`bcrypt`) & JWT | `backend/controllers/authController.js`, `backend/middleware/auth.js` |
| Module 5 | Custom Middleware, RBAC & Error Logging | `backend/middleware/role.js`, `backend/middleware/errorHandler.js`, `backend/utils/logger.js` |
| Module 6 | File Handling (`fs`), `Buffer` & `async/await` | `backend/middleware/upload.js`, `backend/utils/logger.js` |
| Module 7 | Streams, `Transform` & `pipeline()` | `backend/controllers/reportController.js`, `backend/utils/compressLogs.js` |
| Module 8 | MongoDB Atlas, Mongoose Schemas & Models | `backend/config/db.js`, `backend/models/*.js` |
| Module 9 | CRUD APIs, Filtering, Case-Insensitive Search & Sorting | `backend/controllers/vehicleController.js`, `backend/controllers/*.js` |
| Module 10 | Secure MongoDB APIs (Auth + RBAC + CRUD Integration) | All protected routes under `/api/*` |

*(SQLite from Module 2 is intentionally omitted because this project uses MongoDB Atlas exclusively.)*
