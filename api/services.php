<?php
declare(strict_types=1);

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/helpers.php';

$method = require_method(['GET', 'POST', 'PUT']);
$pdo = get_db();

try {
    if ($method === 'GET') {
        $stmt = $pdo->query("
            SELECT
                s.id,
                s.name,
                s.description,
                s.price,
                s.created_at,
                COALESCE(SUM(bs.quantity), 0) AS times_ordered
            FROM services s
            LEFT JOIN booking_services bs ON bs.service_id = s.id
            GROUP BY s.id
            ORDER BY s.name ASC
        ");
        $services = [];
        foreach ($stmt->fetchAll() as $row) {
            $services[] = [
                'id' => (int) $row['id'],
                'name' => $row['name'],
                'description' => $row['description'] ?? '',
                'price' => (float) $row['price'],
                'times_ordered' => (int) $row['times_ordered'],
            ];
        }
        send_json(['ok' => true, 'services' => $services]);
    }

    if ($method === 'POST') {
        $data = get_json_input();
        $name = trim((string) ($data['name'] ?? ''));
        $description = trim((string) ($data['description'] ?? ''));
        $price = $data['price'] ?? null;

        if ($name === '') {
            send_error('Service name is required.');
        }
        if (!is_numeric($price) || (float) $price < 0) {
            send_error('Service price must be 0 or greater.');
        }

        $stmt = $pdo->prepare('INSERT INTO services (name, description, price) VALUES (?, ?, ?)');
        $stmt->execute([$name, $description, round((float) $price, 2)]);

        send_json(['ok' => true, 'id' => (int) $pdo->lastInsertId(), 'message' => 'Service added successfully.'], 201);
    }

    if ($method === 'PUT') {
        $data = get_json_input();
        $id = (int) ($data['id'] ?? 0);
        $name = trim((string) ($data['name'] ?? ''));
        $description = trim((string) ($data['description'] ?? ''));
        $price = $data['price'] ?? null;

        if ($id <= 0) {
            send_error('Valid service ID is required.');
        }
        if ($name === '') {
            send_error('Service name is required.');
        }
        if (!is_numeric($price) || (float) $price < 0) {
            send_error('Service price must be 0 or greater.');
        }

        $exists = $pdo->prepare('SELECT id FROM services WHERE id = ?');
        $exists->execute([$id]);
        if (!$exists->fetch()) {
            send_error('Service not found.', 404);
        }

        $stmt = $pdo->prepare('UPDATE services SET name = ?, description = ?, price = ? WHERE id = ?');
        $stmt->execute([$name, $description, round((float) $price, 2), $id]);

        send_json(['ok' => true, 'message' => 'Service updated successfully.']);
    }
} catch (Throwable $e) {
    send_error('Service operation failed: ' . $e->getMessage(), 500);
}
