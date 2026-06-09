# Stitch Backend Setup

This project now includes a Node.js backend and MySQL database schema.

## 1. Install Dependencies

```bash
npm install
```

## 2. Create MySQL Database

Run this SQL file in MySQL:

```bash
mysql -u root -p < database/schema.sql
```

If you already created the database earlier, run the same schema file again. It uses `CREATE TABLE IF NOT EXISTS` and will add the required `orders` table.

## 3. Configure Environment

Copy `.env.example` to `.env` and update the values:

```bash
copy .env.example .env
```

Important values:

- `MYSQL_USER`
- `MYSQL_PASSWORD`
- `MYSQL_DATABASE`
- `JWT_SECRET`
- `ADMIN_INVITE_CODE`

## 4. Start Server

```bash
npm start
```

Open:

```text
http://127.0.0.1:8080
```

## Admin Flow

1. Open `signup.html`.
2. Choose `Admin`.
3. Enter the invite code from `ADMIN_INVITE_CODE`.
4. Login or continue directly after signup.
5. Go to Design Info and click the bottom-right add button.

Only admin users can upload new designs. Uploaded images are stored in:

```text
uploads/designs/
```

Design records are stored in the MySQL `designs` table.
