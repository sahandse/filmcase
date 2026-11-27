<?php
declare(strict_types=1);
namespace Filmcase;
use PDO;
final class Database {
    public PDO $pdo;
    public function __construct(?array $config = null) {
        $c = $config ?? config();
        $this->pdo = new PDO($c['dsn'], $c['db_user'] ?? null, $c['db_password'] ?? null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC, PDO::ATTR_EMULATE_PREPARES => false]);
        if ($this->pdo->getAttribute(PDO::ATTR_DRIVER_NAME) === 'sqlite') { $this->pdo->exec('PRAGMA foreign_keys=ON'); $this->pdo->exec('PRAGMA busy_timeout=5000'); }
    }
    public function run(string $sql, array $params = []): \PDOStatement { $s = $this->pdo->prepare($sql); $s->execute($params); return $s; }
    public function migrate(): void {
        $mysql = $this->pdo->getAttribute(PDO::ATTR_DRIVER_NAME) === 'mysql';
        $id = $mysql ? 'BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY' : 'INTEGER PRIMARY KEY AUTOINCREMENT';
        $text = $mysql ? 'LONGTEXT' : 'TEXT';
        $tables = [
            "titles (id $id, identity_key VARCHAR(191) NOT NULL UNIQUE, kind VARCHAR(20) NOT NULL, imdb_id VARCHAR(32) NULL, parent_id BIGINT NULL, season_no INTEGER NULL, episode_no INTEGER NULL, title VARCHAR(500) NOT NULL, title_fa VARCHAR(500) NOT NULL DEFAULT '', year VARCHAR(32) NOT NULL DEFAULT '', published INTEGER NOT NULL DEFAULT 1, payload $text NOT NULL, updated_at VARCHAR(32) NOT NULL)",
            "title_aliases (old_id BIGINT PRIMARY KEY, title_id BIGINT NOT NULL)",
            "jobs (id $id, job_key VARCHAR(191) NOT NULL UNIQUE, action VARCHAR(20) NOT NULL, target VARCHAR(191) NOT NULL, status VARCHAR(20) NOT NULL DEFAULT 'pending', attempts INTEGER NOT NULL DEFAULT 0, message $text NOT NULL, updated_at VARCHAR(32) NOT NULL)",
            "sources (id $id, provider_id VARCHAR(191) NOT NULL UNIQUE, title_id BIGINT NOT NULL, owner VARCHAR(64) NOT NULL DEFAULT '', traffic INTEGER NOT NULL DEFAULT 0, payload $text NOT NULL)",
            "media (id $id, title_id BIGINT NOT NULL, source_id VARCHAR(191) NOT NULL, fingerprint VARCHAR(64) NOT NULL UNIQUE, language VARCHAR(20) NOT NULL, quality VARCHAR(20) NOT NULL, stream_url $text NULL, download_url $text NULL, purchase_url $text NULL, access_mode VARCHAR(16) NOT NULL, size_label VARCHAR(64) NOT NULL DEFAULT '', updated_at VARCHAR(32) NOT NULL)",
            "settings (name VARCHAR(100) PRIMARY KEY, value $text NOT NULL)",
            "admins (id $id, email VARCHAR(191) NOT NULL UNIQUE, password_hash VARCHAR(255) NOT NULL)",
            "cache (cache_key VARCHAR(191) PRIMARY KEY, payload $text NOT NULL, expires_at BIGINT NOT NULL)",
            "login_attempts (id $id, ip_hash VARCHAR(64) NOT NULL, attempted_at BIGINT NOT NULL)",
            "sync_runs (id $id, started_at VARCHAR(32) NOT NULL, operation VARCHAR(100) NOT NULL, status VARCHAR(20) NOT NULL, message $text NOT NULL)",
        ];
        foreach ($tables as $t) $this->pdo->exec('CREATE TABLE IF NOT EXISTS ' . $t . ($mysql ? ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci' : ''));
        foreach(['titles'=>['idx_title_imdb'=>'imdb_id,kind','idx_title_parent'=>'parent_id,season_no,episode_no'],'sources'=>['idx_source_title'=>'title_id'],'media'=>['idx_media_title'=>'title_id'],'jobs'=>['idx_jobs_pending'=>'status,attempts']]as$table=>$indexes)foreach($indexes as$name=>$columns){
            if($mysql){if(!$this->run('SELECT 1 FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? AND INDEX_NAME=?',[$table,$name])->fetch())$this->pdo->exec("CREATE INDEX $name ON $table ($columns)");}
            else $this->pdo->exec("CREATE INDEX IF NOT EXISTS $name ON $table ($columns)");
        }

    }
    public function setting(string $name, mixed $fallback = null): mixed {
        $r = $this->run('SELECT value FROM settings WHERE name=?', [$name])->fetch();
        return $r ? json_decode($r['value'], true, 512, JSON_THROW_ON_ERROR) : $fallback;
    }
    public function set(string $name, mixed $value): void {
        $this->pdo->beginTransaction();
        try { $this->run('DELETE FROM settings WHERE name=?', [$name]); $this->run('INSERT INTO settings(name,value) VALUES(?,?)', [$name, json_encode($value, JSON_THROW_ON_ERROR)]); $this->pdo->commit(); }
        catch (\Throwable $e) { $this->pdo->rollBack(); throw $e; }
    }
    public function cached(string $key, int $ttl, callable $fetch): array {
        $r = $this->run('SELECT * FROM cache WHERE cache_key=? AND expires_at>?', [$key,time()])->fetch();
        if ($r) return decode($r['payload']);
        $value = $fetch();
        $this->run('DELETE FROM cache WHERE cache_key=?', [$key]);
        $this->run('INSERT INTO cache(cache_key,payload,expires_at) VALUES(?,?,?)', [$key,json($value),time()+$ttl]);
        return $value;
    }
}
