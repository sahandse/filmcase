<?php
declare(strict_types=1);
namespace Filmcase;
final class Upera {
    private const BASE = 'https://seeko.film/api/v1/';
    public function __construct(private Database $db, private Http $http) {}
    private function call(string $path, string $method, array $params): array {
        $r=$this->http->request(self::BASE.$path,$method,$params);
        if (($r['status']??'') !== 'success') throw new \RuntimeException('Upera: ' . ($r['message']??'پاسخ ناموفق'));
        if (!is_array($r['data']??null)) throw new \RuntimeException('ساختار پاسخ Upera تغییر کرده است.');
        return $r['data'];
    }
    public function listing(string $kind, int $page, int $traffic): array {
        if (!in_array($kind,['movie','series'],true) || $page<1 || !in_array($traffic,[0,1],true)) throw new \InvalidArgumentException('پارامتر واردسازی معتبر نیست.');
        return $this->call('ghost/get/'.($kind==='movie'?'movies':'series').'/sort','POST',['trending'=>1,'genre'=>'all','free'=>$traffic===1?1:0,'country'=>0,'persian'=>0,'affiliate'=>1,'traffic'=>$traffic,'page'=>$page]);
    }
    public function byImdb(string $imdb,int $traffic): array {
        if(!preg_match('/^tt\d{7,10}$/',$imdb)||!in_array($traffic,[0,1],true))throw new \InvalidArgumentException('شناسه IMDb یا نوع دسترسی معتبر نیست.');
        return $this->call('get/getAllTitles','GET',['imdb'=>$imdb,'traffic'=>$traffic,'sort_by'=>'updated_at']);
    }
    public static function records(array $data,string $key): array {
        if(!array_key_exists($key,$data))throw new \RuntimeException('ساختار فهرست Upera تغییر کرده است.');
        $records=$data[$key];if($records===null)return [];
        if(is_array($records)&&array_key_exists('data',$records))$records=$records['data'];
        if(!is_array($records)||!array_is_list($records))throw new \RuntimeException('ساختار داده‌های Upera قابل تشخیص نیست.');
        return $records;
    }
    public function details(string $kind, string $id): array {
        if (!in_array($kind,['movie','series'],true)) throw new \InvalidArgumentException('نوع اثر معتبر نیست.');
        return $this->call('ghost/get/'.$kind.'/'.rawurlencode($id),'GET',['affiliate'=>1]);
    }
    public function changes(int $hours, int $traffic): array { return $this->call('get/getNewTitles','GET',['sort_by'=>'updated_at','traffic'=>$traffic,'limitbyhour'=>max(1,min(168,$hours))]); }
    public function qualities(string $kind, string $id): array { return $this->call('ghost/get/cart','POST',['id'=>$id,'type'=>$kind]); }
    public function affiliate(string $kind, string $id): array {
        $ref=$this->db->setting('upera_ref',config()['upera_ref']);
        if (!$ref) throw new \RuntimeException('شناسه همکاری Upera وارد نشده است.');
        return $this->call('ghost/get/getaffiliatelinks','POST',['id'=>$id,'type'=>$kind,'traffic'=>1,'ref'=>$ref,'token'=>$this->db->setting('upera_token',config()['upera_token'])]);
    }
    // Provider purchase responses require contract-account validation before enabling checkout.
    // These calls are not public routes, and a browser callback never grants content access.
    public function paymentUrl(array $cart, string $mobile, string $callback, string $paymentId): array {
        $token=$this->db->setting('upera_token',config()['upera_token']);
        $ref=$this->db->setting('upera_ref',config()['upera_ref']);
        if (!$token || !$ref || !secureUrl($callback)) throw new \RuntimeException('قرارداد تک‌فروشی Upera و callback امن لازم است.');
        return $this->call('ghost/get/buy','POST',['cart'=>$cart,'mobile'=>$mobile,'callback_url'=>$callback,'payment_method'=>'saman','refid'=>$ref,'token'=>$token,'payment_id'=>$paymentId]);
    }
    public function verifyPayment(string $paymentId,string $refNum): array { return $this->call('ghost/upera_callback','POST',['payment_id'=>$paymentId,'ref_num'=>$refNum,'check_it_again'=>0,'token'=>$this->db->setting('upera_token',config()['upera_token'])]); }
}
