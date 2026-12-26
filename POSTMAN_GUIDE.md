# Postman Testing Guide

Use this checklist to verify every API route, validation rule, file check, and security boundary.

## 1. Create a Postman Environment

| Variable | Initial Value |
| :--- | :--- |
| `baseUrl` | `http://localhost:5000` |
| `customerToken` | *(leave blank)* |
| `adminToken` | *(leave blank)* |
| `customerId` | *(leave blank)* |
| `vehicleId` | *(leave blank)* |
| `rentalId` | *(leave blank)* |
| `maintenanceId` | *(leave blank)* |
| `damageId` | *(leave blank)* |

For protected requests, set **Authorization → Bearer Token** to `{{customerToken}}` or `{{adminToken}}`.

---

## 2. Authentication & Privilege Check

### Register Customer (and confirm `role`/`isVerified` are ignored)
- **POST** `{{baseUrl}}/api/auth/register`
- Body (`raw` JSON):
  ```json
  {
    "name": "Aarav Test",
    "email": "aarav@example.com",
    "password": "Password123",
    "role": "admin",
    "isVerified": true
  }
  ```
- **Expect:** `201 Created` with `user.role: "customer"` and `user.isVerified: false`.
- Save `token` → `customerToken`, `user.id` → `customerId`.

### Login
- **POST** `{{baseUrl}}/api/auth/login`
- Body:
  ```json
  {
    "email": "aarav@example.com",
    "password": "Password123"
  }
  ```
- **Expect:** `200 OK` with `{ token, user }`.

### Admin Promotion & Login
1. Register a second email (e.g., `admin@example.com`).
2. In MongoDB Atlas → `users` collection, edit that document and set `"role": "admin"`.
3. Call `POST {{baseUrl}}/api/auth/login` with `admin@example.com` and save `token` → `adminToken`.

---

## 3. Vehicles & Filters

### Create Vehicle (Admin)
- **POST** `{{baseUrl}}/api/vehicles` (Bearer `{{adminToken}}`)
- Body:
  ```json
  {
    "regNumber": "TS09ZZ9999",
    "brand": "Toyota",
    "model": "Fortuner",
    "type": "car",
    "category": "suv",
    "comfortLevel": "luxury",
    "fuel": "diesel",
    "mileage": 12.5,
    "seats": 7
  }
  ```
- **Expect:** `201 Created` with auto-calculated `pricePerDay: 4480`. Save `_id` → `vehicleId`.

### Update Vehicle Price Recalculation (Admin, PUT only)
- **PUT** `{{baseUrl}}/api/vehicles/{{vehicleId}}` (Bearer `{{adminToken}}`)
- Body: `{ "comfortLevel": "standard" }`
- **Expect:** `200 OK` with `pricePerDay: 2800`.

### Upload Vehicle Image (Admin)
- **POST** `{{baseUrl}}/api/vehicles/{{vehicleId}}/image` (Bearer `{{adminToken}}`)
- Body: `form-data`, key `image` (File, `.jpg`/`.jpeg`, ≤ 2 MB).
- **Expect:** `200 OK` with `vehicle.image` starting with `/uploads/vehicles/`.
- Open `{{baseUrl}}{{vehicle.image}}` in browser to verify it is publicly served.

### Combined Filters & Sorting (Public)
- **GET** `{{baseUrl}}/api/vehicles?category=suv&comfortLevel=luxury&fuel=diesel`
- **GET** `{{baseUrl}}/api/vehicles?brand=toyota&minSeats=5&minPrice=1000&maxPrice=6000&sort=price_desc`
- **GET** `{{baseUrl}}/api/vehicles?type=invalid` → **Expect:** `400 Bad Request`.

---

## 4. Driving Licence Upload & Verification

### Reject Fake File
- Rename a `.txt` file to `fake.pdf` and upload via **POST** `{{baseUrl}}/api/users/licence` (Bearer `{{customerToken}}`, `form-data` key `licence`).
- **Expect:** `400 Bad Request` (`Invalid licence file content...`). Confirm no file remains in `uploads/licences/`.

### Upload Real PDF or JPG Licence
- **POST** `{{baseUrl}}/api/users/licence` (Bearer `{{customerToken}}`, `form-data` key `licence`).
- **Expect:** `200 OK`, `user.licenceFile: true`, `user.isVerified: false`.

