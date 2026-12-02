<?php
declare(strict_types=1);

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/helpers.php';

require_method(['GET']);

try {
    $pdo = get_db();

    $totalRooms = (int) $pdo->query('SELECT COUNT(*) FROM rooms')->fetchColumn();

    $occupiedStmt = $pdo->query("
        SELECT COUNT(DISTINCT room_id)
        FROM bookings
        WHERE room_id IS NOT NULL
          AND (
              status = 'Checked-in'
              OR (status = 'Confirmed' AND check_in <= CURDATE() AND check_out > CURDATE())
          )
    ");
    $occupiedToday = (int) $occupiedStmt->fetchColumn();

    $totalGuests = (int) $pdo->query('SELECT COUNT(*) FROM guests')->fetchColumn();

    $checkinsStmt = $pdo->query("
        SELECT COUNT(*)
        FROM bookings
        WHERE check_in = CURDATE() AND status != 'Cancelled'
    ");
    $todaysCheckins = (int) $checkinsStmt->fetchColumn();

    $checkoutsStmt = $pdo->query("
        SELECT COUNT(*)
        FROM bookings
        WHERE check_out = CURDATE() AND status != 'Cancelled'
    ");
    $todaysCheckouts = (int) $checkoutsStmt->fetchColumn();

    $activeStaysStmt = $pdo->query("
        SELECT
            b.id,
            COALESCE(r.room_number, b.room_number_snapshot) AS room_number,
            COALESCE(r.type, 'Room') AS room_type,
            g.full_name AS guest_name,
            g.phone AS guest_phone,
            b.check_in,
            b.check_out,
            b.status,
            DATEDIFF(b.check_out, b.check_in) AS nights,
            (DATEDIFF(b.check_out, b.check_in) * b.room_price_per_night) AS room_cost,
            COALESCE(SUM(bs.quantity * bs.unit_price), 0) AS services_total
        FROM bookings b
        LEFT JOIN rooms r ON r.id = b.room_id
        JOIN guests g ON g.id = b.guest_id
        LEFT JOIN booking_services bs ON bs.booking_id = b.id
        WHERE b.status = 'Checked-in'
        GROUP BY b.id
        ORDER BY b.check_out ASC
    ");
    $activeStays = [];
    foreach ($activeStaysStmt->fetchAll() as $row) {
        $row['nights'] = (int) $row['nights'];
        $row['room_cost'] = (float) $row['room_cost'];
        $row['services_total'] = (float) $row['services_total'];
        $row['total_amount'] = $row['room_cost'] + $row['services_total'];
        $activeStays[] = $row;
    }

    $todayScheduleStmt = $pdo->query("
        SELECT
            b.id,
            COALESCE(r.room_number, b.room_number_snapshot) AS room_number,
            g.full_name AS guest_name,
            b.check_in,
            b.check_out,
            b.status,
            CASE
                WHEN b.check_in = CURDATE() THEN 'check_in'
                WHEN b.check_out = CURDATE() THEN 'check_out'
            END AS event_type
        FROM bookings b
        LEFT JOIN rooms r ON r.id = b.room_id
        JOIN guests g ON g.id = b.guest_id
        WHERE b.status != 'Cancelled'
          AND (b.check_in = CURDATE() OR b.check_out = CURDATE())
        ORDER BY event_type ASC, room_number ASC
    ");
    $todaySchedule = $todayScheduleStmt->fetchAll();

    send_json([
        'ok' => true,
        'metrics' => [
            'total_rooms' => $totalRooms,
            'occupied_rooms_today' => $occupiedToday,
            'available_rooms_today' => max(0, $totalRooms - $occupiedToday),
            'total_guests' => $totalGuests,
            'todays_checkins' => $todaysCheckins,
            'todays_checkouts' => $todaysCheckouts,
        ],
        'active_stays' => $activeStays,
        'today_schedule' => $todaySchedule,
    ]);
} catch (Throwable $e) {
    send_error('Failed to load dashboard data: ' . $e->getMessage(), 500);
}
