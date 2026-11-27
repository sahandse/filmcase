<?php
declare(strict_types=1);
namespace Filmcase;

/** Shared, server-side filters for the public catalog and the content desk. */
final class Browse {
    public function __construct(private Catalog $catalog) {}
    private function field(string $path): string {
        $sql="JSON_EXTRACT(t.payload, '$.".$path."')";
        if ($this->catalog->db->pdo->getAttribute(\PDO::ATTR_DRIVER_NAME)==='mysql') $sql='JSON_UNQUOTE('.$sql.')';
        return "NULLIF(NULLIF($sql, 'null'), '')";
    }
    private function value(string $field,string $omdb,string $upera): string {
        return 'COALESCE('.$this->field('overrides.'.$field).','.$this->field('omdb.fields.'.$omdb).','.$this->field('upera.'.$upera).", '')";
    }
    private function mediaCondition(array &$params,array $options,bool $admin): string {
        $where=['(m.title_id=t.id OR m.title_id IN (SELECT child.id FROM titles child WHERE child.parent_id=t.id'.($admin?'':' AND child.published=1').'))'];
        if (!$admin) {
            $blocked=array_map('strval',$this->catalog->db->setting('blocked_owners',config()['blocked_owners']));
            if ($blocked) { $where[]='NOT EXISTS (SELECT 1 FROM sources blocked WHERE blocked.provider_id=m.source_id AND blocked.owner IN ('.implode(',',array_fill(0,count($blocked),'?')).'))';array_push($params,...$blocked); }
        }
        if (in_array($options['language']??'',['dubbed','subtitled'],true)) { $where[]='m.language=?';$params[]=$options['language']; }
        if (in_array($options['access']??'',['free','paid'],true)) { $where[]='m.access_mode=?';$params[]=$options['access']; }
        return 'EXISTS (SELECT 1 FROM media m WHERE '.implode(' AND ',$where).')';
    }
    public function listing(string $kind,string $query,int $page,bool $admin,array $options=[]): array {
        $db=$this->catalog->db;$params=[];$where=[$admin?'1=1':"t.published=1 AND (t.parent_id IS NULL OR EXISTS (SELECT 1 FROM titles parent WHERE parent.id=t.parent_id AND parent.published=1))"];
        if ($kind!=='') { if(!in_array($kind,['movie','series','episode'],true))throw new \InvalidArgumentException('نوع محتوا معتبر نیست.');$where[]='t.kind=?';$params[]=$kind; }
        elseif (!$admin || empty($options['include_episodes'])) $where[]="t.kind IN ('movie','series')";
        $query=trim($query);
        if($query!=='') { $where[]='(t.title LIKE ? OR t.title_fa LIKE ? OR t.imdb_id LIKE ? OR '.$this->value('actors','Actors','actors').' LIKE ? OR '.$this->value('director','Director','director').' LIKE ?)';$q='%'.substr($query,0,150).'%';array_push($params,$q,$q,$q,$q,$q); }
        foreach(['genre'=>['Genre','genre'],'country'=>['Country','country']]as$key=>$fields){
            if(!empty($options[$key])){$where[]=$this->value($key,...$fields).' LIKE ?';$params[]='%'.substr((string)$options[$key],0,80).'%';}
        }
        if(!empty($options['year'])) {if(!preg_match('/^\d{4}$/',(string)$options['year']))throw new \InvalidArgumentException('سال معتبر نیست.');$where[]='t.year LIKE ?';$params[]=$options['year'].'%';}
        if(!empty($options['exclude'])){$where[]='t.id<>?';$params[]=(int)$options['exclude'];}
        if(!empty($options['language'])||!empty($options['access']))$where[]=$this->mediaCondition($params,$options,$admin);
        if($admin){
            $status=$options['status']??'';
            if($status==='published')$where[]='t.published=1';
            if($status==='draft')$where[]='t.published=0';
            if($status==='incomplete')$where[]='NOT '.$this->mediaCondition($params,[],true);
        }
        $condition=implode(' AND ',$where);$page=max(1,min(10000,$page));$limit=max(1,min(48,(int)($options['limit']??24)));
        $total=(int)$db->run('SELECT COUNT(*) FROM titles t WHERE '.$condition,$params)->fetchColumn();
        $rating=$this->value('rating','imdbRating','rate');
        $order=match($options['sort']??'latest'){'rating'=>"CAST($rating AS DECIMAL(5,2)) DESC,t.id DESC",'year'=>'t.year DESC,t.id DESC','updated'=>'t.updated_at DESC,t.id DESC',default=>'t.id DESC'};
        $rows=$db->run('SELECT t.* FROM titles t WHERE '.$condition.' ORDER BY '.$order.' LIMIT '.$limit.' OFFSET '.(($page-1)*$limit),$params)->fetchAll();
        $items=array_map(fn($r)=>$this->catalog->present($r),$rows);
        $summaries=$this->summaries(array_column($items,'id'),$admin);
        foreach($items as &$item)$item['availability']=$summaries[$item['id']]??['dubbed'=>false,'subtitled'=>false,'free'=>false,'paid'=>false,'versions'=>0];
        return ['items'=>$items,'page'=>$page,'last_page'=>max(1,(int)ceil($total/$limit)),'total'=>$total];
    }
    public function summaries(array $ids,bool $admin=false): array {
        if(!$ids)return [];$params=$ids;$out=[];
        $visibility=$admin?'':' AND visible.published=1 AND (visible.parent_id IS NULL OR EXISTS (SELECT 1 FROM titles parent WHERE parent.id=visible.parent_id AND parent.published=1))';
        $sql='SELECT m.language,m.access_mode,COALESCE(visible.parent_id,visible.id) AS root_id,m.title_id,s.owner FROM media m JOIN titles visible ON visible.id=m.title_id LEFT JOIN sources s ON s.provider_id=m.source_id WHERE (m.title_id IN ('.implode(',',array_fill(0,count($ids),'?')).') OR visible.parent_id IN ('.implode(',',array_fill(0,count($ids),'?')).'))'.$visibility;
        array_push($params,...$ids);$blocked=array_map('strval',$this->catalog->db->setting('blocked_owners',config()['blocked_owners']));
        foreach($this->catalog->db->run($sql,$params)->fetchAll()as$r){
            if(!$admin&&$r['owner']!==null&&in_array((string)$r['owner'],$blocked,true))continue;
            foreach(array_unique([(int)$r['root_id'],(int)$r['title_id']])as$id){if(!in_array($id,$ids,true))continue;
                $out[$id]??=['dubbed'=>false,'subtitled'=>false,'free'=>false,'paid'=>false,'versions'=>0];
                $out[$id][$r['language']]=true;$out[$id][$r['access_mode']]=true;$out[$id]['versions']++;
            }
        }return $out;
    }
    public function dashboard(): array {
        $db=$this->catalog->db;$p=[];$available=$this->mediaCondition($p,[],true);
        return ['published'=>(int)$db->run("SELECT COUNT(*) FROM titles t WHERE t.parent_id IS NULL AND t.published=1")->fetchColumn(),'draft'=>(int)$db->run("SELECT COUNT(*) FROM titles t WHERE t.parent_id IS NULL AND t.published=0")->fetchColumn(),'incomplete'=>(int)$db->run('SELECT COUNT(*) FROM titles t WHERE t.parent_id IS NULL AND NOT '.$available,$p)->fetchColumn(),'errors'=>(int)$db->run("SELECT COUNT(*) FROM sync_runs WHERE status='error'")->fetchColumn()];
    }
    public function facets(): array {
        $db=$this->catalog->db;$genre=$this->value('genre','Genre','genre');$country=$this->value('country','Country','country');
        $rows=$db->run("SELECT DISTINCT $genre AS genre,$country AS country,SUBSTR(t.year,1,4) AS year FROM titles t WHERE t.published=1 AND t.parent_id IS NULL")->fetchAll();
        $out=['genre'=>[],'country'=>[],'year'=>[]];
        foreach($rows as$r){foreach(['genre','country']as$key)foreach(explode(',',(string)$r[$key])as$v){$v=trim($v);if($v!==''&&$v!=='N/A')$out[$key][$v]=$v;}if(preg_match('/^\d{4}$/',(string)$r['year']))$out['year'][$r['year']]=$r['year'];}
        foreach($out as$key=>&$values){$values=array_values($values);$key==='year'?rsort($values):sort($values);}return $out;
    }
}
