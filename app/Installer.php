<?php
declare(strict_types=1);
namespace Filmcase;

final class Installer {
    public static function createAdmin(array $settings,string $token,string $email,string $password,?string $root=null): void {
        // Authorize and validate before opening a connection or running migrations.
        $expected=(string)($settings['setup_token']??'');
        if(strlen($expected)<24 || !hash_equals($expected,$token))throw new \InvalidArgumentException('کد نصب معتبر نیست.');
        $email=strtolower(trim($email));
        if(!filter_var($email,FILTER_VALIDATE_EMAIL)||strlen($password)<12)throw new \InvalidArgumentException('ایمیل معتبر و رمز عبور حداقل ۱۲ کاراکتری وارد کنید.');
        $root ??= dirname(__DIR__);
        if(!is_dir($root.'/storage')||!is_writable($root.'/storage'))throw new \RuntimeException('پوشه ذخیره‌سازی قابل نوشتن نیست.');
        $lock=fopen($root.'/storage/install.lock','c');
        if(!$lock||!flock($lock,LOCK_EX|LOCK_NB))throw new \RuntimeException('نصب دیگری در حال اجراست؛ کمی بعد دوباره تلاش کنید.');
        try {
            if(is_file($root.'/storage/installed.flag'))throw new \RuntimeException('نصب قبلاً انجام شده و نصب‌کننده قفل است.');
            $db=new Database($settings);
            try {$installed=(int)$db->run('SELECT COUNT(*) FROM admins')->fetchColumn()>0;}catch(\PDOException){$installed=false;}
            if($installed)throw new \RuntimeException('نصب قبلاً انجام شده و نصب‌کننده قفل است.');
            $db->migrate();
            $db->run('INSERT INTO admins(email,password_hash) VALUES(?,?)',[$email,password_hash($password,PASSWORD_DEFAULT)]);
            @file_put_contents($root.'/storage/installed.flag',gmdate(DATE_ATOM),LOCK_EX);
        } finally {flock($lock,LOCK_UN);fclose($lock);}
    }
}
