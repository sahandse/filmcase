<?php
declare(strict_types=1);
namespace Filmcase;
final class Omdb {
    public const FIELDS = ['Title','Year','Rated','Released','Runtime','Genre','Director','Writer','Actors','Plot','Language','Country','Awards','Poster','Ratings','Metascore','imdbRating','imdbVotes','imdbID','Type','DVD','BoxOffice','Production','Website','totalSeasons','Season','Episode','seriesID','Response'];
    public function __construct(private Database $db, private Http $http) {}
    public function lookup(array $query): array {
        $key = $this->db->setting('omdb_key', config()['omdb_key']);
        if (!$key) throw new \RuntimeException('کلید OMDb در تنظیمات وارد نشده است.');
        $query = array_intersect_key($query, array_flip(['i','t','type','y','Season','Episode']));
        if (empty($query['i']) && empty($query['t'])) throw new \InvalidArgumentException('IMDb ID یا نام اثر لازم است.');
        $r = $this->db->cached('omdb:'.hash('sha256',json($query)),86400,fn()=>$this->http->request('https://www.omdbapi.com/','GET',$query+['apikey'=>$key,'plot'=>'full','r'=>'json']));
        if (($r['Response']??'False') !== 'True') throw new \RuntimeException('OMDb: ' . ($r['Error']??'اطلاعات یافت نشد.'));
        return self::normalize($r);
    }
    public static function normalize(array $raw): array {
        $clean = static function(mixed $value) use (&$clean): mixed {
            if (is_array($value)) return array_map($clean,$value);
            return $value === 'N/A' || $value === '' ? null : $value;
        };
        // Preserve unknown/new fields as well as every documented field; keep raw provider data.
        return ['fields'=>array_replace(array_fill_keys(self::FIELDS,null),$clean($raw)), 'raw'=>$raw, 'fetched_at'=>gmdate(DATE_ATOM)];
    }
}
