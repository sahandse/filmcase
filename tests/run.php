<?php
declare(strict_types=1);
require dirname(__DIR__).'/app/bootstrap.php';
use Filmcase\{Database,Catalog,MediaParser,Omdb,Importer,Upera,Http};
use function Filmcase\decode;
$checks=0;
function check(bool $condition,string $label): void {global $checks;$checks++;if(!$condition)throw new RuntimeException('FAIL: '.$label);echo "PASS: $label\n";}
function throws(callable $fn,string $label): void {try{$fn();}catch(Throwable){check(true,$label);return;}check(false,$label);}
$db=new Database(['dsn'=>'sqlite::memory:']);$db->migrate();$c=new Catalog($db);
check(MediaParser::parse('3086132-11-720')['language']==='subtitled','11 is Persian subtitles');
check(MediaParser::parse('3087506-0-720')['language']==='dubbed','0 is Persian dub');
foreach(MediaParser::QUALITIES as$q)foreach(['11','0'] as$code)check(MediaParser::parse('https://cdn.example.test/3086132-'.$code.'-'.$q.'.mp4?token=abc')['quality']===$q,'preserve exact quality '.$code.'/'.$q);
throws(fn()=>MediaParser::parse('3086132-1-720'),'unknown language is not guessed');
throws(fn()=>MediaParser::parse('3086132-11-2160'),'unknown quality is not guessed');
throws(fn()=>MediaParser::parse('123-0-HQ_1080-720'),'partial/sloppy match rejected');
$id=$c->upsert(['id'=>'provider-a','type'=>'movie','name'=>'Verified Title','name_fa'=>'عنوان آزمایشی تست واحد','year'=>2024,'imdb'=>'tt1234567','owner'=>7,'traffic'=>1],['lg_poster'=>'https://cdn.example.test/poster/']);
$id2=$c->upsert(['id'=>'provider-b','type'=>'movie','name'=>'Verified Title','year'=>2024,'imdb'=>'tt1234567','owner'=>8,'traffic'=>1]);
check($id===$id2,'two Upera IDs with the same IMDb form one movie');
foreach(['11','0']as$lang)foreach(MediaParser::QUALITIES as$q)$c->media($id,['code'=>'3086132-'.$lang.'-'.$q,'source_id'=>'provider-a','stream_url'=>'https://cdn.example.test/'.$q.'/stream.mp4','download_url'=>'https://cdn.example.test/'.$q.'/download.mp4']);
$t=$c->detail($id);check(count($t['groups']['dubbed'])===5&&count($t['groups']['subtitled'])===5,'all ten quality/language combinations coexist');
check(array_column($t['groups']['dubbed'],'quality')===MediaParser::QUALITIES,'quality order preserved including HQ and Blu-ray');
$c->media($id,['code'=>'3086132-0-720','source_id'=>'provider-a','stream_url'=>'https://cdn.example.test/renewed.mp4','download_url'=>'https://cdn.example.test/new.mp4']);
check((int)$db->run('SELECT COUNT(*) FROM media')->fetchColumn()===10,'refresh is idempotent');
throws(fn()=>$c->media($id,['code'=>'1-0-720','stream_url'=>'javascript:alert(1)']),'unsafe media URL blocked');
throws(fn()=>$c->media($id,['code'=>'1-0-720','access_mode'=>'paid']),'paid media needs purchase link');
$paid=$c->media($id,['code'=>'99-0-720','access_mode'=>'paid','purchase_url'=>'https://shop.example.test/buy/99','stream_url'=>'https://private.example.test/paid.mp4']);
$t=$c->detail($id);$row=array_values(array_filter($t['groups']['dubbed'],fn($x)=>(int)$x['id']===$paid))[0];
check($row['stream_url']===null&&$row['download_url']===null&&$row['purchase_url']!==null,'public API never exposes paid play/download URLs');
$foreign=$c->upsert(['id'=>'paid-source','type'=>'movie','name'=>'Paid','year'=>2024,'owner'=>8,'traffic'=>0]);
throws(fn()=>$c->media($foreign,['code'=>'5-0-720','source_id'=>'paid-source','stream_url'=>'https://cdn.example.test/x.mp4']),'traffic=0 cannot be published free through provider');
$db->set('blocked_owners',['7']);$t=$c->detail($id);check(count($t['groups']['subtitled'])===0,'blocked owner media hidden at read time');
throws(fn()=>$c->upsert(['id'=>'provider-a','type'=>'movie','name'=>'Changed']),'partial update cannot bypass blocked owner');$db->set('blocked_owners',[]);
$normal=Omdb::normalize(['Title'=>'Verified Title','Year'=>'2024','Type'=>'movie','imdbID'=>'tt1234567','Plot'=>'Full plot','BoxOffice'=>'N/A','Ratings'=>[['Source'=>'IMDb','Value'=>'8/10']],'FutureField'=>'preserved']);
check($normal['fields']['BoxOffice']===null&&$normal['raw']['BoxOffice']==='N/A','OMDb missing values normalized and original preserved');
check($normal['fields']['FutureField']==='preserved','unknown OMDb fields preserved');
$c->attachOmdb($id,$normal);check($c->detail($id)['plot']==='Full plot','OMDb populates presentation');
$second=Omdb::normalize(['Title'=>'Verified Title','Year'=>'2024','Type'=>'movie','imdbID'=>'tt1234567','Plot'=>'N/A']);$c->attachOmdb($id,$second);
check($c->detail($id)['plot']==='Full plot','N/A refresh does not erase existing metadata');
$wrong=Omdb::normalize(['Title'=>'Wrong','Year'=>'2024','Type'=>'movie','imdbID'=>'tt9999999']);throws(fn()=>$c->attachOmdb($id,$wrong),'wrong IMDb match rejected');
$series=$c->upsert(['id'=>'series-a','type'=>'series','name'=>'Series','year'=>2024,'imdb'=>'tt7654321']);
$ep1=$c->upsert(['id'=>'episode-a','type'=>'episode','name'=>'Ep1','season_number'=>1,'episode_number'=>1,'traffic'=>1],[],$series);
$ep2=$c->upsert(['id'=>'episode-b','type'=>'episode','name'=>'Ep1 dub','season_number'=>1,'episode_number'=>1,'traffic'=>1],[],$series);
check($ep1===$ep2,'separate episode provider IDs group by series/season/episode');
$c->media($ep1,['code'=>'7-11-1080','stream_url'=>'https://cdn.example.test/sub.mp4']);$c->media($ep2,['code'=>'8-0-1080','stream_url'=>'https://cdn.example.test/dub.mp4']);
check(count($c->detail($ep1)['groups']['dubbed'])===1&&count($c->detail($ep1)['groups']['subtitled'])===1,'episodes use the same language separation');
$db->run('UPDATE titles SET published=0 WHERE id=?',[$series]);throws(fn()=>$c->detail($ep1),'hidden parent also hides direct episode access');
$unmatched=$c->upsert(['id'=>'unmatched','type'=>'movie','name'=>'Other','year'=>2024]);throws(fn()=>$c->attachOmdb($unmatched,$normal),'title-year mismatch requires review');
$aliasA=$c->upsert(['id'=>'alias-a','type'=>'movie','name'=>'Alias Movie','year'=>2024,'traffic'=>1]);
$aliasB=$c->upsert(['id'=>'alias-b','type'=>'movie','name'=>'Alias Movie','year'=>2024,'traffic'=>1]);
$c->media($aliasB,['source_id'=>'alias-b','code'=>'80-11-720','stream_url'=>'https://cdn.example.test/alias.mp4']);
$aliasData=Omdb::normalize(['Title'=>'Alias Movie','Year'=>'2024','Type'=>'movie','imdbID'=>'tt8888888']);$c->attachOmdb($aliasA,$aliasData);$canonical=$c->attachOmdb($aliasB,$aliasData);
check($canonical===$aliasA&&$c->getRow($aliasB)['id']===$aliasA,'OMDb identity merges duplicate titles and preserves old links');
check(count($c->detail($aliasA)['groups']['subtitled'])===1,'title merge preserves media');
$c->media($aliasA,['source_id'=>'alias-b','code'=>'80-11-720','stream_url'=>'https://cdn.example.test/alias-new.mp4']);
check(count($c->detail($aliasA)['groups']['subtitled'])===1,'refresh after merge does not duplicate media');
$im=new Importer($c,new Upera($db,new Http()),new Omdb($db,new Http()));$im->queue('enrich',(string)$aliasA);$im->queue('enrich',(string)$aliasA);
check((int)$db->run('SELECT COUNT(*) FROM jobs')->fetchColumn()===1,'auto enrichment queue deduplicates jobs');
check($im->work()['jobs']===[],'worker waits for missing API key without consuming retries');
$empty=$c->list('movie','no-such-title');check($empty['total']===0&&$empty['items']===[],'search does not substitute demo results');
// Contract tests use explicit test responses, never production demo content.
class ContractHttp extends Http {
    public array $requests=[];
    public function request(string $url,string $method='GET',array $params=[]): array {
        $this->requests[]=[$url,$method,$params];
        if(str_contains($url,'omdbapi.com'))return ['Response'=>'True','Title'=>'Contract Series','Year'=>'2024','Type'=>'series','imdbID'=>'tt1111111','totalSeasons'=>'1','Plot'=>'Full contract plot','Director'=>'N/A'];
        if(str_contains($url,'getAllTitles'))return ['status'=>'success','data'=>['all_titles'=>['data'=>[
            ['id'=>'contract-episode','type'=>'episode','imdb'=>'tt1111111','series_id'=>'contract-series','series_name'=>'Contract Series','name'=>'Episode 1','old_name'=>'Pilot','year'=>2024,'season_number'=>1,'episode_number'=>1,'owner'=>77,'traffic'=>1],
            ['id'=>'wrong-result','type'=>'movie','imdb'=>'tt2222222','name'=>'Must Never Import','year'=>2024],
        ]],'cdn'=>[]]];
        if(str_contains($url,'getaffiliatelinks'))return ['status'=>'success','data'=>['links'=>[
            ['name'=>'700-11-720','stream_url'=>'https://cdn.example.test/play/700-11-720.mp4','download_url'=>'https://cdn.example.test/download/700-11-720.mp4'],
            ['name'=>'701-0-HQ_1080','stream_url'=>'https://cdn.example.test/play/701-0-HQ_1080.mp4','download_url'=>'https://cdn.example.test/download/701-0-HQ_1080.mp4'],
        ]]];
        throw new RuntimeException('Unexpected test URL');
    }
}
$contractDb=new Database(['dsn'=>'sqlite::memory:']);$contractDb->migrate();$contractDb->set('omdb_key','unit-test-only');$contractDb->set('upera_ref','test-ref');
$contractCatalog=new Catalog($contractDb);$contractHttp=new ContractHttp();$flow=new Importer($contractCatalog,new Upera($contractDb,$contractHttp),new Omdb($contractDb,$contractHttp));
$resolved=$flow->resolveImdb('tt1111111');$rootId=$resolved['id'];
check($resolved['title']['kind']==='series'&&!$resolved['title']['published'],'IMDb-first flow detects series and creates a draft');
$matched=$flow->discoverImdb($rootId,1);
check($matched['matched']===1&&count($matched['warnings'])===1,'Upera response is filtered by exact IMDb, with visible mismatches');
check((int)$contractDb->run("SELECT COUNT(*) FROM titles WHERE title='Must Never Import'")->fetchColumn()===0,'mismatched Upera response never reaches catalog');
check($matched['title']['episodes'][0]['title']==='Pilot','original episode title is preserved');
$epId=$matched['title']['episodes'][0]['id'];
check($contractCatalog->getRow($epId)['imdb_id']===null,'Upera series IMDb is never confused with episode IMDb');
$links=$flow->links('episode','contract-episode');check($links['saved']===2,'auto import persists real response URLs for both language sections');
$episodeView=$contractCatalog->detail($epId,true);check(count($episodeView['groups']['dubbed'])===1&&count($episodeView['groups']['subtitled'])===1,'admin and public use same stored language groups');
$plan=$flow->importPlan($rootId);check(count($plan['tasks'])===3,'IMDb import builds detail, episode metadata, and episode link tasks');
$flow->resolveImdb('tt1111111');$flow->discoverImdb($rootId,1);$flow->links('episode','contract-episode');
check((int)$contractDb->run('SELECT COUNT(*) FROM titles')->fetchColumn()===2&&(int)$contractDb->run('SELECT COUNT(*) FROM media')->fetchColumn()===2,'repeating IMDb import does not duplicate titles or media');
check($contractCatalog->detail($rootId,true)['omdb']['Plot']==='Full contract plot','Upera sync preserves all OMDb fields');
throws(fn()=>$flow->resolveImdb('tt1'),'invalid IMDb ID rejected before network calls');
check(Upera::records(['new_titles'=>['data'=>[]]],'new_titles')===[],'wrapped incremental Upera response handled');
check(Upera::records(['all_titles'=>null],'all_titles')===[],'absent provider content handled without invented matches');
$contractCatalog->edit($rootId,['title_fa'=>'عنوان اصلاح‌شده مدیر','plot_fa'=>'خلاصه اصلاح‌شده']);
$flow->discoverImdb($rootId,1);
$edited=$contractCatalog->detail($rootId,true);
check($edited['title_fa']==='عنوان اصلاح‌شده مدیر'&&$edited['plot_fa']==='خلاصه اصلاح‌شده','manual admin corrections survive automatic Upera synchronization');
$db->migrate();check(true,'database migrations are idempotent');
$browseDb=new Database(['dsn'=>'sqlite::memory:']);$browseDb->migrate();$browseCatalog=new Catalog($browseDb);
$drama=$browseCatalog->upsert(['id'=>'browse-drama','type'=>'movie','name'=>'Drama film','year'=>2024,'genre'=>'Drama,Crime','rate'=>8.8,'country'=>'Iran','traffic'=>1,'owner'=>7]);
$comedy=$browseCatalog->upsert(['id'=>'browse-comedy','type'=>'movie','name'=>'Comedy film','year'=>2023,'genre'=>'Comedy','rate'=>7.2,'country'=>'France','traffic'=>1,'owner'=>8]);
$browseCatalog->media($drama,['source_id'=>'browse-drama','code'=>'12-0-720','stream_url'=>'https://example.test/drama.mp4']);
$browseCatalog->media($comedy,['code'=>'13-11-1080','access_mode'=>'paid','purchase_url'=>'https://example.test/buy']);
check($browseCatalog->list('','',1,false,['language'=>'dubbed'])['total']===1,'public language filter uses actual stored versions');
check($browseCatalog->list('','',1,false,['access'=>'paid'])['items'][0]['id']===$comedy,'paid filter is distinct from free media');
check($browseCatalog->list('','',1,false,['country'=>'Iran','genre'=>'Crime','year'=>'2024'])['items'][0]['id']===$drama,'genre country and year combine in server-side filtering');
check($browseCatalog->list('','',1,false,['sort'=>'rating'])['items'][0]['id']===$drama,'rating sort uses numeric provider metadata');
check($browseCatalog->list('','',1,false,['exclude'=>$drama])['items'][0]['id']===$comedy,'similar results exclude current title');
$browseDb->set('blocked_owners',['7']);check($browseCatalog->list('','',1,false,['language'=>'dubbed'])['total']===0,'blocked provider versions do not appear in public language filters');$browseDb->set('blocked_owners',[]);
$summary=$browseCatalog->list()['items'];$summaryById=array_column($summary,null,'id');check($summaryById[$drama]['availability']['dubbed']&&!$summaryById[$drama]['availability']['subtitled'],'poster availability badges reflect stored links');
$omdbData=Omdb::normalize(['Title'=>'Drama film','Year'=>'2024','Type'=>'movie','imdbID'=>'tt3456789','Actors'=>'Actor One, Actor Two','Country'=>'Iran','Genre'=>'Drama,Crime','imdbRating'=>'9.1']);$browseCatalog->attachOmdb($drama,$omdbData);
check($browseCatalog->list('','Actor One')['total']===1,'search supports actor names from OMDb');
$draft=$browseCatalog->upsert(['id'=>'browse-draft','type'=>'movie','name'=>'Draft title','year'=>2025]);$browseDb->run('UPDATE titles SET published=0 WHERE id=?',[$draft]);
check($browseCatalog->list('','',1,true,['status'=>'draft'])['total']===1,'dashboard draft filter uses stored publication status');
$metrics=(new Filmcase\Browse($browseCatalog))->dashboard();check($metrics['published']===2&&$metrics['draft']===1&&$metrics['incomplete']===1,'dashboard metrics agree with content filters');
$facets=(new Filmcase\Browse($browseCatalog))->facets();check(in_array('Drama',$facets['genre'],true)&&!in_array('2025',$facets['year'],true),'public filters only expose facets from published root titles');
$series2=$browseCatalog->upsert(['id'=>'browse-series','type'=>'series','name'=>'Series','year'=>2024]);$episode2=$browseCatalog->upsert(['id'=>'browse-episode','type'=>'episode','name'=>'Pilot','season_number'=>1,'episode_number'=>1],[],$series2);
$browseCatalog->media($episode2,['code'=>'14-11-720','stream_url'=>'https://example.test/pilot.mp4']);check($browseCatalog->list('series','',1,false,['language'=>'subtitled'])['total']===1,'series language availability aggregates published episode links');
$browseDb->run('UPDATE titles SET published=0 WHERE id=?',[$series2]);check($browseCatalog->list('episode')['total']===0,'direct episode listing respects hidden parent publication');
$browseCatalog->edit($drama,['title_fa'=>'اصلاح موقت','year'=>'2030']);
$browseCatalog->edit($drama,['title_fa'=>'','year'=>'']);
$restored=$browseCatalog->getRow($drama);
check($restored['title_fa']===''&&$restored['year']==='2024','clearing manual overrides restores provider values rather than stale edited columns');
$health=Filmcase\Health::inspect($browseDb,['omdb_key'=>'never-return-this-secret','upera_ref'=>'private-ref','upera_token'=>'private-token']);
check(!str_contains(Filmcase\json($health),'never-return-this-secret')&&!str_contains(Filmcase\json($health),'private-token'),'health report never exposes configured secret values');
check(in_array('schema',array_column($health['checks'],'key'),true),'health report checks installed schema');
echo "\n$checks checks passed.\n";
