<?php
declare(strict_types=1);

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/helpers.php';

$method = require_method(['GET', 'POST', 'PUT', 'DELETE']);
$pdo = get_db();
$allowedStatuses = ['Confirmed', 'Checked-in', 'Checked-out', 'Cancelled'];

function find_overlapping_booking(PDO $pdo, int $roomId, string $checkIn, string $checkOut, ?int $excludeBookingId = null): ?array
{
    $sql = "
        SELECT b.id, b.check_in, b.check_out, b.status, g.full_name AS guest_name
        FROM bookings b
        JOIN guests g ON g.id = b.guest_id
        WHERE b.room_id = ?
          AND b.status IN ('Confirmed', 'Checked-in')
          AND b.check_in < ?
          AND b.check_out > ?
    ";
    $params = [$roomId, $checkOut, $checkIn];
    if ($excludeBookingId !== null) {
        $sql .= ' AND b.id != ?';
        $params[] = $excludeBookingId;
    }
    $sql .= ' LIMIT 1';

    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    $row = $stmt->fetch();
    return $row ?: null;
}

try {
    if ($method === 'GET') {
        $where = [];
        $params = [];

        if (!empty($_GET['guest_id'])) {
            $where[] = 'b.guest_id = ?';
            $params[] = (int) $_GET['guest_id'];
        }
        if (!empty($_GET['room_id'])) {
            $where[] = 'b.room_id = ?';
            $params[] = (int) $_GET['room_id'];
        }
        if (!empty($_GET['check_in'])) {
            $checkIn = trim((string) $_GET['check_in']);
            if (!is_valid_date($checkIn)) {
                send_error('Invalid check-in date filter.');
            }
            $where[] = 'b.check_in = ?';
            $params[] = $checkIn;
        }
        if (!empty($_GET['status'])) {
            $status = trim((string) $_GET['status']);
            if (!in_array($status, $allowedStatuses, true)) {
                send_error('Invalid status filter.');
            }
            $where[] = 'b.status = ?';
            $params[] = $status;
        }
        if (!empty($_GET['active_only']) && $_GET['active_only'] === '1') {
            $where[] = "b.status = 'Checked-in'";
        }

        $sql = "
            SELECT
                b.id,
                b.room_id,
                COALESCE(r.room_number, b.room_number_snapshot) AS room_number,
                COALESCE(r.type, 'Deleted Room') AS room_type,
                b.guest_id,
                g.full_name AS guest_name,
                g.email AS guest_email,
                g.phone AS guest_phone,
                b.check_in,
                b.check_out,
                b.room_price_per_night,
                b.status,
                b.notes,
                b.created_at,
                DATEDIFF(b.check_out, b.check_in) AS nights
            FROM bookings b
            LEFT JOIN rooms r ON r.id = b.room_id
            JOIN guests g ON g.id = b.guest_id
        ";
        if ($where) {
            $sql .= ' WHERE ' . implode(' AND ', $where);
        }
        $sql .= " ORDER BY (b.status = 'Checked-in') DESC, b.check_in DESC, b.id DESC";

        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);
        $rows = $stmt->fetchAll();

        $bookingIds = array_map(static fn($r) => (int) $r['id'], $rows);
        $servicesByBooking = [];

        if ($bookingIds) {
            $placeholders = implode(',', array_fill(0, count($bookingIds), '?'));
            $svcStmt = $pdo->prepare("
                SELECT
                    bs.id,
                    bs.booking_id,
                    bs.service_id,
                    s.name AS service_name,
                    bs.quantity,
                    bs.unit_price,
                    (bs.quantity * bs.unit_price) AS line_total
                FROM booking_services bs
                JOIN services s ON s.id = bs.service_id
                WHERE bs.booking_id IN ({$placeholders})
                ORDER BY bs.id ASC
            ");
            $svcStmt->execute($bookingIds);
            foreach ($svcStmt->fetchAll() as $svc) {
                $bid = (int) $svc['booking_id'];
                $servicesByBooking[$bid][] = [
                    'id' => (int) $svc['id'],
                    'service_id' => (int) $svc['service_id'],
                    'service_name' => $svc['service_name'],
                    'quantity' => (int) $svc['quantity'],
                    'unit_price' => (float) $svc['unit_price'],
                    'line_total' => (float) $svc['line_total'],
                ];
            }
        }

        $bookings = [];
        foreach ($rows as $row) {
            $id = (int) $row['id'];
            $nights = max(1, (int) $row['nights']);
            $rate = (float) $row['room_price_per_night'];
            $roomCost = round($nights * $rate, 2);
            $items = $servicesByBooking[$id] ?? [];
            $servicesTotal = 0.0;
            foreach ($items as $item) {
                $servicesTotal += $item['line_total'];
            }
            $servicesTotal = round($servicesTotal, 2);

            $bookings[] = [
                'id' => $id,
                'room_id' => $row['room_id'] !== null ? (int) $row['room_id'] : null,
                'room_number' => $row['room_number'],
                'room_type' => $row['room_type'],
                'guest_id' => (int) $row['guest_id'],
                'guest_name' => $row['guest_name'],
                'guest_email' => $row['guest_email'],
                'guest_phone' => $row['guest_phone'],
                'check_in' => $row['check_in'],
                'check_out' => $row['check_out'],
                'nights' => $nights,
                'room_price_per_night' => $rate,
                'room_cost' => $roomCost,
                'services_total' => $servicesTotal,
                'total_amount' => round($roomCost + $servicesTotal, 2),
                'status' => $row['status'],
                'is_active' => $row['status'] === 'Checked-in',
                'notes' => $row['notes'] ?? '',
                'services' => $items,
            ];
        }

        send_json(['ok' => true, 'bookings' => $bookings]);
    }

    if ($method === 'POST') {
        $data = get_json_input();
        $action = $data['action'] ?? 'create';

        if ($action === 'add_service') {
            $bookingId = (int) ($data['booking_id'] ?? 0);
            if ($bookingId <= 0) {
                send_error('Valid booking ID is required.');
            }

            $bStmt = $pdo->prepare('SELECT id, status FROM bookings WHERE id = ?');
            $bStmt->execute([$bookingId]);
            $booking = $bStmt->fetch();
            if (!$booking) {
                send_error('Booking not found.', 404);
            }
            if ($booking['status'] === 'Cancelled') {
                send_error('Cannot add services to a cancelled booking.', 409);
            }

            $items = $data['items'] ?? null;
            if (!is_array($items)) {
                $items = [[
                    'service_id' => $data['service_id'] ?? 0,
                    'quantity' => $data['quantity'] ?? 1,
                ]];
            }
            if (count($items) === 0) {
                send_error('Select at least one service to add.');
            }

            $pdo->beginTransaction();
            $svcLookup = $pdo->prepare('SELECT id, price FROM services WHERE id = ?');
            $insertSvc = $pdo->prepare('INSERT INTO booking_services (booking_id, service_id, quantity, unit_price) VALUES (?, ?, ?, ?)');

            foreach ($items as $item) {
                $serviceId = (int) ($item['service_id'] ?? 0);
                $qty = (int) ($item['quantity'] ?? 1);
                if ($serviceId <= 0 || $qty <= 0) {
                    $pdo->rollBack();
                    send_error('Each service must have a valid service ID and quantity >= 1.');
                }
                $svcLookup->execute([$serviceId]);
                $svcRow = $svcLookup->fetch();
                if (!$svcRow) {
                    $pdo->rollBack();
                    send_error("Service #{$serviceId} not found.", 404);
                }
                $insertSvc->execute([$bookingId, $serviceId, $qty, $svcRow['price']]);
            }
            $pdo->commit();

            send_json(['ok' => true, 'message' => 'Service(s) added to booking.'], 201);
        }

        // Create new booking
        $roomId = (int) ($data['room_id'] ?? 0);
        $guestId = (int) ($data['guest_id'] ?? 0);
        $checkIn = trim((string) ($data['check_in'] ?? ''));
        $checkOut = trim((string) ($data['check_out'] ?? ''));
        $notes = trim((string) ($data['notes'] ?? ''));
        $initialStatus = trim((string) ($data['status'] ?? 'Confirmed'));

        if ($roomId <= 0 || $guestId <= 0) {
            send_error('Please select both a room and a guest.');
        }
        if (!is_valid_date($checkIn) || !is_valid_date($checkOut)) {
            send_error('Valid check-in and check-out dates (YYYY-MM-DD) are required.');
        }
        if ($checkOut <= $checkIn) {
            send_error('Check-out date must be after check-in date.');
        }
        if (!in_array($initialStatus, ['Confirmed', 'Checked-in'], true)) {
            $initialStatus = 'Confirmed';
        }

        $roomStmt = $pdo->prepare('SELECT id, room_number, price_per_night FROM rooms WHERE id = ?');
        $roomStmt->execute([$roomId]);
        $room = $roomStmt->fetch();
        if (!$room) {
            send_error('Selected room not found.', 404);
        }

        $guestStmt = $pdo->prepare('SELECT id FROM guests WHERE id = ?');
        $guestStmt->execute([$guestId]);
        if (!$guestStmt->fetch()) {
            send_error('Selected guest not found.', 404);
        }

        $conflict = find_overlapping_booking($pdo, $roomId, $checkIn, $checkOut);
        if ($conflict) {
            send_error(
                "Room {$room['room_number']} is already booked from {$conflict['check_in']} to {$conflict['check_out']} ({$conflict['guest_name']}, {$conflict['status']}).",
                409
            );
        }

        $pdo->beginTransaction();
        $stmt = $pdo->prepare('
            INSERT INTO bookings (room_id, room_number_snapshot, guest_id, check_in, check_out, room_price_per_night, status, notes)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ');
        $stmt->execute([
            $roomId,
            $room['room_number'],
            $guestId,
            $checkIn,
            $checkOut,
            $room['price_per_night'],
            $initialStatus,
            $notes !== '' ? $notes : null,
        ]);
        $bookingId = (int) $pdo->lastInsertId();

        if (!empty($data['services']) && is_array($data['services'])) {
            $svcLookup = $pdo->prepare('SELECT id, price FROM services WHERE id = ?');
            $insertSvc = $pdo->prepare('INSERT INTO booking_services (booking_id, service_id, quantity, unit_price) VALUES (?, ?, ?, ?)');
            foreach ($data['services'] as $item) {
                $serviceId = (int) ($item['service_id'] ?? 0);
                $qty = max(1, (int) ($item['quantity'] ?? 1));
                if ($serviceId > 0) {
                    $svcLookup->execute([$serviceId]);
                    $svcRow = $svcLookup->fetch();
                    if ($svcRow) {
                        $insertSvc->execute([$bookingId, $serviceId, $qty, $svcRow['price']]);
                    }
                }
            }
        }
        $pdo->commit();

        send_json(['ok' => true, 'id' => $bookingId, 'message' => "Booking #{$bookingId} created for Room {$room['room_number']}."], 201);
    }

    if ($method === 'PUT') {
        $data = get_json_input();
        $id = (int) ($data['id'] ?? 0);
        $newStatus = trim((string) ($data['status'] ?? ''));

        if ($id <= 0) {
            send_error('Valid booking ID is required.');
        }
        if (!in_array($newStatus, $allowedStatuses, true)) {
            send_error('Invalid booking status.');
        }

        $bStmt = $pdo->prepare('SELECT * FROM bookings WHERE id = ?');
        $bStmt->execute([$id]);
        $booking = $bStmt->fetch();
        if (!$booking) {
            send_error('Booking not found.', 404);
        }

        if ($booking['status'] === 'Cancelled' && in_array($newStatus, ['Confirmed', 'Checked-in'], true)) {
            if ($booking['room_id'] === null) {
                send_error('Cannot reactivate booking: original room no longer exists.', 409);
            }
            $conflict = find_overlapping_booking($pdo, (int) $booking['room_id'], $booking['check_in'], $booking['check_out'], $id);
            if ($conflict) {
                send_error(
                    "Cannot reactivate: Room {$booking['room_number_snapshot']} now overlaps with {$conflict['guest_name']} ({$conflict['check_in']} to {$conflict['check_out']}).",
                    409
                );
            }
        }

        $upd = $pdo->prepare('UPDATE bookings SET status = ? WHERE id = ?');
        $upd->execute([$newStatus, $id]);

        send_json(['ok' => true, 'message' => "Booking #{$id} updated to {$newStatus}."]);
    }

    if ($method === 'DELETE') {
        $data = get_json_input();
        $bsId = (int) ($_GET['booking_service_id'] ?? $data['booking_service_id'] ?? 0);
        if ($bsId <= 0) {
            send_error('Valid booking_service_id is required.');
        }

        $del = $pdo->prepare('DELETE FROM booking_services WHERE id = ?');
        $del->execute([$bsId]);
        if ($del->rowCount() === 0) {
            send_error('Booking service item not found.', 404);
        }

        send_json(['ok' => true, 'message' => 'Service removed from booking.']);
    }
} catch (Throwable $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    send_error('Booking operation failed: ' . $e->getMessage(), 500);
}
