# L'Atelier Hotel Management System

A responsive hotel operations dashboard for managing rooms, guests, bookings, and guest services. The application is built with PHP, MySQL, vanilla JavaScript, HTML, and CSS.

## Features

- Daily occupancy and booking metrics
- Active stay and today's arrival/departure views
- Room inventory and availability management
- Guest registration and search
- Booking creation, status changes, cancellation, and restoration
- Booking add-on services and line totals
- Responsive desktop and mobile interface

## Requirements

- PHP 8.0 or newer
- MySQL 8 or MariaDB 10.5 or newer
- A local web server such as XAMPP Apache
- A modern browser

## Installation

1. Clone the repository into an Apache web root:

   ```bash
   git clone https://github.com/gajjaryash19/hotel-management-system.git
   cd hotel-management-system
   ```

2. Start Apache and MySQL in XAMPP.

3. Create the database and seed sample data:

   - Open `http://localhost/phpmyadmin`
   - Import `sql/schema.sql`
   - Import `sql/seed.sql`

4. Confirm the database settings in `config/db.php`. The default settings are:

   ```php
   DB_HOST = '127.0.0.1'
   DB_NAME = 'hotel_booking'
   DB_USER = 'root'
   DB_PASS = ''
   ```

5. Open the application:

   ```text
   http://localhost/practice-2/
   ```

## Project Structure

```text
api/          PHP JSON API endpoints
assets/css/   Application styles
assets/js/    Front-end application logic
config/       Database configuration
sql/          Database schema and seed data
index.html    Main application interface
```

## Development Notes

- API responses use JSON and expect the MySQL database to be available.
- Room numbers must be unique.
- Confirmed and checked-in bookings prevent overlapping reservations for the same room.
- Rooms with active or upcoming bookings cannot be deleted.
