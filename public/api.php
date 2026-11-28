<?php
declare(strict_types=1);
use Filmcase\{Database,Http,Catalog,Upera,Omdb,Importer,Browse,Health};
use function Filmcase\{config,json,decode};
require __DIR__.'/_bootstrap.php';
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');header('X-Content-Type-Options: nosniff');
ini_set('session.use_strict_mode','1');
session_set_cookie_params(['httponly'=>true,'secure'=>!empty($_SERVER['HTTPS'])&&$_SERVER['HTTPS']!=='off','samesite'=>'Lax','path'=>'/']);
session_start();
$_SESSION['csrf']??=bin2hex(random_bytes(32));
function reply(array $v,int $status=200): never {http_response_code($status);echo json($v);exit;}
try {
    $db=new Database();$catalog=new Catalog($db);$http=new Http();$upera=new Upera($db,$http);$omdb=new Omdb($db,$http);$importer=new Importer($catalog,$upera,$omdb);
    $route=(string)($_GET['route']??'catalog');$method=$_SERVER['REQUEST_METHOD'];
    $body=[];
    if($method==='POST'){
        if((int)($_SERVER['CONTENT_LENGTH']??0)>1048576)reply(['error'=>'درخواست بیش از حد بزرگ است.'],413);
        if(!hash_equals($_SESSION['csrf'],$_SERVER['HTTP_X_CSRF_TOKEN']??''))reply(['error'=>'نشست معتبر نیست؛ صفحه را دوباره باز کنید.'],403);
        $raw=file_get_contents('php://input',false,null,0,1048577);if(strlen($raw)>1048576)reply(['error'=>'درخواست بیش از حد بزرگ است.'],413);
        $body=$raw!==''?decode($raw):[];
    }
    if($route==='session'&&$method==='GET')reply(['csrf'=>$_SESSION['csrf'],'admin'=>!empty($_SESSION['admin']),'name'=>'فیلم کیس']);
    if($route==='login'&&$method==='POST'){
        $ip=hash('sha256',$_SERVER['REMOTE_ADDR']??'');$db->run('DELETE FROM login_attempts WHERE attempted_at<?',[time()-900]);
        if((int)$db->run('SELECT COUNT(*) FROM login_attempts WHERE ip_hash=?',[$ip])->fetchColumn()>=10)reply(['error'=>'تلاش‌های ورود زیاد است؛ ۱۵ دقیقه دیگر امتحان کنید.'],429);
        $db->run('INSERT INTO login_attempts(ip_hash,attempted_at) VALUES(?,?)',[$ip,time()]);
        $admin=$db->run('SELECT * FROM admins WHERE email=?',[strtolower(trim((string)($body['email']??'')))])->fetch();
        if(!$admin||!password_verify((string)($body['password']??''),$admin['password_hash']))reply(['error'=>'اطلاعات ورود درست نیست.'],401);
        session_regenerate_id(true);$_SESSION['admin']=$admin['id'];$_SESSION['csrf']=bin2hex(random_bytes(32));reply(['admin'=>true,'csrf'=>$_SESSION['csrf']]);
    }
    if($route==='logout'&&$method==='POST'){$_SESSION=[];session_regenerate_id(true);reply(['ok'=>true]);}
    if($route==='catalog'&&$method==='GET')reply($catalog->list((string)($_GET['kind']??''),(string)($_GET['q']??''),max(1,min(10000,(int)($_GET['page']??1))),false,$_GET));
    if($route==='facets'&&$method==='GET')reply((new Browse($catalog))->facets());
    if($route==='home'&&$method==='GET')reply(['latest'=>$catalog->list('', '',1,false,['limit'=>12])['items'],'movies'=>$catalog->list('movie','',1,false,['limit'=>12])['items'],'series'=>$catalog->list('series','',1,false,['limit'=>12])['items'],'dubbed'=>$catalog->list('','',1,false,['language'=>'dubbed','sort'=>'updated','limit'=>12])['items'],'episodes'=>$catalog->list('episode','',1,false,['sort'=>'updated','limit'=>12])['items']]);
    if($route==='title'&&$method==='GET')reply($catalog->detail((int)($_GET['id']??0)));
    if(str_starts_with($route,'admin/')){
        if(empty($_SESSION['admin']))reply(['error'=>'ابتدا وارد پنل شوید.'],401);
        if($route==='admin/catalog'&&$method==='GET')reply($catalog->list((string)($_GET['kind']??''),(string)($_GET['q']??''),max(1,min(10000,(int)($_GET['page']??1))),true,$_GET));
        if($route==='admin/import-plan'&&$method==='GET')reply($importer->importPlan((int)($_GET['id']??0)));
        if($route==='admin/preview'&&$method==='GET')reply($catalog->detail((int)($_GET['id']??0),true));
        if($route==='admin/title'&&$method==='GET')reply($catalog->detail((int)($_GET['id']??0),true));
        if($route==='admin/logs'&&$method==='GET'){
            $status=(string)($_GET['status']??'');if($status!==''&&!in_array($status,['success','error','running'],true))throw new InvalidArgumentException('وضعیت گزارش معتبر نیست.');
            $params=$status!==''?[$status]:[];$where=$status!==''?' WHERE status=?':'';$page=max(1,min(10000,(int)($_GET['page']??1)));
            $total=(int)$db->run('SELECT COUNT(*) FROM sync_runs'.$where,$params)->fetchColumn();
            reply(['items'=>$db->run('SELECT * FROM sync_runs'.$where.' ORDER BY id DESC LIMIT 20 OFFSET '.(($page-1)*20),$params)->fetchAll(),'total'=>$total,'page'=>$page,'last_page'=>max(1,(int)ceil($total/20))]);
        }
        if($route==='admin/health'&&$method==='GET')reply(Health::inspect($db));
        if($route==='admin/status'&&$method==='GET')reply(['titles'=>(int)$db->run('SELECT COUNT(*) FROM titles')->fetchColumn(),'media'=>(int)$db->run('SELECT COUNT(*) FROM media')->fetchColumn(),'metrics'=>(new Browse($catalog))->dashboard(),'runs'=>$db->run('SELECT * FROM sync_runs ORDER BY id DESC LIMIT 20')->fetchAll(),'configured'=>['omdb'=>!!$db->setting('omdb_key',config()['omdb_key']),'upera_ref'=>!!$db->setting('upera_ref',config()['upera_ref']),'upera_token'=>!!$db->setting('upera_token',config()['upera_token'])],'blocked_owners'=>$db->setting('blocked_owners',config()['blocked_owners'])]);
        if($method!=='POST')reply(['error'=>'مسیر پیدا نشد.'],404);
        switch($route){
            case 'admin/bulk-publish':
                $ids=$body['ids']??[];if(!is_array($ids)||!$ids||count($ids)>48)throw new InvalidArgumentException('یک تا ۴۸ عنوان انتخاب کنید.');
                $ids=array_values(array_unique(array_map('intval',$ids)));foreach($ids as$id)$catalog->getRow($id);
                $db->run('UPDATE titles SET published=? WHERE id IN ('.implode(',',array_fill(0,count($ids),'?')).')',[!empty($body['published'])?1:0,...$ids]);reply(['updated'=>count($ids)]);
            case 'admin/resolve-imdb':reply($importer->resolveImdb((string)($body['imdb_id']??'')));
            case 'admin/discover-imdb':reply($importer->discoverImdb((int)($body['id']??0),(int)($body['traffic']??1)));
            case 'admin/settings':
                foreach(['omdb_key','upera_ref','upera_token']as$key){if(isset($body[$key])&&$body[$key]!==''){$value=trim((string)$body[$key]);if(strlen($value)>2000)throw new InvalidArgumentException('مقدار تنظیمات طولانی است.');$db->set($key,$value);}}
                if(isset($body['blocked_owners'])){
                    $owners=$body['blocked_owners'];if(!is_array($owners)||count($owners)>1000)throw new InvalidArgumentException('فهرست صاحب محتوا معتبر نیست.');
                    foreach($owners as$o)if(!preg_match('/^\d+$/',(string)$o))throw new InvalidArgumentException('شناسه صاحب محتوا عددی است.');
                    $db->set('blocked_owners',array_map('strval',$owners));
                }reply(['saved'=>true]);
            case 'admin/import-page':reply($importer->page((string)($body['kind']??'movie'),max(1,(int)($body['page']??1)),(int)($body['traffic']??1)));
            case 'admin/import-detail':reply($importer->details((string)($body['kind']??'movie'),(string)($body['provider_id']??'')));
            case 'admin/enrich':reply($importer->enrich((int)($body['id']??0)));
            case 'admin/links':reply($importer->links((string)($body['kind']??'movie'),(string)($body['provider_id']??'')));
            case 'admin/changes':reply($importer->changes((int)($body['hours']??24),(int)($body['traffic']??1)));
            case 'admin/update-title':reply(['id'=>$catalog->edit((int)($body['id']??0),$body)]);
            case 'admin/media':reply(['id'=>$catalog->media((int)($body['title_id']??0),$body)]);
            case 'admin/delete-media':$db->run('DELETE FROM media WHERE id=?',[(int)($body['id']??0)]);reply(['deleted'=>true]);
            case 'admin/publish':$catalog->getRow((int)$body['id']);$db->run('UPDATE titles SET published=? WHERE id=?',[!empty($body['published'])?1:0,(int)$body['id']]);reply(['saved'=>true]);
            case 'admin/imdb':
                $id=(int)($body['id']??0);$catalog->getRow($id);$imdb=(string)($body['imdb_id']??'');if(!preg_match('/^tt\d{7,10}$/',$imdb))throw new InvalidArgumentException('شناسه IMDb معتبر نیست.');
                $row=$catalog->getRow($id);$payload=decode($row['payload']);unset($payload['omdb']);
                $db->run('UPDATE titles SET imdb_id=?,payload=? WHERE id=?',[$imdb,json($payload),$id]);reply(['saved'=>true]);
        }
    }
    reply(['error'=>'مسیر پیدا نشد.'],404);
}catch(OutOfBoundsException $e){reply(['error'=>$e->getMessage()],404);}
catch(InvalidArgumentException|JsonException $e){reply(['error'=>$e->getMessage()],422);}
catch(PDOException $e){error_log('Filmcase database error: '.$e->getCode());reply(['error'=>'دیتابیس آماده نیست یا عملیات ذخیره انجام نشد. راهنمای نصب را بررسی کنید.'],503);}
catch(Throwable $e){error_log('Filmcase request failed: '.get_class($e));reply(['error'=>$e->getMessage()],502);}
