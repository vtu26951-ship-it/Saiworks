<?php
declare(strict_types=1);

$ROOT = dirname(__DIR__);
$configPath = __DIR__ . '/config.php';
$config = file_exists($configPath) ? require $configPath : [
    'db_host' => getenv('MYSQL_HOST') ?: '127.0.0.1',
    'db_name' => getenv('MYSQL_DATABASE') ?: 'stitch_atelier',
    'db_user' => getenv('MYSQL_USER') ?: 'root',
    'db_pass' => getenv('MYSQL_PASSWORD') ?: '',
    'jwt_secret' => getenv('JWT_SECRET') ?: 'development-only-change-me',
    'admin_invite_code' => getenv('ADMIN_INVITE_CODE') ?: 'STITCH-ADMIN',
];

header_remove('X-Powered-By');
header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: DENY');
header('Referrer-Policy: strict-origin-when-cross-origin');
header('Permissions-Policy: camera=(), microphone=(), geolocation=()');

function send_json($data, int $status = 200): void {
    http_response_code($status);
    echo json_encode($data, JSON_UNESCAPED_SLASHES);
    exit;
}

function fail_json(string $message, int $status): void {
    send_json(['error' => $message], $status);
}

function db(): PDO {
    static $pdo = null;
    global $config;
    if ($pdo) return $pdo;
    $dsn = 'mysql:host=' . $config['db_host'] . ';dbname=' . $config['db_name'] . ';charset=utf8mb4';
    $pdo = new PDO($dsn, $config['db_user'], $config['db_pass'], [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ]);
    return $pdo;
}

function body_json(): array {
    $raw = file_get_contents('php://input') ?: '';
    if ($raw === '') return [];
    $data = json_decode($raw, true);
    return is_array($data) ? $data : [];
}

function request_data(): array {
    if ($_SERVER['REQUEST_METHOD'] === 'POST') return $_POST ?: body_json();
    return body_json();
}

function base64url_encode(string $data): string {
    return rtrim(strtr(base64_encode($data), '+/', '-_'), '=');
}

function base64url_decode(string $data): string {
    return base64_decode(strtr($data . str_repeat('=', (4 - strlen($data) % 4) % 4), '-_', '+/')) ?: '';
}

function hash_password_pbkdf2(string $password, ?string $salt = null): string {
    $salt = $salt ?: bin2hex(random_bytes(16));
    $hash = hash_pbkdf2('sha256', $password, $salt, 120000, 64);
    return "pbkdf2_sha256$" . $salt . "$" . $hash;
}

function verify_password_pbkdf2(string $password, string $stored): bool {
    $parts = explode('$', $stored);
    if (count($parts) !== 3 || $parts[0] !== 'pbkdf2_sha256') return false;
    $candidate = explode('$', hash_password_pbkdf2($password, $parts[1]))[2];
    return hash_equals($parts[2], $candidate);
}

function sign_token(array $user): string {
    global $config;
    $header = base64url_encode(json_encode(['alg' => 'HS256', 'typ' => 'JWT']));
    $payload = base64url_encode(json_encode([
        'sub' => (int)$user['id'],
        'name' => $user['name'],
        'email' => $user['email'],
        'role' => $user['role'],
        'exp' => time() + 3600,
    ]));
    $signature = base64url_encode(hash_hmac('sha256', "$header.$payload", $config['jwt_secret'], true));
    return "$header.$payload.$signature";
}

function verify_token(?string $token): ?array {
    global $config;
    $parts = explode('.', (string)$token);
    if (count($parts) !== 3) return null;
    [$header, $payload, $signature] = $parts;
    $expected = base64url_encode(hash_hmac('sha256', "$header.$payload", $config['jwt_secret'], true));
    if (!hash_equals($expected, $signature)) return null;
    $data = json_decode(base64url_decode($payload), true);
    if (!is_array($data) || (($data['exp'] ?? 0) < time())) return null;
    return $data;
}

function authorization_header(): string {
    $candidates = [
        $_SERVER['HTTP_AUTHORIZATION'] ?? '',
        $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '',
        $_SERVER['Authorization'] ?? '',
    ];

    if (function_exists('apache_request_headers')) {
        $headers = apache_request_headers();
        foreach ($headers as $name => $value) {
            if (strtolower((string)$name) === 'authorization') {
                $candidates[] = (string)$value;
            }
        }
    }

    foreach ($candidates as $candidate) {
        if (trim((string)$candidate) !== '') return trim((string)$candidate);
    }
    return '';
}

