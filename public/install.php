<?php
declare(strict_types=1);
require __DIR__.'/_bootstrap.php';
require_once __DIR__.'/_assets.php';
$assetVersion=filmcase_asset_version();
use Filmcase\{Health,Installer};
use function Filmcase\config;
header('Content-Type: text/html; charset=utf-8');header('Cache-Control: no-store');header('X-Content-Type-Options: nosniff');header('X-Frame-Options: DENY');
$error='';$success=false;$settings=config();$preflight=Health::preflight();
$installed=is_file($filmcaseRoot.'/storage/installed.flag');
$canInstall=!$installed&&$preflight['ok']&&strlen((string)($settings['setup_token']??''))>=24;
if($_SERVER['REQUEST_METHOD']==='POST'){
    try {
        if(!$canInstall)throw new RuntimeException('ابتدا موارد آماده‌سازی و کد نصب در تنظیمات را تکمیل کنید.');
        Installer::createAdmin($settings,(string)($_POST['setup_token']??''),(string)($_POST['email']??''),(string)($_POST['password']??''));$success=true;
    }catch(PDOException){$error='اتصال یا ساخت دیتابیس انجام نشد؛ تنظیمات MySQL و دسترسی کاربر دیتابیس را بررسی کنید.';}
    catch(Throwable $e){$error=$e->getMessage();}
}
function e(string $s):string{return htmlspecialchars($s,ENT_QUOTES,'UTF-8');}
?>
<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>نصب فیلم کیس</title><link rel="stylesheet" href="assets/app.css?v=<?= $assetVersion ?>"></head><body class="light"><main><div class="page-intro"><div><div class="eyebrow">FILMCASE STUDIO</div><h1>راه‌اندازی فیلم کیس</h1><p class="muted">آماده‌سازی هاست و ساخت حساب مدیر</p></div></div><div class="settings-grid"><section class="panel"><h2>آمادگی محیط</h2><div class="health-checks"><?php foreach($preflight['checks'] as $check):?><div class="health-row"><span class="health-state <?= $check['ok']?'success':'warning' ?>"><?= $check['ok']?'✓':'!' ?></span><div><strong><?=e($check['label'])?></strong><?php if($check['help']):?><small><?=e($check['help'])?></small><?php endif;?></div></div><?php endforeach;?></div><p class="help">این بررسی، اطلاعات اتصال یا رمزهای شما را نمایش نمی‌دهد و در دیتابیس تغییری ایجاد نمی‌کند.</p></section><section class="panel"><?php if($success):?><h2>نصب انجام شد</h2><p>حساب مدیر ساخته شد. نصب‌کننده برای این دیتابیس قفل است؛ کد نصب را از تنظیمات حذف کنید.</p><a class="primary" href="index.php#admin">ورود به مدیریت</a><?php elseif($installed):?><h2>فیلم کیس نصب شده است</h2><p>نصب‌کننده قفل است. برای مدیریت محتوا وارد حساب مدیر شوید.</p><a class="primary" href="index.php#admin">ورود به مدیریت</a><?php else:?><h2>ساخت حساب مدیر</h2><?php if($error):?><p class="error" role="alert"><?=e($error)?></p><?php endif;?><?php if(!$canInstall):?><div class="notice">پیش از نصب، تنظیمات دیتابیس و setup_token تصادفی حداقل ۲۴ کاراکتری را در config.local.php قرار دهید.</div><?php endif;?><form method="post" class="stack"><label>کد نصب<input type="password" name="setup_token" required minlength="24" autocomplete="off"></label><label>ایمیل مدیر<input type="email" name="email" required dir="ltr" autocomplete="username"></label><label>رمز عبور مدیر<input type="password" name="password" required minlength="12" autocomplete="new-password"></label><button class="primary" type="submit" <?=!$canInstall?'disabled':''?>>ساخت حساب مدیر</button></form><?php endif;?></section></div><p class="muted" dir="ltr">Sahand Rezvan · Filmcase</p></main></body></html>
