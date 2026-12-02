USE hotel_booking;

INSERT INTO rooms (room_number, type, price_per_night) VALUES
('101', 'Single', 110.00),
('102', 'Single', 115.00),
('201', 'Double', 165.00),
('202', 'Double', 175.00),
('203', 'Double', 180.00),
('301', 'Suite', 290.00),
('302', 'Suite', 340.00);

INSERT INTO guests (full_name, email, phone, id_number, address) VALUES
('Elena Vance', 'elena.vance@example.com', '+1-555-0142', 'P-884210', '42 Maple Ave, Boston, MA'),
('Marcus Sterling', 'm.sterling@example.com', '+1-555-0198', 'P-392014', '118 Oak St, Chicago, IL'),
('Priya Nair', 'priya.nair@example.com', '+1-555-0175', 'DL-772190', '905 Pine Rd, Seattle, WA'),
('Lucas Moretti', 'lucas.moretti@example.com', '+1-555-0123', 'P-512903', '210 Cedar Ln, Austin, TX'),
('Sophia Lindqvist', 'sophia.l@example.com', '+1-555-0164', 'P-640112', '74 Birch Way, Portland, OR');

INSERT INTO services (name, description, price) VALUES
('Artisan Breakfast', 'Freshly baked pastries, seasonal fruit, eggs to order, and espresso.', 28.00),
('Airport Pickup', 'Private chauffeur transfer from the airport directly to the hotel.', 65.00),
('Botanical Spa Session', '60-minute aromatherapy massage and thermal lounge access.', 120.00),
('Late Check-out', 'Extend your departure time until 3:00 PM.', 45.00),
('Evening Wine & Cheese', 'Curated local wine pairing with artisanal cheeses.', 55.00);

-- Active checked-in stay (started 2 days ago, ends in 2 days)
INSERT INTO bookings (room_id, room_number_snapshot, guest_id, check_in, check_out, room_price_per_night, status, notes)
VALUES
(3, '201', 1, DATE_SUB(CURDATE(), INTERVAL 2 DAY), DATE_ADD(CURDATE(), INTERVAL 2 DAY), 165.00, 'Checked-in', 'Quiet room requested'),
-- Active checked-in stay checking out today
(6, '301', 2, DATE_SUB(CURDATE(), INTERVAL 3 DAY), CURDATE(), 290.00, 'Checked-in', 'VIP suite guest'),
-- Confirmed arriving today
(1, '101', 3, CURDATE(), DATE_ADD(CURDATE(), INTERVAL 3 DAY), 110.00, 'Confirmed', 'Early arrival around 1 PM'),
-- Confirmed upcoming stay
(4, '202', 4, DATE_ADD(CURDATE(), INTERVAL 3 DAY), DATE_ADD(CURDATE(), INTERVAL 6 DAY), 175.00, 'Confirmed', 'Anniversary trip'),
-- Past completed stay
(7, '302', 5, DATE_SUB(CURDATE(), INTERVAL 8 DAY), DATE_SUB(CURDATE(), INTERVAL 5 DAY), 340.00, 'Checked-out', 'Paid in full');

INSERT INTO booking_services (booking_id, service_id, quantity, unit_price) VALUES
(1, 1, 2, 28.00),
(1, 3, 1, 120.00),
(2, 2, 1, 65.00),
(2, 5, 1, 55.00),
(3, 2, 1, 65.00),
(5, 1, 3, 28.00),
(5, 4, 1, 45.00);