function current_user(): array {
    $auth = authorization_header();
    $token = preg_replace('/^Bearer\s+/i', '', $auth);
    $user = verify_token($token);
    if (!$user) fail_json('Login required.', 401);
    return $user;
}

function require_admin(): array {
    $user = current_user();
    if (($user['role'] ?? '') !== 'admin') fail_json('Admin access required.', 403);
    return $user;
}

function public_user(array $row): array {
    return ['id' => (int)$row['id'], 'name' => $row['name'], 'email' => $row['email'], 'role' => $row['role']];
}

function clean_name(string $value): string {
    $value = preg_replace('/\.[^.]+$/', '', trim($value));
    $value = preg_replace('/[^a-z0-9 _()_-]+/i', '', $value);
    $value = preg_replace('/\s+/', ' ', $value);
    return substr($value ?: 'Design', 0, 90);
}

function upload_image(string $field, string $folder, string $namePrefix = ''): array {
    global $ROOT;
    if (empty($_FILES[$field]) || ($_FILES[$field]['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
        fail_json('Image upload is required.', 400);
    }
    $file = $_FILES[$field];
    $ext = strtolower(pathinfo($file['name'], PATHINFO_EXTENSION));
    if (!in_array($ext, ['png', 'jpg', 'jpeg', 'webp', 'gif'], true)) fail_json('Only PNG, JPG, WEBP, and GIF uploads are allowed.', 400);
    $mime = mime_content_type($file['tmp_name']) ?: '';
    if (!in_array($mime, ['image/png', 'image/jpeg', 'image/webp', 'image/gif'], true)) fail_json('Invalid image type.', 400);
    if (($file['size'] ?? 0) > 5 * 1024 * 1024) fail_json('Image must be under 5MB.', 400);

    $dir = $ROOT . '/' . trim($folder, '/');
    if (!is_dir($dir)) mkdir($dir, 0755, true);
    $base = $namePrefix ?: (time() . '-' . bin2hex(random_bytes(5)) . '-' . clean_name(pathinfo($file['name'], PATHINFO_FILENAME)));
    $targetName = $base . '.' . $ext;
    $target = $dir . '/' . $targetName;
    if (!move_uploaded_file($file['tmp_name'], $target)) fail_json('Unable to save upload.', 500);
    return ['name' => $targetName, 'path' => '/' . trim($folder, '/') . '/' . $targetName, 'original' => $file['name']];
}

function allowed_image_extension(string $name): bool {
    return in_array(strtolower(pathinfo($name, PATHINFO_EXTENSION)), ['png', 'jpg', 'jpeg', 'webp', 'gif'], true);
}

function safe_upload_base(string $value): string {
    $value = preg_replace('/\.[^.]+$/', '', trim($value));
    $value = preg_replace('/[^a-z0-9 _()_-]+/i', '', $value);
    $value = preg_replace('/\s+/', ' ', $value);
    return substr($value ?: 'design', 0, 90);
}

function save_zip_image(ZipArchive $zip, int $index, string $folder, string $baseName): array {
    global $ROOT;
    $entryName = $zip->getNameIndex($index);
    $extension = strtolower(pathinfo($entryName, PATHINFO_EXTENSION));
    $dir = $ROOT . '/' . trim($folder, '/');
    if (!is_dir($dir)) mkdir($dir, 0755, true);
    $targetName = time() . '-' . bin2hex(random_bytes(5)) . '-' . safe_upload_base($baseName) . '.' . $extension;
    $target = $dir . '/' . $targetName;
    $stream = $zip->getStream($entryName);
    if (!$stream) fail_json('Unable to read ZIP image.', 400);
    file_put_contents($target, stream_get_contents($stream));
    fclose($stream);
    return ['name' => $targetName, 'path' => '/' . trim($folder, '/') . '/' . $targetName, 'original' => basename($entryName)];
}

function save_zip_image_as_code(ZipArchive $zip, int $index, string $folder, string $code): array {
    global $ROOT;
    $entryName = $zip->getNameIndex($index);
    $extension = strtolower(pathinfo($entryName, PATHINFO_EXTENSION));
    $dir = $ROOT . '/' . trim($folder, '/');
    if (!is_dir($dir)) mkdir($dir, 0755, true);
    $targetName = safe_upload_base($code) . '.' . $extension;
    $target = $dir . '/' . $targetName;
    $suffix = 2;
    while (file_exists($target)) {
        $targetName = safe_upload_base($code) . '-' . $suffix . '.' . $extension;
        $target = $dir . '/' . $targetName;
        $suffix++;
    }
    $stream = $zip->getStream($entryName);
    if (!$stream) fail_json('Unable to read ZIP image.', 400);
    file_put_contents($target, stream_get_contents($stream));
    fclose($stream);
    return ['name' => $targetName, 'path' => '/' . trim($folder, '/') . '/' . $targetName, 'original' => basename($entryName)];
}

function zip_entry_is_dir(string $entryName): bool {
    return substr($entryName, -1) === '/';
}

function uploaded_zip(): ZipArchive {
    if (empty($_FILES['zip']) || ($_FILES['zip']['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
        fail_json('ZIP file is required.', 400);
    }
    if (strtolower(pathinfo($_FILES['zip']['name'], PATHINFO_EXTENSION)) !== 'zip') {
        fail_json('Only ZIP uploads are allowed.', 400);
    }
    if (!class_exists('ZipArchive')) {
        fail_json('ZIP support is not enabled on this hosting account.', 500);
    }
    $zip = new ZipArchive();
    if ($zip->open($_FILES['zip']['tmp_name']) !== true) {
        fail_json('Unable to open ZIP file.', 400);
    }
    return $zip;
}

function path_inside(string $base, string $target): bool {
    $baseReal = realpath($base) ?: $base;
    $targetReal = realpath($target) ?: $target;
    return str_starts_with(str_replace('\\', '/', $targetReal), rtrim(str_replace('\\', '/', $baseReal), '/') . '/');
}

function design_response(array $row): array {
    return [
        'id' => (int)$row['id'],
        'code' => $row['design_code'],
        'stitches' => (int)$row['total_stitches'],
        'tier' => 'Server',
        'file' => $row['image_path'],
        'name' => $row['original_filename'],
        'mirror' => false,
        'custom' => true,
        'server' => true,
        'createdAt' => $row['created_at'] ?? null,
        'createdBy' => $row['created_by_name'] ?? null,
    ];
}

function expense_response(array $row): array {
    return [
        'id' => (int)$row['id'],
        'expenseName' => $row['expense_name'],
        'blouseType' => $row['blouse_type'] ?: 'Work Blouse',
        'category' => $row['category'],
        'expenseDate' => $row['expense_date'],
        'cost' => (float)$row['cost'],
        'notes' => $row['notes'] ?: '',
        'createdAt' => $row['created_at'] ?? null,
        'createdBy' => $row['created_by_name'] ?? null,
    ];
}

function order_response(array $row): array {
    $rate = (float)$row['rate'];
    $stitchingCost = (float)($row['stitching_cost'] ?? 0);
    $advance = (float)$row['advance_payment'];
    $storedBalance = (float)$row['balance_payment'];
    return [
        'id' => (int)$row['id'],
        'customerName' => $row['customer_name'],
        'phoneNumber' => $row['phone_number'] ?: '',
        'blouseType' => $row['blouse_type'] ?: 'Work',
        'designName' => $row['design_name'],
        'designCode' => $row['design_code'] ?: '',
        'rate' => $rate,
        'stitchingCost' => $stitchingCost,
        'orderDate' => $row['order_date'],
        'deliveryDate' => $row['delivery_date'],
        'advancePayment' => $advance,
        'balancePayment' => $storedBalance ?: max(0, $rate + $stitchingCost - $advance),
        'designImage' => $row['design_image_path'] ?: '',
        'originalFilename' => $row['original_filename'] ?: '',
        'notes' => $row['notes'] ?: '',
        'status' => $row['status'],
        'createdAt' => $row['created_at'] ?? null,
        'createdBy' => $row['created_by_name'] ?? null,
    ];
}

function read_catalog_designs(): array {
    global $ROOT;
    $path = $ROOT . '/assets/design-data.js';
    $source = file_get_contents($path) ?: '[]';
    $json = preg_replace('/^window\.STITCH_DESIGNS\s*=\s*/', '', $source);
    $json = preg_replace('/;\s*$/', '', $json);
    return [$path, json_decode($json, true) ?: []];
}

function write_catalog_designs(string $path, array $designs): void {
    file_put_contents($path, 'window.STITCH_DESIGNS = ' . json_encode(array_values($designs), JSON_UNESCAPED_SLASHES) . ';');
}

function route_parts(): array {
    $route = trim($_GET['route'] ?? '', '/');
    if ($route === '') {
        $path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH) ?: '';
        $route = preg_replace('#^/api/?#', '', $path);
    }
    return array_values(array_filter(explode('/', trim($route, '/')), 'strlen'));
}

try {
    $method = $_SERVER['REQUEST_METHOD'];
    if ($method === 'POST' && isset($_POST['_method'])) $method = strtoupper((string)$_POST['_method']);
    $parts = route_parts();
    $first = $parts[0] ?? '';
    $second = $parts[1] ?? null;

    if ($first === 'auth' && $second === 'signup' && $method === 'POST') {
        global $config;
        $data = request_data();
        $name = trim((string)($data['name'] ?? ''));
        $email = strtolower(trim((string)($data['email'] ?? '')));
        $password = (string)($data['password'] ?? '');
        $role = (($data['role'] ?? 'staff') === 'admin') ? 'admin' : 'staff';
        if (!$name || !$email || !$password) fail_json('Name, email, and password are required.', 400);
        if (strlen($password) < 8) fail_json('Password must be at least 8 characters.', 400);
        if ($role === 'admin' && (($data['adminCode'] ?? '') !== $config['admin_invite_code'])) fail_json('Valid admin invite code required.', 403);
        $stmt = db()->prepare('INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)');
        try {
            $stmt->execute([$name, $email, hash_password_pbkdf2($password), $role]);
        } catch (PDOException $e) {
            if ($e->getCode() === '23000') fail_json('An account with this email already exists.', 409);
            throw $e;
        }
        $user = ['id' => (int)db()->lastInsertId(), 'name' => $name, 'email' => $email, 'role' => $role];
        send_json(['user' => $user, 'token' => sign_token($user)], 201);
    }

    if ($first === 'auth' && $second === 'login' && $method === 'POST') {
        $data = request_data();
        $email = strtolower(trim((string)($data['email'] ?? '')));
        $password = (string)($data['password'] ?? '');
        if (!$email || !$password) fail_json('Email and password are required.', 400);
        $stmt = db()->prepare('SELECT * FROM users WHERE email = ? LIMIT 1');
        $stmt->execute([$email]);
        $user = $stmt->fetch();
        if (!$user || !verify_password_pbkdf2($password, $user['password_hash'])) fail_json('Invalid email or password.', 401);
        send_json(['user' => public_user($user), 'token' => sign_token($user)]);
    }

    if ($first === 'auth' && $second === 'me' && $method === 'GET') send_json(['user' => current_user()]);

    if ($first === 'designs' && $method === 'GET' && !$second) {
        $rows = db()->query('SELECT designs.id, designs.design_code, designs.total_stitches, designs.image_path, designs.original_filename, designs.created_at, users.name AS created_by_name FROM designs JOIN users ON users.id = designs.created_by ORDER BY designs.created_at DESC')->fetchAll();
        send_json(['designs' => array_map('design_response', $rows)]);
    }

    if ($first === 'designs' && $second === 'bulk' && $method === 'POST') {
        $user = require_admin();
        $zip = uploaded_zip();
        $created = [];
        for ($i = 0; $i < $zip->numFiles; $i++) {
            $entryName = $zip->getNameIndex($i);
            if (zip_entry_is_dir($entryName) || !allowed_image_extension($entryName)) continue;
            $stem = pathinfo($entryName, PATHINFO_FILENAME);
            if (!preg_match('/^(.+)-(\d+)$/', $stem, $match)) continue;
            $code = strtoupper(trim($match[1]));
            $stitches = (int)$match[2];
            if (!$code || $stitches <= 0) continue;
            $upload = save_zip_image($zip, $i, 'uploads/designs', $code);
            $stmt = db()->prepare('INSERT INTO designs (design_code, total_stitches, image_path, original_filename, created_by) VALUES (?, ?, ?, ?, ?)');
            $stmt->execute([$code, $stitches, $upload['path'], $upload['original'], $user['sub']]);
            $created[] = [
                'id' => (int)db()->lastInsertId(), 'code' => $code, 'stitches' => $stitches, 'tier' => 'Server',
                'file' => $upload['path'], 'name' => $upload['original'], 'mirror' => false, 'custom' => true, 'server' => true,
                'createdBy' => $user['name'],
            ];
        }
        $zip->close();
        send_json(['ok' => true, 'designs' => $created, 'count' => count($created)], 201);
    }

    if ($first === 'designs' && $method === 'POST' && !$second) {
        $user = require_admin();
        $code = strtoupper(trim((string)($_POST['designCode'] ?? '')));
        $stitches = (int)str_replace(',', '', (string)($_POST['totalStitches'] ?? '0'));
        if (!$code || $stitches <= 0) fail_json('Design code and valid total stitches are required.', 400);
        $upload = upload_image('image', 'uploads/designs');
        $stmt = db()->prepare('INSERT INTO designs (design_code, total_stitches, image_path, original_filename, created_by) VALUES (?, ?, ?, ?, ?)');
        $stmt->execute([$code, $stitches, $upload['path'], $upload['original'], $user['sub']]);
        send_json(['design' => [
            'id' => (int)db()->lastInsertId(), 'code' => $code, 'stitches' => $stitches, 'tier' => 'Server',
            'file' => $upload['path'], 'name' => $upload['original'], 'mirror' => false, 'custom' => true, 'server' => true,
            'createdBy' => $user['name'],
        ]], 201);
    }

    if ($first === 'designs' && $method === 'PUT' && $second) {
        require_admin();
        $id = (int)$second;
        $code = strtoupper(trim((string)($_POST['designCode'] ?? '')));
        $stitches = (int)str_replace(',', '', (string)($_POST['totalStitches'] ?? '0'));
        if (!$code || $stitches <= 0) fail_json('Design code and valid total stitches are required.', 400);
        $stmt = db()->prepare('SELECT * FROM designs WHERE id = ? LIMIT 1');
        $stmt->execute([$id]);
        $existing = $stmt->fetch();
        if (!$existing) fail_json('Design not found.', 404);
        $imagePath = $existing['image_path'];
        $original = $existing['original_filename'];
        if (!empty($_FILES['image']) && ($_FILES['image']['error'] ?? UPLOAD_ERR_NO_FILE) === UPLOAD_ERR_OK) {
            $upload = upload_image('image', 'uploads/designs');
            $imagePath = $upload['path'];
            $original = $upload['original'];
        }
        db()->prepare('UPDATE designs SET design_code = ?, total_stitches = ?, image_path = ?, original_filename = ? WHERE id = ?')->execute([$code, $stitches, $imagePath, $original, $id]);
        send_json(['design' => design_response(['id' => $id, 'design_code' => $code, 'total_stitches' => $stitches, 'image_path' => $imagePath, 'original_filename' => $original])]);
    }

    if ($first === 'designs' && $method === 'DELETE' && $second) {
        require_admin();
        $stmt = db()->prepare('SELECT image_path FROM designs WHERE id = ? LIMIT 1');
        $stmt->execute([(int)$second]);
        $row = $stmt->fetch();
        if (!$row) fail_json('Design not found.', 404);
        db()->prepare('DELETE FROM designs WHERE id = ?')->execute([(int)$second]);
        send_json(['ok' => true]);
    }

    if ($first === 'catalog-designs' && $method === 'PUT') {
        require_admin();
        $data = request_data();
        $file = ltrim((string)($data['file'] ?? ''), '/');
        $code = strtoupper(trim((string)($data['designCode'] ?? '')));
        $stitches = (int)str_replace(',', '', (string)($data['totalStitches'] ?? '0'));
        if (!str_starts_with($file, 'designs/') || !$code || $stitches <= 0) fail_json('Valid catalog file, design code, and stitches are required.', 400);
        [$path, $designs] = read_catalog_designs();
        $found = null;
        foreach ($designs as &$item) {
            if (($item['file'] ?? '') === $file) {
                $item['code'] = $code;
                $item['stitches'] = $stitches;
                $item['name'] = "$code-$stitches";
                $found = $item;
                break;
            }
        }
        if (!$found) fail_json('Catalog design not found.', 404);
        write_catalog_designs($path, $designs);
        send_json(['design' => $found]);
    }

    if ($first === 'catalog-designs' && $method === 'DELETE') {
        require_admin();
        $data = request_data();
        $file = ltrim((string)($data['file'] ?? ''), '/');
        if (!str_starts_with($file, 'designs/')) fail_json('Invalid catalog file.', 400);
        [$path, $designs] = read_catalog_designs();
        $designs = array_values(array_filter($designs, fn($item) => ($item['file'] ?? '') !== $file));
        write_catalog_designs($path, $designs);
        @unlink($ROOT . '/' . $file);
        send_json(['ok' => true]);
    }

    if ($first === 'real-designs' && $method === 'GET') {
        $dir = $ROOT . '/100';
        $files = is_dir($dir) ? scandir($dir) : [];
        $designs = [];
        foreach ($files as $file) {
            if (preg_match('/\.(png|jpe?g|webp|gif)$/i', $file)) {
                $designs[] = ['code' => pathinfo($file, PATHINFO_FILENAME), 'file' => '/100/' . $file, 'name' => $file, 'folder' => '100'];
            }
        }
        usort($designs, fn($a, $b) => strnatcasecmp($a['name'], $b['name']));
        send_json(['designs' => $designs]);
    }

    if ($first === 'real-designs' && $second === 'bulk' && $method === 'POST') {
        require_admin();
        $zip = uploaded_zip();
        $created = [];
        for ($i = 0; $i < $zip->numFiles; $i++) {
            $entryName = $zip->getNameIndex($i);
            if (zip_entry_is_dir($entryName) || !allowed_image_extension($entryName)) continue;
            $code = safe_upload_base(pathinfo($entryName, PATHINFO_FILENAME));
            if (!$code) continue;
            $upload = save_zip_image_as_code($zip, $i, '100', $code);
            $created[] = ['code' => pathinfo($upload['name'], PATHINFO_FILENAME), 'file' => '/100/' . $upload['name'], 'name' => $upload['name'], 'folder' => '100'];
        }
        $zip->close();
        send_json(['ok' => true, 'designs' => $created, 'count' => count($created)], 201);
    }

    if ($first === 'real-designs' && $method === 'POST') {
        require_admin();
        $code = clean_name((string)($_POST['designCode'] ?? ''));
        if (!$code) fail_json('Design code is required.', 400);
        $upload = upload_image('image', '100', $code);
        send_json(['design' => ['code' => pathinfo($upload['name'], PATHINFO_FILENAME), 'file' => '/100/' . $upload['name'], 'name' => $upload['name'], 'folder' => '100']], 201);
    }

    if ($first === 'real-designs' && $method === 'PUT') {
        require_admin();
        $current = basename((string)($_POST['currentFile'] ?? ''));
        $code = clean_name((string)($_POST['designCode'] ?? ''));
        if (!$current || !$code) fail_json('Current file and design code are required.', 400);
        $old = $ROOT . '/100/' . $current;
        if (!file_exists($old)) fail_json('Real design not found.', 404);
        if (!empty($_FILES['image']) && ($_FILES['image']['error'] ?? UPLOAD_ERR_NO_FILE) === UPLOAD_ERR_OK) {
            $upload = upload_image('image', '100', $code);
            if ($old !== $ROOT . '/100/' . $upload['name']) @unlink($old);
            $final = $upload['name'];
        } else {
            $final = $code . '.' . (pathinfo($current, PATHINFO_EXTENSION) ?: 'jpg');
            if ($final !== $current) rename($old, $ROOT . '/100/' . $final);
        }
        send_json(['design' => ['code' => pathinfo($final, PATHINFO_FILENAME), 'file' => '/100/' . $final, 'name' => $final, 'folder' => '100']]);
    }

    if ($first === 'real-designs' && $method === 'DELETE') {
        require_admin();
        $data = request_data();
        $file = basename((string)($data['file'] ?? ''));
        if (!$file) fail_json('Real design file is required.', 400);
        $target = $ROOT . '/100/' . $file;
        if (!file_exists($target)) fail_json('Real design not found.', 404);
        unlink($target);
        send_json(['ok' => true]);
    }

    if ($first === 'design-folder' && $method === 'GET') {
        $catalog = $ROOT . '/assets/design-folder-data.json';
        if (file_exists($catalog)) send_json(['designs' => json_decode(file_get_contents($catalog), true) ?: []]);
        $dir = $ROOT . '/Design';
        $designs = [];
        if (is_dir($dir)) {
            $it = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($dir, FilesystemIterator::SKIP_DOTS));
            foreach ($it as $file) {
                if (!$file->isFile() || !preg_match('/\.(pdf|png|jpe?g|webp|gif)$/i', $file->getFilename())) continue;
                $relative = str_replace('\\', '/', substr($file->getPathname(), strlen($dir) + 1));
                $folder = dirname($relative) === '.' ? 'Design' : dirname($relative);
                $designs[] = ['code' => pathinfo($file->getFilename(), PATHINFO_FILENAME), 'name' => $file->getFilename(), 'folder' => $folder, 'type' => strtoupper(pathinfo($file->getFilename(), PATHINFO_EXTENSION)), 'file' => '/Design/' . $relative];
            }
        }
        send_json(['designs' => $designs]);
    }

    if ($first === 'design-folder' && $method === 'POST') {
        require_admin();
        if (empty($_FILES['pdf']) || ($_FILES['pdf']['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) fail_json('PDF file is required.', 400);
        $category = clean_name((string)($_POST['category'] ?? 'Design'));
        $ext = strtolower(pathinfo($_FILES['pdf']['name'], PATHINFO_EXTENSION));
        if ($ext !== 'pdf') fail_json('Only PDF uploads are allowed.', 400);
        $dir = $ROOT . '/Design/' . $category;
        if (!is_dir($dir)) mkdir($dir, 0755, true);
        $target = $dir . '/' . clean_name(pathinfo($_FILES['pdf']['name'], PATHINFO_FILENAME)) . '.pdf';
        move_uploaded_file($_FILES['pdf']['tmp_name'], $target);
        $catalog = $ROOT . '/assets/design-folder-data.json';
        $records = file_exists($catalog) ? (json_decode(file_get_contents($catalog), true) ?: []) : [];
        send_json(['ok' => true, 'message' => 'PDF saved. Run the local Python extractor, then upload the extracted images/catalog to hosting.', 'designs' => $records], 201);
    }

    if ($first === 'expenses') {
        $user = require_admin();
        if ($method === 'GET') {
            $rows = db()->query('SELECT expenses.*, users.name AS created_by_name FROM expenses JOIN users ON users.id = expenses.created_by ORDER BY expenses.expense_date DESC, expenses.created_at DESC')->fetchAll();
            send_json(['expenses' => array_map('expense_response', $rows)]);
        }
        $data = request_data();
        if ($method === 'POST' || ($method === 'PUT' && $second)) {
            $expenseName = trim((string)($data['expenseName'] ?? ''));
            $blouseType = trim((string)($data['blouseType'] ?? 'Work Blouse'));
            $category = trim((string)($data['category'] ?? ''));
            $expenseDate = trim((string)($data['expenseDate'] ?? ''));
            $cost = (float)($data['cost'] ?? 0);
            if (!$expenseName || !$blouseType || !$category || !$expenseDate || $cost <= 0) fail_json('Expense name, blouse type, category, date, and valid cost are required.', 400);
            if ($method === 'POST') {
                db()->prepare("INSERT INTO expenses (expense_name, blouse_type, category, expense_date, cost, notes, created_by) VALUES (?, ?, ?, ?, ?, '', ?)")->execute([$expenseName, $blouseType, $category, $expenseDate, $cost, $user['sub']]);
                send_json(['expense' => ['id' => (int)db()->lastInsertId(), 'expenseName' => $expenseName, 'blouseType' => $blouseType, 'category' => $category, 'expenseDate' => $expenseDate, 'cost' => $cost, 'notes' => '', 'createdBy' => $user['name']]], 201);
            }
            $id = (int)$second;
            $stmt = db()->prepare("UPDATE expenses SET expense_name = ?, blouse_type = ?, category = ?, expense_date = ?, cost = ?, notes = '' WHERE id = ?");
            $stmt->execute([$expenseName, $blouseType, $category, $expenseDate, $cost, $id]);
            if ($stmt->rowCount() < 1) fail_json('Expense not found.', 404);
            $stmt = db()->prepare('SELECT expenses.*, users.name AS created_by_name FROM expenses JOIN users ON users.id = expenses.created_by WHERE expenses.id = ? LIMIT 1');
            $stmt->execute([$id]);
            send_json(['expense' => expense_response($stmt->fetch())]);
        }
        if ($method === 'DELETE' && $second) {
            $stmt = db()->prepare('DELETE FROM expenses WHERE id = ?');
            $stmt->execute([(int)$second]);
            if ($stmt->rowCount() < 1) fail_json('Expense not found.', 404);
            send_json(['ok' => true]);
        }
    }

    if ($first === 'orders') {
        $user = require_admin();
        if ($method === 'GET' && !$second) {
            $rows = db()->query('SELECT orders.*, users.name AS created_by_name FROM orders JOIN users ON users.id = orders.created_by ORDER BY orders.created_at DESC')->fetchAll();
            send_json(['orders' => array_map('order_response', $rows)]);
        }
        if ($method === 'GET' && $second) {
            $stmt = db()->prepare('SELECT orders.*, users.name AS created_by_name FROM orders JOIN users ON users.id = orders.created_by WHERE orders.id = ? LIMIT 1');
            $stmt->execute([(int)$second]);
            $row = $stmt->fetch();
            if (!$row) fail_json('Order not found.', 404);
            send_json(['order' => order_response($row)]);
        }
        $data = request_data();
        if ($method === 'POST' || ($method === 'PUT' && $second)) {
            $customer = trim((string)($data['customerName'] ?? ''));
            $phone = trim((string)($data['phoneNumber'] ?? ''));
            $blouseType = (($data['blouseType'] ?? 'Work') === 'Normal') ? 'Normal' : 'Work';
            $code = $blouseType === 'Work' ? strtoupper(trim((string)($data['designCode'] ?? ''))) : '';
            $image = $blouseType === 'Work' ? trim((string)($data['designImagePath'] ?? '')) : '';
            $rate = (float)($data['rate'] ?? 0);
            $stitchingCost = $blouseType === 'Work' ? (float)($data['stitchingCost'] ?? 0) : 0;
            $advance = (float)($data['advancePayment'] ?? 0);
            $balance = max(0, $rate + $stitchingCost - $advance);
            $orderDate = trim((string)($data['orderDate'] ?? ''));
            $deliveryDate = trim((string)($data['deliveryDate'] ?? ''));
            $status = trim((string)($data['status'] ?? 'Pending'));
            if (!$customer || !$orderDate || !$deliveryDate || ($blouseType === 'Work' && (!$code || !$image))) fail_json('Customer, dates, and matching design image for work blouses are required.', 400);
            $designName = $blouseType === 'Work' ? $code : 'Normal Blouse';
            $original = $code ? "$code.catalog" : '';
            if ($method === 'POST') {
                db()->prepare('INSERT INTO orders (customer_name, phone_number, blouse_type, design_name, design_code, rate, stitching_cost, order_date, delivery_date, advance_payment, balance_payment, design_image_path, original_filename, notes, status, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, "", ?, ?)')->execute([$customer, $phone, $blouseType, $designName, $code, $rate, $stitchingCost, $orderDate, $deliveryDate, $advance, $balance, $image, $original, $status, $user['sub']]);
                send_json(['order' => ['id' => (int)db()->lastInsertId(), 'customerName' => $customer, 'phoneNumber' => $phone, 'blouseType' => $blouseType, 'designName' => $designName, 'designCode' => $code, 'rate' => $rate, 'stitchingCost' => $stitchingCost, 'orderDate' => $orderDate, 'deliveryDate' => $deliveryDate, 'advancePayment' => $advance, 'balancePayment' => $balance, 'designImage' => $image, 'originalFilename' => $original, 'notes' => '', 'status' => $status, 'createdBy' => $user['name']]], 201);
            }
            $id = (int)$second;
            $stmt = db()->prepare('UPDATE orders SET customer_name = ?, phone_number = ?, blouse_type = ?, design_name = ?, design_code = ?, rate = ?, stitching_cost = ?, order_date = ?, delivery_date = ?, advance_payment = ?, balance_payment = ?, design_image_path = ?, original_filename = ?, notes = "", status = ? WHERE id = ?');
            $stmt->execute([$customer, $phone, $blouseType, $designName, $code, $rate, $stitchingCost, $orderDate, $deliveryDate, $advance, $balance, $image, $original, $status, $id]);
            if ($stmt->rowCount() < 1) fail_json('Order not found.', 404);
            $stmt = db()->prepare('SELECT orders.*, users.name AS created_by_name FROM orders JOIN users ON users.id = orders.created_by WHERE orders.id = ? LIMIT 1');
            $stmt->execute([$id]);
            send_json(['order' => order_response($stmt->fetch())]);
        }
    }

    fail_json('API route not found.', 404);
} catch (Throwable $error) {
    error_log($error->getMessage());
    fail_json('Something went wrong.', 500);
}
