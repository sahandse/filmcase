<?php
declare(strict_types=1);
require dirname(__DIR__).'/app/bootstrap.php';
use Filmcase\{Database,Catalog,Importer,Upera,Omdb,Http};
use function Filmcase\json;
if(PHP_SAPI!=='cli'){http_response_code(404);exit;}
$db=new Database();$command=$argv[1]??'help';
try{
 if($command==='migrate'){$db->migrate();echo "Database structure upgraded without deleting content.\n";exit;}
 if($command==='health'){echo json(Filmcase\Health::inspect($db))."\n";exit;}
 if($command==='install'){
  $db->migrate();$email=strtolower(trim($argv[2]??''));
  if(!filter_var($email,FILTER_VALIDATE_EMAIL))throw new RuntimeException('Usage: php bin/console.php install admin@example.com (password from stdin)');
  fwrite(STDERR,"Admin password (at least 12 characters; input from stdin): ");$password=rtrim(fgets(STDIN)?:'',"\r\n");
  if(strlen($password)<12)throw new RuntimeException('Password must contain at least 12 characters.');
  $db->run('INSERT INTO admins(email,password_hash) VALUES(?,?)',[$email,password_hash($password,PASSWORD_DEFAULT)]);
  echo "Installed. Open the configured site and select مدیریت.\n";exit;
 }
 $catalog=new Catalog($db);$http=new Http();$importer=new Importer($catalog,new Upera($db,$http),new Omdb($db,$http));
 // One process per task: concurrent imports can otherwise race source identity matching.
 $lock=fopen(dirname(__DIR__).'/storage/sync.lock','c');if(!$lock||!flock($lock,LOCK_EX|LOCK_NB))throw new RuntimeException('Another sync is running.');
 $out=match($command){
  'work'=>$importer->work((int)($argv[2]??5)),
  'import'=>$importer->page($argv[2]??'movie',(int)($argv[3]??1),(int)($argv[4]??1)),
  'detail'=>$importer->details($argv[2]??'movie',$argv[3]??''),
  'enrich'=>$importer->enrich((int)($argv[2]??0)),
  'changes'=>$importer->changes((int)($argv[2]??24),(int)($argv[3]??1)),
  'links'=>$importer->links($argv[2]??'movie',$argv[3]??''),
  default=>['commands'=>['migrate','health','work LIMIT','install EMAIL (password on stdin)','import movie|series PAGE TRAFFIC','detail movie|series PROVIDER_ID','enrich TITLE_ID','changes HOURS TRAFFIC','links movie|episode PROVIDER_ID']],
 };echo json($out)."\n";
}catch(Throwable $e){fwrite(STDERR,$e->getMessage()."\n");exit(1);}
