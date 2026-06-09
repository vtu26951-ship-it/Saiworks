<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');

$configPath = __DIR__ . '/config.php';
if (!file_exists($configPath)) {
    http_response_code(500);
    echo json_encode([
        'ok' => false,
        'step' => 'config',
        'message' => 'api/config.php is missing.',
    ]);
    exit;
}

$config = require $configPath;
$required = ['db_host', 'db_name', 'db_user', 'db_pass', 'jwt_secret', 'admin_invite_code'];
foreach ($required as $key) {
    if (!isset($config[$key]) || $config[$key] === '') {
        http_response_code(500);
        echo json_encode([
            'ok' => false,
            'step' => 'config',
            'message' => "Missing config value: $key",
        ]);
        exit;
    }
}

try {
    $pdo = new PDO(
        'mysql:host=' . $config['db_host'] . ';dbname=' . $config['db_name'] . ';charset=utf8mb4',
        $config['db_user'],
        $config['db_pass'],
        [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
        ],
    );

    $tables = ['users', 'designs', 'orders', 'expenses'];
    $missing = [];
    foreach ($tables as $table) {
        $stmt = $pdo->query("SHOW TABLES LIKE " . $pdo->quote($table));
        if (!$stmt->fetchColumn()) {
            $missing[] = $table;
        }
    }

    if ($missing) {
        http_response_code(500);
        echo json_encode([
            'ok' => false,
            'step' => 'tables',
            'message' => 'Missing database tables.',
            'missing' => $missing,
        ]);
        exit;
    }

    $stmt = $pdo->query("SHOW COLUMNS FROM orders LIKE 'stitching_cost'");
    if (!$stmt->fetchColumn()) {
        http_response_code(500);
        echo json_encode([
            'ok' => false,
            'step' => 'columns',
            'message' => 'Missing orders.stitching_cost column.',
            'fix' => 'Run: ALTER TABLE orders ADD COLUMN stitching_cost DECIMAL(10,2) NOT NULL DEFAULT 0 AFTER rate;',
        ]);
        exit;
    }

    echo json_encode([
        'ok' => true,
        'message' => 'PHP API can connect to MySQL and required tables exist.',
        'database' => $config['db_name'],
    ]);
} catch (Throwable $error) {
    http_response_code(500);
    echo json_encode([
        'ok' => false,
        'step' => 'database',
        'message' => $error->getMessage(),
    ]);
}
