<?php
declare(strict_types=1);

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/helpers.php';

$method = require_method(['GET', 'POST', 'PUT', 'DELETE']);
$pdo = get_db();
$allowedTypes = ['Single', 'Double', 'Suite'];

try {
    if ($method === 'GET') {
        $stmt = $pdo->query("
            SELECT
                r.id,
                r.room_number,
                r.type,
                r.price_per_night,
                r.created_at,
                EXISTS(
                    SELECT 1 FROM bookings b
                    WHERE b.room_id = r.id
                      AND (
                          b.status = 'Checked-in'
                          OR (b.status = 'Confirmed' AND b.check_in <= CURDATE() AND b.check_out > CURDATE())
                      )
                ) AS is_occupied_today,
                (
                    SELECT COUNT(*) FROM bookings b
                    WHERE b.room_id = r.id
                      AND (
                          b.status = 'Checked-in'
                          OR (b.status = 'Confirmed' AND b.check_out > CURDATE())
                      )
                ) AS active_upcoming_count
            FROM rooms r
            ORDER BY r.room_number ASC
        ");

        $rooms = [];
        foreach ($stmt->fetchAll() as $row) {
            $occupied = (bool) $row['is_occupied_today'];
            $rooms[] = [
                'id' => (int) $row['id'],
                'room_number' => $row['room_number'],
                'type' => $row['type'],
                'price_per_night' => (float) $row['price_per_night'],
                'availability_status' => $occupied ? 'Occupied' : 'Available',
                'is_occupied_today' => $occupied,
                'active_upcoming_count' => (int) $row['active_upcoming_count'],
            ];
        }

        send_json(['ok' => true, 'rooms' => $rooms]);
    }

    if ($method === 'POST') {
        $data = get_json_input();
        $roomNumber = trim((string) ($data['room_number'] ?? ''));
        $type = trim((string) ($data['type'] ?? ''));
        $price = $data['price_per_night'] ?? null;

        if ($roomNumber === '') {
            send_error('Room number is required.');
        }
        if (!in_array($type, $allowedTypes, true)) {
            send_error('Room type must be Single, Double, or Suite.');
        }
        if (!is_numeric($price) || (float) $price <= 0) {
            send_error('Price per night must be greater than 0.');
        }

        $dup = $pdo->prepare('SELECT id FROM rooms WHERE room_number = ?');
        $dup->execute([$roomNumber]);
        if ($dup->fetch()) {
            send_error("Room number '{$roomNumber}' already exists.", 409);
        }

        $stmt = $pdo->prepare('INSERT INTO rooms (room_number, type, price_per_night) VALUES (?, ?, ?)');
        $stmt->execute([$roomNumber, $type, round((float) $price, 2)]);

        send_json(['ok' => true, 'id' => (int) $pdo->lastInsertId(), 'message' => 'Room added successfully.'], 201);
    }

    if ($method === 'PUT') {
        $data = get_json_input();
        $id = (int) ($data['id'] ?? 0);
        $roomNumber = trim((string) ($data['room_number'] ?? ''));
        $type = trim((string) ($data['type'] ?? ''));
        $price = $data['price_per_night'] ?? null;

        if ($id <= 0) {
            send_error('Valid room ID is required.');
        }
        if ($roomNumber === '') {
            send_error('Room number is required.');
        }
        if (!in_array($type, $allowedTypes, true)) {
            send_error('Room type must be Single, Double, or Suite.');
        }
        if (!is_numeric($price) || (float) $price <= 0) {
            send_error('Price per night must be greater than 0.');
        }

        $dup = $pdo->prepare('SELECT id FROM rooms WHERE room_number = ? AND id != ?');
        $dup->execute([$roomNumber, $id]);
        if ($dup->fetch()) {
            send_error("Another room already uses number '{$roomNumber}'.", 409);
        }

        $stmt = $pdo->prepare('UPDATE rooms SET room_number = ?, type = ?, price_per_night = ? WHERE id = ?');
        $stmt->execute([$roomNumber, $type, round((float) $price, 2), $id]);

        if ($stmt->rowCount() === 0) {
            $exists = $pdo->prepare('SELECT id FROM rooms WHERE id = ?');
            $exists->execute([$id]);
            if (!$exists->fetch()) {
                send_error('Room not found.', 404);
            }
        }

        send_json(['ok' => true, 'message' => 'Room updated successfully.']);
    }

    if ($method === 'DELETE') {
        $data = get_json_input();
        $id = (int) ($_GET['id'] ?? $data['id'] ?? 0);
        if ($id <= 0) {
            send_error('Valid room ID is required.');
        }

        $exists = $pdo->prepare('SELECT room_number FROM rooms WHERE id = ?');
        $exists->execute([$id]);
        $room = $exists->fetch();
        if (!$room) {
            send_error('Room not found.', 404);
        }

        $checkStmt = $pdo->prepare("
            SELECT COUNT(*) FROM bookings
            WHERE room_id = ?
              AND (
                  status = 'Checked-in'
                  OR (status = 'Confirmed' AND check_out > CURDATE())
              )
        ");
        $checkStmt->execute([$id]);
        if ((int) $checkStmt->fetchColumn() > 0) {
            send_error("Cannot delete Room {$room['room_number']}: it has active or upcoming bookings.", 409);
        }

        $del = $pdo->prepare('DELETE FROM rooms WHERE id = ?');
        $del->execute([$id]);

        send_json(['ok' => true, 'message' => "Room {$room['room_number']} deleted."]);
    }
} catch (Throwable $e) {
    send_error('Room operation failed: ' . $e->getMessage(), 500);
}
