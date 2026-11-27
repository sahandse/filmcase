<?php
declare(strict_types=1);
namespace Filmcase;
class Http {
    public function request(string $url, string $method = 'GET', array $params = []): array {
        if (!secureUrl($url)) throw new \RuntimeException('نشانی سرویس معتبر نیست.');
        // Only fixed provider endpoints may be contacted. Redirects are deliberately disabled.
        if (!in_array(parse_url($url, PHP_URL_HOST), ['seeko.film','www.omdbapi.com'], true)) throw new \RuntimeException('سرویس مجاز نیست.');
        $target = $url . ($params ? '?' . http_build_query($params) : '');
        $ch = curl_init($target);
        $body = ''; $tooLarge = false;
        curl_setopt_array($ch, [CURLOPT_CUSTOMREQUEST=>$method, CURLOPT_RETURNTRANSFER=>false, CURLOPT_FOLLOWLOCATION=>false, CURLOPT_CONNECTTIMEOUT=>8, CURLOPT_TIMEOUT=>22, CURLOPT_HTTPHEADER=>['Accept: application/json'], CURLOPT_USERAGENT=>'Filmcase/0.1', CURLOPT_PROTOCOLS=>CURLPROTO_HTTPS, CURLOPT_WRITEFUNCTION=>static function ($ch, string $chunk) use (&$body, &$tooLarge): int {
            if (strlen($body) + strlen($chunk) > 16 * 1024 * 1024) { $tooLarge=true; return 0; } $body.=$chunk; return strlen($chunk);
        }]);
        $ok = curl_exec($ch); $status = curl_getinfo($ch, CURLINFO_HTTP_CODE); curl_close($ch);
        if ($ok === false || $status < 200 || $status >= 300 || $tooLarge) throw new \RuntimeException('ارتباط با سرویس ناموفق بود (HTTP ' . $status . ').');
        try { return decode($body); } catch (\JsonException) { throw new \RuntimeException('پاسخ سرویس JSON معتبر نیست.'); }
    }
}
