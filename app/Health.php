<?php
declare(strict_types=1);
namespace Filmcase;

final class Health {
    public static function preflight(?string $root = null,?array $settings = null): array {
        $root ??= dirname(__DIR__);
        $settings ??= config();
        $checks = [];
        $add = static function(string $key,string $label,bool $ok,string $help='') use (&$checks): void { $checks[]=['key'=>$key,'label'=>$label,'ok'=>$ok,'help'=>$ok?'':$help]; };
        $add('php','PHP 8.2 یا بالاتر',version_compare(PHP_VERSION,'8.2.0','>='),'نسخه PHP دامنه را در cPanel تغییر دهید.');
        foreach(['PDO','curl','json','session','openssl'] as $extension) $add('ext_'.$extension,'افزونه '.$extension,extension_loaded($extension),'این افزونه را در تنظیمات PHP هاست فعال کنید.');
        $add('storage','دسترسی نوشتن در پوشه ذخیره‌سازی',is_dir($root.'/storage')&&is_writable($root.'/storage'),'پوشه storage باید برای کاربر PHP قابل نوشتن باشد.');
        $add('config','فایل تنظیمات اختصاصی',is_file($root.'/config.local.php'),'config.example.php را به config.local.php کپی و تنظیم کنید.');
        $driver=explode(':',(string)($settings['dsn']??''),2)[0];
        $add('driver','درایور دیتابیس تنظیم‌شده',class_exists(\PDO::class)&&in_array($driver,\PDO::getAvailableDrivers(),true),'افزونه PDO مربوط به MySQL یا SQLite تنظیم‌شده را فعال کنید.');
        $add('app_url','آدرس HTTPS وب‌سایت',(bool)secureUrl((string)($settings['app_url']??'')),'آدرس HTTPS دامنه نصب را در app_url وارد کنید.');
        $documentRootValue=(string)($_SERVER['DOCUMENT_ROOT']??'');
        $documentRoot = $documentRootValue!==''?realpath($documentRootValue):false;
        $projectRoot = realpath($root);
        $private = !$documentRoot || !$projectRoot || ($projectRoot!==$documentRoot && !str_starts_with($projectRoot,$documentRoot.DIRECTORY_SEPARATOR));
        $add('private','فایل‌های اصلی خارج از پوشه عمومی',$private,'فقط پوشه public باید document root باشد؛ تنظیمات و app را بیرون از آن قرار دهید.');
        return ['ok'=>!in_array(false,array_column($checks,'ok'),true),'checks'=>$checks];
    }
    public static function inspect(Database $db,?array $settings=null): array {
        $settings ??= config();$result=self::preflight();
        try {$db->run('SELECT 1')->fetchColumn();$connection=true;}catch(\Throwable){$connection=false;}
        $result['checks'][]=['key'=>'database','label'=>'اتصال دیتابیس','ok'=>$connection,'help'=>$connection?'':'نام دیتابیس، کاربر و رمز اتصال را بررسی کنید.'];
        $missing=[];
        foreach(['titles','title_aliases','sources','media','settings','admins','cache','login_attempts','sync_runs','jobs'] as $table) {
            try {$db->run('SELECT 1 FROM '.$table.' LIMIT 1');}catch(\Throwable){$missing[]=$table;}
        }
        $result['checks'][]=['key'=>'schema','label'=>'ساختار دیتابیس','ok'=>!$missing,'help'=>$missing?'ساختار دیتابیس نیازمند نصب یا ارتقاست. دستور migrate را اجرا کنید.':''];
        $driver=$db->pdo->getAttribute(\PDO::ATTR_DRIVER_NAME);
        $result['database_driver']=$driver;
        $result['checks'][]=['key'=>'driver','label'=>'درایور دیتابیس','ok'=>in_array($driver,['mysql','sqlite'],true),'help'=>''];
        $result['services']=[];
        foreach(['omdb_key'=>'OMDb','upera_ref'=>'شناسه همکاری Upera','upera_token'=>'توکن اختصاصی Upera'] as $key=>$label){
            try {$configured=(bool)$db->setting($key,$settings[$key]??'');}catch(\Throwable){$configured=false;}
            $result['services'][]=['key'=>$key,'label'=>$label,'configured'=>$configured];
        }
        $result['ok']=!in_array(false,array_column($result['checks'],'ok'),true);
        $result['checked_at']=gmdate(DATE_ATOM);
        return $result;
    }
}
