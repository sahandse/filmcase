<?php
declare(strict_types=1);
require dirname(__DIR__).'/app/bootstrap.php';
use Filmcase\{Database,Catalog};
$dsn=getenv('FILMCASE_TEST_MYSQL_DSN');
if(!$dsn){fwrite(STDERR,"Run only against a disposable test database using FILMCASE_TEST_MYSQL_DSN.\n");exit(1);}
$db=new Database(['dsn'=>$dsn,'db_user'=>getenv('FILMCASE_TEST_MYSQL_USER'),'db_password'=>getenv('FILMCASE_TEST_MYSQL_PASSWORD')]);
$db->migrate();$db->migrate();$catalog=new Catalog($db);
$id=$catalog->upsert(['id'=>'mysql-contract-only','type'=>'movie','imdb'=>'tt1234567','name'=>'MySQL contract','name_fa'=>'بررسی MySQL','year'=>2024,'owner'=>7,'traffic'=>1]);
$catalog->media($id,['source_id'=>'mysql-contract-only','code'=>'3086132-11-HQ_1080','stream_url'=>'https://example.test/movie.mp4']);
$catalog->edit($id,['plot_fa'=>'اطلاعات یکسان در وب و مدیریت']);
$public=$catalog->detail($id);$admin=$catalog->detail($id,true);
if($public['plot_fa']!==$admin['plot_fa']||count($public['groups']['subtitled'])!==1)throw new RuntimeException('MySQL catalog mismatch');
$filtered=$catalog->list('movie','',1,false,['language'=>'subtitled','year'=>'2024']);
if($filtered['total']!==1||!$filtered['items'][0]['availability']['subtitled'])throw new RuntimeException('MySQL browse filters failed');
$db->run('UPDATE titles SET published=0 WHERE id=?',[$id]);
if($catalog->list('','',1,true,['status'=>'draft'])['total']!==1)throw new RuntimeException('MySQL admin status filter failed');
echo "MySQL schema, idempotent migrations, source/media writes and shared catalog passed.\n";
