<?php
declare(strict_types=1);
namespace Filmcase;

spl_autoload_register(function (string $class): void {
    if (str_starts_with($class, __NAMESPACE__ . '\\')) {
        $path = __DIR__ . '/' . substr($class, strlen(__NAMESPACE__) + 1) . '.php';
        if (is_file($path)) require $path;
    }
});
function config(): array {
    static $config;
    return $config ??= array_replace([
        'app_url' => 'http://localhost:8080',
        'dsn' => 'sqlite:' . dirname(__DIR__) . '/storage/filmcase.sqlite',
        'db_user' => null, 'db_password' => null, 'omdb_key' => '',
        'upera_ref' => '', 'upera_token' => '', 'blocked_owners' => [],
    ], is_file(dirname(__DIR__) . '/config.local.php') ? require dirname(__DIR__) . '/config.local.php' : []);
}
function json(array $value): string { return json_encode($value, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR); }
function decode(string $value): array { return json_decode($value, true, 512, JSON_THROW_ON_ERROR); }
function secureUrl(?string $value): ?string {
    if (!$value || !filter_var($value, FILTER_VALIDATE_URL)) return null;
    $parts = parse_url($value);
    return ($parts['scheme'] ?? '') === 'https' && !isset($parts['user']) && !isset($parts['pass']) ? $value : null;
}
