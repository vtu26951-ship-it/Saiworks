# Stitch Atelier Project Structure

## Frontend

This recreated project is a static frontend application.

- `index.html` is the default home route and forwards to the dashboard.
- `screens.html` is the screen launcher for all recreated pages.
- `stitch_order_dashboard/code.html` is the main dashboard.
- `stitch_customer_details/code.html` is the customer detail view.
- `stitch_working_count/code.html` is the production count view.
- `stitch_business_ledger/code.html` is the ledger view.
- `stitch_history_analytics/code.html` is the analytics/history view.
- `stitch_design_catalog/code.html` is the design catalog view.
- `assets/premium-motion.css` contains the premium animation styling.
- `assets/premium-motion.js` contains reveal animations, counters, hover effects, ripple effects, nav motion, parallax, and celebration animation.
- `assets/design-data.js` is the generated design catalog data parsed from image filenames.
- `assets/design-catalog.js` renders the Design Info catalog, search, filters, sorting, stats, and lazy image grid.
- `designs/` contains the copied design image folders used by the Design Info page.
- `server.js` is the Node.js backend that serves the app, auth APIs, design APIs, and uploaded images.
- `database/schema.sql` creates the MySQL database tables.
- `login.html` and `signup.html` provide authentication screens.
- `uploads/designs/` stores admin-uploaded custom design images at runtime.

## Backend

The original ZIP did not include a backend. This recreation now includes a Node.js backend with MySQL storage.

Backend features:

- User sign-up and login
- Admin role support
- JWT-style signed auth token
- MySQL storage for users and uploaded designs
- Server-side image upload storage
- Admin-only custom design creation API
