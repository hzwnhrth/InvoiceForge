<?php

header('Content-Type: application/json; charset=UTF-8');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') { http_response_code(200); exit; }

$dataDir = __DIR__ . '/data';
if (!is_dir($dataDir)) mkdir($dataDir, 0755, true);
$file = $dataDir . '/invoices.json';
if (!file_exists($file)) file_put_contents($file, '[]');

$action = $_GET['action'] ?? 'list';
$method = $_SERVER['REQUEST_METHOD'];

try {
    $response = match ($action) {
        'list' => listInvoices($file),
        'get' => getInvoice($file, $_GET['id'] ?? ''),
        'create' => createInvoice($file),
        'update' => updateInvoice($file, $_GET['id'] ?? ''),
        'delete' => deleteInvoice($file, $_GET['id'] ?? ''),
        'stats' => getStats($file),
        default => ['success' => false, 'error' => 'Invalid action'],
    };
    echo json_encode($response, JSON_PRETTY_PRINT);
} catch (Throwable $e) {
    http_response_code(500);
    echo json_encode(['success' => false, 'error' => $e->getMessage()]);
}

function readData(string $f): array { return json_decode(file_get_contents($f), true) ?? []; }
function writeData(string $f, array $d): void { file_put_contents($f, json_encode(array_values($d), JSON_PRETTY_PRINT)); }

function listInvoices(string $f): array {
    $invoices = readData($f);
    $status = $_GET['status'] ?? null;
    $search = $_GET['search'] ?? null;

    if ($status && $status !== 'all') {
        $invoices = array_filter($invoices, fn($i) => $i['status'] === $status);
    }
    if ($search) {
        $s = strtolower($search);
        $invoices = array_filter($invoices, fn($i) =>
            str_contains(strtolower($i['invoice_number']), $s) ||
            str_contains(strtolower($i['client_name']), $s)
        );
    }

    usort($invoices, fn($a, $b) => strtotime($b['created_at']) - strtotime($a['created_at']));
    return ['success' => true, 'data' => array_values($invoices)];
}

function getInvoice(string $f, string $id): array {
    $invoices = readData($f);
    foreach ($invoices as $inv) {
        if ($inv['id'] === $id) return ['success' => true, 'data' => $inv];
    }
    return ['success' => false, 'error' => 'Invoice not found'];
}

function createInvoice(string $f): array {
    $data = json_decode(file_get_contents('php://input'), true);
    if (empty($data['client_name'])) return ['success' => false, 'error' => 'Client name required'];

    $invoices = readData($f);
    $num = count($invoices) + 1;

    $items = $data['items'] ?? [];
    $subtotal = array_sum(array_map(fn($i) => ($i['quantity'] ?? 1) * ($i['price'] ?? 0), $items));
    $tax = $subtotal * (($data['tax_rate'] ?? 0) / 100);
    $total = $subtotal + $tax;

    $invoice = [
        'id' => 'inv_' . bin2hex(random_bytes(6)),
        'invoice_number' => 'INV-' . str_pad($num, 4, '0', STR_PAD_LEFT),
        'client_name' => htmlspecialchars(trim($data['client_name']), ENT_QUOTES, 'UTF-8'),
        'client_email' => htmlspecialchars(trim($data['client_email'] ?? ''), ENT_QUOTES, 'UTF-8'),
        'items' => array_map(fn($i) => [
            'description' => htmlspecialchars(trim($i['description'] ?? ''), ENT_QUOTES, 'UTF-8'),
            'quantity' => max(1, (int)($i['quantity'] ?? 1)),
            'price' => round((float)($i['price'] ?? 0), 2),
        ], $items),
        'subtotal' => round($subtotal, 2),
        'tax_rate' => (float)($data['tax_rate'] ?? 0),
        'tax' => round($tax, 2),
        'total' => round($total, 2),
        'status' => 'draft',
        'due_date' => $data['due_date'] ?? date('Y-m-d', strtotime('+30 days')),
        'notes' => htmlspecialchars(trim($data['notes'] ?? ''), ENT_QUOTES, 'UTF-8'),
        'created_at' => date('c'),
        'updated_at' => date('c'),
    ];

    $invoices[] = $invoice;
    writeData($f, $invoices);
    return ['success' => true, 'data' => $invoice];
}

function updateInvoice(string $f, string $id): array {
    $data = json_decode(file_get_contents('php://input'), true);
    $invoices = readData($f);

    foreach ($invoices as &$inv) {
        if ($inv['id'] === $id) {
            $allowed = ['client_name', 'client_email', 'items', 'tax_rate', 'status', 'due_date', 'notes'];
            foreach ($allowed as $field) {
                if (isset($data[$field])) $inv[$field] = $data[$field];
            }

            if (isset($data['items'])) {
                $subtotal = array_sum(array_map(fn($i) => ($i['quantity'] ?? 1) * ($i['price'] ?? 0), $inv['items']));
                $inv['subtotal'] = round($subtotal, 2);
                $inv['tax'] = round($subtotal * ($inv['tax_rate'] / 100), 2);
                $inv['total'] = round($inv['subtotal'] + $inv['tax'], 2);
            }

            $inv['updated_at'] = date('c');
            writeData($f, $invoices);
            return ['success' => true, 'data' => $inv];
        }
    }
    return ['success' => false, 'error' => 'Invoice not found'];
}

function deleteInvoice(string $f, string $id): array {
    $invoices = readData($f);
    $invoices = array_filter($invoices, fn($i) => $i['id'] !== $id);
    writeData($f, $invoices);
    return ['success' => true];
}

function getStats(string $f): array {
    $invoices = readData($f);
    $total = count($invoices);
    $byStatus = ['draft' => 0, 'sent' => 0, 'paid' => 0, 'overdue' => 0];
    $totalRevenue = 0;
    $paidRevenue = 0;

    foreach ($invoices as $inv) {
        $byStatus[$inv['status']] = ($byStatus[$inv['status']] ?? 0) + 1;
        $totalRevenue += $inv['total'];
        if ($inv['status'] === 'paid') $paidRevenue += $inv['total'];
    }

    return ['success' => true, 'data' => [
        'total' => $total,
        'by_status' => $byStatus,
        'total_revenue' => round($totalRevenue, 2),
        'paid_revenue' => round($paidRevenue, 2),
        'outstanding' => round($totalRevenue - $paidRevenue, 2),
    ]];
}
