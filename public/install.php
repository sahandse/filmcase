<?php
declare(strict_types=1);
require __DIR__.'/_bootstrap.php';
use Filmcase\Database;
use function Filmcase\config;
header('Content-Type: text/html; charset=utf-8');header('Cache-Control: no-store');header('X-Content-Type-Options: nosniff');header('X-Frame-Options: DENY');
$error='';$success=false;$disabled=false;
try {
    $c=config();
    if(empty($c['setup_token'])||strlen((string)$c['setup_token'])<24)throw new RuntimeException('ابتدا config.local.php را طبق راهنمای نصب خارج از پوشه عمومی آماده کنید و setup_token تصادفی با حداقل ۲۴ کاراکتر قرار دهید.');
    $db=new Database();$db->migrate();
    if((int)$db->run('SELECT COUNT(*) FROM admins')->fetchColumn()>0){$disabled=true;throw new RuntimeException('نصب قبلاً انجام شده و نصب‌کننده قفل است.');}
    if($_SERVER['REQUEST_METHOD']==='POST'){
        if(!hash_equals((string)$c['setup_token'],(string)($_POST['setup_token']??'')))throw new RuntimeException('کد نصب معتبر نیست.');
        $email=strtolower(trim((string)($_POST['email']??'')));$password=(string)($_POST['password']??'');
        if(!filter_var($email,FILTER_VALIDATE_EMAIL)||strlen($password)<12)throw new RuntimeException('ایمیل معتبر و رمز عبور حداقل ۱۲ کاراکتری وارد کنید.');
        $db->run('INSERT INTO admins(email,password_hash) VALUES(?,?)',[$email,password_hash($password,PASSWORD_DEFAULT)]);$success=true;
    }
}catch(PDOException){$error='اتصال دیتابیس انجام نشد؛ تنظیمات MySQL و دسترسی کاربر دیتابیس را بررسی کنید.';}
catch(Throwable $e){$error=$e->getMessage();}
function e(string $s):string{return htmlspecialchars($s,ENT_QUOTES,'UTF-8');}
?>
<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>نصب فیلم کیس</title><link rel="stylesheet" href="assets/app.css"></head><body><main><section class="panel login"><div class="eyebrow">FILMCASE STUDIO</div><h1>راه‌اندازی فیلم کیس</h1><?php if($success):?><p>حساب مدیر ساخته شد. نصب‌کننده قفل شده است.</p><a class="primary" href="index.php#admin">ورود به مدیریت</a><?php else:?><?php if($error):?><p class="error"><?=e($error)?></p><?php endif;?><?php if(!$disabled):?><form method="post" class="stack"><label>کد نصب از config.local.php<input type="password" name="setup_token" required minlength="24" autocomplete="off"></label><label>ایمیل مدیر<input type="email" name="email" required dir="ltr" autocomplete="username"></label><label>رمز عبور مدیر<input type="password" name="password" required minlength="12" autocomplete="new-password"></label><button type="submit">ساخت حساب مدیر</button></form><?php endif;?><?php endif;?></section></main></body></html>