### Confirm Private Storage
- Try accessing `{{baseUrl}}/uploads/licences/<filename>` directly → **Expect:** `404`.
- **GET** `{{baseUrl}}/api/users/{{customerId}}/licence` without token → **Expect:** `401`.
- **GET** `{{baseUrl}}/api/users/{{customerId}}/licence` with owner (`{{customerToken}}`) or admin (`{{adminToken}}`) → **Expect:** `200 OK`.

### Verify Licence (Admin)
- **PUT** `{{baseUrl}}/api/users/{{customerId}}/verify` (Bearer `{{adminToken}}`)
- Body: `{ "isVerified": true }`
- **Expect:** `200 OK` with `user.isVerified: true`.

---

## 5. Bookings, Overlaps, Status Flow & Late Fees

### Block Past Dates
- **POST** `{{baseUrl}}/api/rentals` (Bearer `{{customerToken}}`) with `startDate: "2020-01-01"`.
- **Expect:** `400 Bad Request`.

### Create Valid Rental
- **POST** `{{baseUrl}}/api/rentals` (Bearer `{{customerToken}}`)
- Body (use future dates):
  ```json
  {
    "vehicle": "{{vehicleId}}",
    "startDate": "2027-02-01",
    "endDate": "2027-02-04"
  }
  ```
- **Expect:** `201 Created`, `totalAmount` = `3 × pricePerDay`, `status: "pending"`. Save `_id` → `rentalId`.

### Block Overlapping Rental
- Repeat with `startDate: "2027-02-02"`, `endDate: "2027-02-06"`.
- **Expect:** `409 Conflict`.

### Customer Rentals & Cancellation Check
- **GET** `{{baseUrl}}/api/rentals/my` (Bearer `{{customerToken}}`) → **Expect:** `200 OK`.
- **PUT** `{{baseUrl}}/api/rentals/{{rentalId}}/cancel` works only while `pending` or `approved`.

### Admin Status Flow & Late Fee
- **PUT** `{{baseUrl}}/api/rentals/{{rentalId}}/status` (Bearer `{{adminToken}}`):
  1. `{ "status": "approved" }` → `200 OK`
  2. `{ "status": "active" }` → `200 OK`
  3. Try `{ "status": "cancelled" }` → `400 Bad Request` (invalid transition)
  4. `{ "status": "completed", "returnDate": "2027-02-06" }` → `200 OK`, `lateFee` = `2 × pricePerDay × 1.5`.

---

## 6. Reviews

- **POST** `{{baseUrl}}/api/reviews` (Bearer `{{customerToken}}`)
  ```json
  {
    "rental": "{{rentalId}}",
    "rating": 5,
    "comment": "Clean car and smooth drive."
  }
  ```
- **Expect:** `201 Created`. Posting again for the same `rentalId` → `409 Conflict`.
- **GET** `{{baseUrl}}/api/reviews/vehicle/{{vehicleId}}` → **Expect:** `200 OK` with `averageRating`, `count`, and `reviews`.

---

## 7. Maintenance & Damage Reports (Admin)

- **POST** `{{baseUrl}}/api/maintenance` (Bearer `{{adminToken}}`) with `{ vehicle, description, cost, status: "in-progress" }` → also sets vehicle status to `maintenance`.
- **PUT** `{{baseUrl}}/api/maintenance/{{maintenanceId}}` with `{ "status": "completed" }` → restores vehicle status to `available`.
- **POST** `{{baseUrl}}/api/damages` (Bearer `{{adminToken}}`, `form-data` with `rental`, `description`, `fine`, and optional `photos` JPG files).
- **GET** `{{baseUrl}}/api/damages/{{damageId}}/photos/<filename>` (Bearer `{{adminToken}}`) → returns photo; public `/uploads/damages/...` returns `404`.

---

## 8. Invoice & Streaming CSV Report

- **GET** `{{baseUrl}}/api/rentals/{{rentalId}}/invoice` (Bearer `{{customerToken}}` or `{{adminToken}}`) → downloads `invoice-<id>.txt` including base charge, late fee, and damage fines.
- **GET** `{{baseUrl}}/api/reports/rentals.csv` (Bearer `{{adminToken}}`) → streams CSV download. Calling as a customer returns `403 Forbidden`.
