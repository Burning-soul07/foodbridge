
# FoodBridge — Surplus Food Redistribution Platform

Connecting local restaurants and food stalls so they can donate there leftover food for poor peoples

FoodBridge is a full-stack web application that connects food donors (restaurants, canteens, bakeries, and caterers) with NGOs and volunteers to share surplus edible food before it spoils. Built as a Web Development Capstone Project aligned with **UN Goal 12 (Responsible Consumption and Production)** and **Goal 2 (Zero Hunger)**.

## Features
- **Role-Based Authentication:** Register and sign in as a **Food Donor** or **NGO** using `bcryptjs` password hashing and JWT (`jsonwebtoken`) Bearer tokens.
- **Live Impact Ledger:** Real-time counts pulled from MySQL showing *Meals Redistributed*, *Open Batches*, *Verified Partners*, and *Live Servings Ready*.
- **Donor Dispatch Flow:** Slide-over form to publish surplus batches with category (`Veg`, `Non-Veg`, `Packaged`), servings, pickup address, and best-before time.
- **Single-Claim Locking:** NGOs can claim an available batch in one click; the database locks it to prevent duplicate pickups, then marks it completed on handover.
- **Search, Filters & Views:** Search by food, donor, or area, filter by status/category, sort by newest/expiring soon/most servings, and toggle between **Cards** and **Table** views plus **Dark / Light** mode.
- **Live Expiry Countdowns:** Displays remaining time before each batch's best-before deadline.

## Tech Stack
- **Frontend:** HTML5, CSS3, Vanilla JavaScript
- **Backend:** Node.js, Express.js (`cors`, `dotenv`)
- **Database:** MySQL (XAMPP / phpMyAdmin) via `mysql2`
- **Security:** `bcryptjs`, `jsonwebtoken`

## Project Structure
```text
foodbridge/
├── middleware/
│   └── auth.js
├── public/
│   ├── app.js
│   ├── index.html
│   └── styles.css
├── routes/
│   ├── auth.js
│   └── listings.js
├── .gitignore
├── db.js
├── package.json
└── server.js
