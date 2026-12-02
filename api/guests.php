<?php
declare(strict_types=1);

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/helpers.php';

$method = require_method(['GET', 'POST', 'PUT']);
$pdo = get_db();

try {
    if ($method === 'GET') {
        $q = trim((string) ($_GET['q'] ?? ''));
        $sql = "
            SELECT
                g.id,
                g.full_name,
                g.email,
                g.phone,
                g.id_number,
                g.address,
                g.created_at,
                COUNT(b.id) AS booking_count
            FROM guests g
            LEFT JOIN bookings b ON b.guest_id = g.id AND b.status != 'Cancelled'
        ";
        $params = [];
        if ($q !== '') {
            $sql .= " WHERE g.full_name LIKE ? OR g.email LIKE ? OR g.phone LIKE ?";
            $like = "%{$q}%";
            $params = [$like, $like, $like];
        }
        $sql .= " GROUP BY g.id ORDER BY g.full_name ASC";

        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);
        $guests = [];
        foreach ($stmt->fetchAll() as $row) {
            $row['id'] = (int) $row['id'];
            $row['booking_count'] = (int) $row['booking_count'];
            $guests[] = $row;
        }
        send_json(['ok' => true, 'guests' => $guests]);
    }

    if ($method === 'POST') {
        $data = get_json_input();
        $fullName = trim((string) ($data['full_name'] ?? ''));
        $email = trim((string) ($data['email'] ?? ''));
        $phone = trim((string) ($data['phone'] ?? ''));
        $idNumber = trim((string) ($data['id_number'] ?? ''));
        $address = trim((string) ($data['address'] ?? ''));

        if ($fullName === '') {
            send_error('Guest full name is required.');
        }
        if ($email === '' || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
            send_error('A valid email address is required.');
        }
        if ($phone === '') {
            send_error('Phone number is required.');
        }

        $stmt = $pdo->prepare('INSERT INTO guests (full_name, email, phone, id_number, address) VALUES (?, ?, ?, ?, ?)');
        $stmt->execute([
            $fullName,
            $email,
            $phone,
            $idNumber !== '' ? $idNumber : null,
            $address !== '' ? $address : null,
        ]);

        send_json(['ok' => true, 'id' => (int) $pdo->lastInsertId(), 'message' => 'Guest registered successfully.'], 201);
    }

    if ($method === 'PUT') {
        $data = get_json_input();
        $id = (int) ($data['id'] ?? 0);
        $fullName = trim((string) ($data['full_name'] ?? ''));
        $email = trim((string) ($data['email'] ?? ''));
        $phone = trim((string) ($data['phone'] ?? ''));
        $idNumber = trim((string) ($data['id_number'] ?? ''));
        $address = trim((string) ($data['address'] ?? ''));

        if ($id <= 0) {
            send_error('Valid guest ID is required.');
        }
        if ($fullName === '') {
            send_error('Guest full name is required.');
        }
        if ($email === '' || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
            send_error('A valid email address is required.');
        }
        if ($phone === '') {
            send_error('Phone number is required.');
        }

        $exists = $pdo->prepare('SELECT id FROM guests WHERE id = ?');
        $exists->execute([$id]);
        if (!$exists->fetch()) {
            send_error('Guest not found.', 404);
        }

        $stmt = $pdo->prepare('UPDATE guests SET full_name = ?, email = ?, phone = ?, id_number = ?, address = ? WHERE id = ?');
        $stmt->execute([
            $fullName,
            $email,
            $phone,
            $idNumber !== '' ? $idNumber : null,
            $address !== '' ? $address : null,
            $id,
        ]);

        send_json(['ok' => true, 'message' => 'Guest details updated successfully.']);
    }
} catch (Throwable $e) {
    send_error('Guest operation failed: ' . $e->getMessage(), 500);
}
