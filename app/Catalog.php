<?php
declare(strict_types=1);
namespace Filmcase;
final class Catalog {
    public function __construct(public Database $db) {}
    public function fromOmdb(array $result): int {
        $o=$result['fields'];$imdb=$o['imdbID']??'';$kind=$o['Type']??'';
        if(!preg_match('/^tt\d{7,10}$/',$imdb)||!in_array($kind,['movie','series'],true))throw new \InvalidArgumentException('شناسه یک فیلم یا سریال اصلی را وارد کنید، نه شناسه یک قسمت.');
        $existing=$this->db->run('SELECT id FROM titles WHERE imdb_id=? AND kind=? AND parent_id IS NULL ORDER BY id LIMIT 1',[$imdb,$kind])->fetch();
        if($existing){$id=(int)$existing['id'];$this->attachOmdb($id,$result);return $id;}
        $this->db->run('INSERT INTO titles(identity_key,kind,imdb_id,title,title_fa,year,published,payload,updated_at) VALUES(?,?,?,?,?,?,0,?,?)',[$kind.':'.$imdb,$kind,$imdb,$o['Title'],'',(string)$o['Year'],json(['omdb'=>$result]),gmdate(DATE_ATOM)]);
        return (int)$this->db->pdo->lastInsertId();
    }
    public function upsert(array $record, array $cdn = [], ?int $parent = null): int {
        $provider=(string)($record['id']??'');
        $kind=(string)($record['type']??($parent?'episode':'movie'));
        if (!$provider || !in_array($kind,['movie','series','episode'],true)) throw new \InvalidArgumentException('شناسه یا نوع محتوای Upera معتبر نیست.');
        $owner=(string)($record['owner']??'');
        $blocked=array_map('strval',$this->db->setting('blocked_owners',config()['blocked_owners']));
        if ($owner!=='' && in_array($owner,$blocked,true)) throw new \RuntimeException('صاحب محتوای این اثر مسدود است.');
        $source=$this->db->run('SELECT * FROM sources WHERE provider_id=?',[$provider])->fetch();
        if ($source) $record=array_replace(decode($source['payload']),$record);
        if(in_array((string)($record['owner']??''),$blocked,true))throw new \RuntimeException('صاحب محتوای این اثر مسدود است.');
        $imdb=$kind==='episode'?($record['episode_imdb']??null):($record['imdb']??$record['imdb_id']??null);
        if (!is_string($imdb)||!preg_match('/^tt\d{7,10}$/',$imdb)) $imdb=null;
        $season=$kind==='episode'?(int)($record['season_number']??-1):null;
        $episode=$kind==='episode'?(int)($record['episode_number']??0):null;
        if ($kind==='episode' && (!$parent || $season<0 || $episode<1)) throw new \InvalidArgumentException('برای قسمت سریال، سریال والد و شماره فصل و قسمت لازم است.');
        $identity=$kind==='episode'?'episode:'.$parent.':'.$season.':'.$episode:($imdb?$kind.':'.$imdb:'upera:'.$provider);
        $existing=$source?$this->db->run('SELECT * FROM titles WHERE id=?',[$source['title_id']])->fetch():$this->db->run('SELECT * FROM titles WHERE identity_key=?',[$identity])->fetch();
        if (!$existing && $imdb && $kind!=='episode') $existing=$this->db->run('SELECT * FROM titles WHERE imdb_id=? AND kind=? AND parent_id IS NULL ORDER BY id LIMIT 1',[$imdb,$kind])->fetch();
        $payload=$existing?decode($existing['payload']):[];
        $payload['upera']=array_replace($payload['upera']??[],$record);
        foreach (['poster','backdrop'] as $field) {
            $file=$record[$field]??null;
            $base=$cdn['lg_'.$field]??$cdn[$field]??($field==='poster'?($cdn['cdn_poster']??null):null);
            if ($file && secureUrl((string)$file)) $payload[$field]=(string)$file;
            elseif ($file && $base && secureUrl((string)$base)) $payload[$field]=$base.$file;
        }
        $title=(string)($payload['overrides']['title']??$record['name']??$existing['title']??'');
        if ($title==='') throw new \InvalidArgumentException('عنوان اثر خالی است.');
        $values=[$kind,$imdb??($existing['imdb_id']??null),$parent,$season,$episode,$title,(string)($payload['overrides']['title_fa']??$record['name_fa']??$existing['title_fa']??''),(string)($payload['overrides']['year']??$record['year']??$existing['year']??''),json($payload),gmdate(DATE_ATOM)];
        $this->db->pdo->beginTransaction();
        try {
            if ($existing) { $id=(int)$existing['id']; $this->db->run('UPDATE titles SET kind=?,imdb_id=?,parent_id=?,season_no=?,episode_no=?,title=?,title_fa=?,year=?,payload=?,updated_at=? WHERE id=?',[...$values,$id]); }
            else { $this->db->run('INSERT INTO titles(identity_key,kind,imdb_id,parent_id,season_no,episode_no,title,title_fa,year,payload,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)',[$identity,...$values]); $id=(int)$this->db->pdo->lastInsertId(); }
            $sourceValues=[$id,(string)($record['owner']??''),(int)($record['traffic']??0),json($record)];
            if ($source) $this->db->run('UPDATE sources SET title_id=?,owner=?,traffic=?,payload=? WHERE provider_id=?',[...$sourceValues,$provider]);
            else $this->db->run('INSERT INTO sources(title_id,owner,traffic,payload,provider_id) VALUES(?,?,?,?,?)',[...$sourceValues,$provider]);
            $this->db->pdo->commit(); return $id;
        } catch (\Throwable $e) { $this->db->pdo->rollBack(); throw $e; }
    }
    public function attachOmdb(int $id, array $result): int {
        $row=$this->getRow($id); $id=(int)$row['id']; $p=decode($row['payload']);
        $fields=$result['fields'];
        if (($fields['Type']??null)!==$row['kind']) throw new \RuntimeException('نوع اثر در OMDb با اثر انتخابی مطابقت ندارد.');
        if ($row['imdb_id'] && $fields['imdbID']!==$row['imdb_id']) throw new \RuntimeException('شناسه IMDb مطابقت ندارد.');
        if (!$row['imdb_id']) {
            $norm=static fn(string $s)=>strtolower(preg_replace('/[^\p{L}\p{N}]+/u','',$s));
            if ($norm($fields['Title']??'')!==$norm($row['title']) || substr((string)$fields['Year'],0,4)!==substr($row['year'],0,4)) throw new \RuntimeException('نتیجه OMDb نیازمند بررسی عنوان/سال است؛ IMDb ID را مشخص کنید.');
        }
        if ($row['kind']==='episode' && ((int)($fields['Season']??-1)!==(int)$row['season_no'] || (int)($fields['Episode']??0)!==(int)$row['episode_no'])) throw new \RuntimeException('شماره فصل یا قسمت OMDb مطابقت ندارد.');
        $result['fields']=array_replace($p['omdb']['fields']??[] ,array_filter($result['fields'],static fn($v)=>$v!==null));
        $p['omdb']=$result;
        $this->db->run('UPDATE titles SET imdb_id=?,payload=?,updated_at=? WHERE id=?',[$fields['imdbID'],json($p),gmdate(DATE_ATOM),$id]);
        if ($row['kind']!=='episode') {
            $other=$this->db->run('SELECT id FROM titles WHERE imdb_id=? AND kind=? AND id<>? AND parent_id IS NULL ORDER BY id LIMIT 1',[$fields['imdbID'],$row['kind'],$id])->fetch();
            if ($other) { $target=min($id,(int)$other['id']); $from=max($id,(int)$other['id']); $this->merge($from,$target); return $target; }
        }
        return $id;
    }
    private function merge(int $from,int $target,bool $nested=false): void {
        if(!$nested)$this->db->pdo->beginTransaction();
        try {
            foreach($this->db->run('SELECT * FROM titles WHERE parent_id=?',[$from])->fetchAll() as $child){
                $match=$this->db->run('SELECT id FROM titles WHERE parent_id=? AND season_no=? AND episode_no=?',[$target,$child['season_no'],$child['episode_no']])->fetch();
                if($match)$this->merge((int)$child['id'],(int)$match['id'],true);
                else $this->db->run('UPDATE titles SET parent_id=?,identity_key=? WHERE id=?',[$target,'episode:'.$target.':'.$child['season_no'].':'.$child['episode_no'],$child['id']]);
            }
            $this->db->run('UPDATE sources SET title_id=? WHERE title_id=?',[$target,$from]);
            $this->db->run('UPDATE media SET title_id=? WHERE title_id=?',[$target,$from]);
            $this->db->run('UPDATE title_aliases SET title_id=? WHERE title_id=?',[$target,$from]);
            $this->db->run('INSERT INTO title_aliases(old_id,title_id) VALUES(?,?)',[$from,$target]);
            $this->db->run('DELETE FROM titles WHERE id=?',[$from]);
            if(!$nested)$this->db->pdo->commit();
        }catch(\Throwable $e){if(!$nested)$this->db->pdo->rollBack();throw $e;}
    }
    public function getRow(int $id): array { $alias=$this->db->run('SELECT title_id FROM title_aliases WHERE old_id=?',[$id])->fetch(); if($alias)$id=(int)$alias['title_id']; $r=$this->db->run('SELECT * FROM titles WHERE id=?',[$id])->fetch(); if (!$r) throw new \OutOfBoundsException('اثر پیدا نشد.'); return $r; }
    public function media(int $titleId,array $input): int {
        $titleId=(int)$this->getRow($titleId)['id'];
        $m=MediaParser::parse((string)($input['code']??''));
        $source=(string)($input['source_id']??'manual');
        if ($source!=='manual' && !$this->db->run('SELECT id FROM sources WHERE provider_id=? AND title_id=?',[$source,$titleId])->fetch()) throw new \InvalidArgumentException('منبع به این اثر تعلق ندارد.');
        $access=$input['access_mode']??'free';
        if (!in_array($access,['free','paid'],true)) throw new \InvalidArgumentException('نوع دسترسی معتبر نیست.');
        $urls=[];
        foreach (['stream_url','download_url','purchase_url'] as $key) {
            $value=trim((string)($input[$key]??''));
            if ($value!=='' && !secureUrl($value)) throw new \InvalidArgumentException('لینک‌ها باید نشانی HTTPS معتبر باشند.');
            $urls[$key]=$value===''?null:$value;
        }
        if ($access==='free' && !$urls['stream_url'] && !$urls['download_url']) throw new \InvalidArgumentException('حداقل یک لینک پخش یا دانلود لازم است.');
        if ($access==='paid' && !$urls['purchase_url']) throw new \InvalidArgumentException('لینک خرید تک‌فیلمی لازم است.');
        if ($source!=='manual' && $access==='free') {
            $s=$this->db->run('SELECT traffic FROM sources WHERE provider_id=?',[$source])->fetch();
            if ((int)$s['traffic']!==1) throw new \RuntimeException('محتوای فروشی را نمی‌توان با لینک عمومی رایگان منتشر کرد.');
        }
        // Never merge 1080 with HQ_1080, or a dubbed file with a subtitled file.
        if($source!=='manual' && in_array((string)$this->db->run('SELECT owner FROM sources WHERE provider_id=?',[$source])->fetchColumn(),array_map('strval',$this->db->setting('blocked_owners',config()['blocked_owners'])),true))throw new \RuntimeException('صاحب محتوا مسدود است.');
        $fp=hash('sha256',($source==='manual'?'manual:'.$titleId:$source).'|'.$m['upera_file_id'].'|'.$m['language'].'|'.$m['quality']);
        $old=$this->db->run('SELECT id FROM media WHERE fingerprint=?',[$fp])->fetch();
        $v=[$titleId,$source,$fp,$m['language'],$m['quality'],$urls['stream_url'],$urls['download_url'],$urls['purchase_url'],$access,substr((string)($input['size_label']??''),0,64),gmdate(DATE_ATOM)];
        if ($old) { $this->db->run('UPDATE media SET title_id=?,source_id=?,fingerprint=?,language=?,quality=?,stream_url=?,download_url=?,purchase_url=?,access_mode=?,size_label=?,updated_at=? WHERE id=?',[...$v,$old['id']]); return (int)$old['id']; }
        $this->db->run('INSERT INTO media(title_id,source_id,fingerprint,language,quality,stream_url,download_url,purchase_url,access_mode,size_label,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)',$v); return (int)$this->db->pdo->lastInsertId();
    }
    public function list(string $kind='',string $q='',int $page=1,bool $admin=false): array {
        $page=max(1,$page); $params=[]; $where=$admin?'1=1':'published=1';
        if ($kind!=='') { if (!in_array($kind,['movie','series','episode'],true)) throw new \InvalidArgumentException('نوع محتوا معتبر نیست.'); $where.=' AND kind=?';$params[]=$kind; }
        elseif (!$admin) $where.=" AND kind IN ('movie','series')";
        if ($q!=='') { $where.=' AND (title LIKE ? OR title_fa LIKE ?)'; $params[]='%'.substr($q,0,150).'%'; $params[]='%'.substr($q,0,150).'%'; }
        $total=(int)$this->db->run('SELECT COUNT(*) FROM titles WHERE '.$where,$params)->fetchColumn();
        $rows=$this->db->run('SELECT * FROM titles WHERE '.$where.' ORDER BY id DESC LIMIT 24 OFFSET '.(($page-1)*24),$params)->fetchAll();
        return ['items'=>array_map(fn($r)=>$this->present($r),$rows),'page'=>$page,'last_page'=>max(1,(int)ceil($total/24)),'total'=>$total];
    }
    public function present(array $row): array {
        $p=decode($row['payload']);$u=$p['upera']??[];$o=$p['omdb']['fields']??[];
        $out=['id'=>(int)$row['id'],'kind'=>$row['kind'],'imdb_id'=>$row['imdb_id'],'title'=>$row['title'],'title_fa'=>$row['title_fa'],'year'=>$row['year'],'published'=>(bool)$row['published'],'season'=>$row['season_no'],'episode'=>$row['episode_no'],'poster'=>$p['poster']??$o['Poster']??null,'backdrop'=>$p['backdrop']??null,'plot_fa'=>$u['overview_fa']??null,'plot'=>$o['Plot']??$u['overview']??null,'genre'=>$o['Genre']??$u['genre']??null,'rating'=>$o['imdbRating']??$u['rate']??null,'runtime'=>$o['Runtime']??$u['runtime']??null,'rated'=>$o['Rated']??$u['age']??null,'omdb'=>$o];
        return array_replace($out,$p['overrides']??[]);
    }
    public function edit(int $id,array $input): int {
        $row=$this->getRow($id);$id=(int)$row['id'];$p=decode($row['payload']);$overrides=$p['overrides']??[];
        foreach(['title','title_fa','year','plot','plot_fa','genre','runtime','rated','poster','backdrop']as$key){
            if(!array_key_exists($key,$input))continue;$value=trim((string)$input[$key]);
            if(in_array($key,['poster','backdrop'],true)&&$value!==''&&!secureUrl($value))throw new \InvalidArgumentException('نشانی تصویر باید HTTPS باشد.');
            if(strlen($value)>(in_array($key,['plot','plot_fa'],true)?40000:2000))throw new \InvalidArgumentException('مقدار فیلد طولانی است.');
            if($value==='')unset($overrides[$key]);else $overrides[$key]=$value;
        }
        $p['overrides']=$overrides;
        $this->db->run('UPDATE titles SET title=?,title_fa=?,year=?,payload=?,updated_at=? WHERE id=?',[$overrides['title']??$row['title'],$overrides['title_fa']??$row['title_fa'],$overrides['year']??$row['year'],json($p),gmdate(DATE_ATOM),$id]);
        return $id;
    }
    public function detail(int $id,bool $admin=false): array {
        $row=$this->getRow($id);$id=(int)$row['id'];
        if (!$admin && (!(int)$row['published'] || ($row['parent_id'] && !(int)$this->getRow((int)$row['parent_id'])['published']))) throw new \OutOfBoundsException('اثر پیدا نشد.');
        $out=$this->present($row);
        $media=$this->db->run('SELECT * FROM media WHERE title_id=? ORDER BY id',[$id])->fetchAll();
        $blocked=array_map('strval',$this->db->setting('blocked_owners',config()['blocked_owners']));
        $sources=$this->db->run('SELECT * FROM sources WHERE title_id=?',[$id])->fetchAll();
        $denied=[]; foreach($sources as $s) if(in_array((string)$s['owner'],$blocked,true)) $denied[]=$s['provider_id'];
        $out['groups']=MediaParser::groups(array_map(static function($m)use($admin){
            if (!$admin && $m['access_mode']==='paid') {$m['stream_url']=null;$m['download_url']=null;}
            return array_intersect_key($m,array_flip(['id','language','quality','stream_url','download_url','purchase_url','access_mode','size_label']));
        },array_values(array_filter($media,fn($m)=>$admin||!in_array($m['source_id'],$denied,true)))));
        $children=$this->db->run('SELECT * FROM titles WHERE parent_id=?'.($admin?'':' AND published=1').' ORDER BY season_no,episode_no',[$id])->fetchAll();
        $out['episodes']=array_map(fn($r)=>$this->present($r),$children);
        if ($admin) { $out['sources']=array_map(function($s){$s['payload']=decode($s['payload']);return $s;},$sources);$out['raw']=decode($row['payload']); }
        return $out;
    }
}
