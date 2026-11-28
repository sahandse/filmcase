<?php
require_once __DIR__.'/_assets.php';
$assetVersion=filmcase_asset_version();
header('Cache-Control: no-store');
?>
<!doctype html>
<html lang="fa" dir="rtl">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
  <meta name="theme-color" content="#101116">
  <title>فیلم کیس | فیلم و سریال</title>
  <meta name="description" content="فیلم کیس؛ تماشای فیلم و سریال، دوبله فارسی و زیرنویس با انتخاب کیفیت پخش و دانلود.">
  <meta name="author" content="Sahand Rezvan">
  <link rel="icon" href="assets/icon.svg" type="image/svg+xml">
  <link rel="preload" href="assets/Vazirmatn.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="assets/app.css?v=<?= $assetVersion ?>">
  <script type="module" src="assets/app.js?v=<?= $assetVersion ?>"></script>
</head>
<body>
  <a class="skip-link" href="#app">رفتن به محتوای اصلی</a>
  <header class="topbar">
    <a class="brand" href="#home" aria-label="فیلم کیس، خانه"><span class="brand-icon">F<span>c</span></span><strong>فیلم کیس<small>FILMCASE</small></strong></a>
    <nav class="desktop-nav" aria-label="منوی اصلی"><a href="#home" data-nav="home">خانه</a><a href="#movies" data-nav="movies">فیلم‌ها</a><a href="#series" data-nav="series">سریال‌ها</a><a href="#saved" data-nav="saved">نشان‌شده‌ها</a></nav>
    <div class="header-tools"><a href="#search" id="header-search" class="icon-button" aria-label="جستجو"></a><button id="theme" class="icon-button" aria-label="تغییر تم"></button><a class="quiet admin-link" href="#admin">مدیریت</a></div>
  </header>
  <div id="admin-chrome"></div>
  <main id="app" tabindex="-1"><div class="loading" role="status">در حال دریافت فیلم‌ها…</div></main>
  <nav id="mobile-nav" class="mobile-nav" aria-label="ناوبری موبایل"></nav>
  <div id="toast" class="toast" role="status" hidden></div>
  <dialog id="player-dialog" aria-label="پخش‌کننده فیلم"><div class="player-toolbar"><strong id="player-title">پخش فیلم</strong><button id="close-player" class="quiet">بستن پخش‌کننده</button></div><video id="player" controls playsinline preload="metadata"></video><p id="player-note">اگر قالب این فایل در مرورگر پشتیبانی نمی‌شود، لینک دانلود را در پخش‌کننده دستگاه باز کن.</p></dialog>
  <dialog id="preview-dialog" class="preview-dialog" aria-labelledby="preview-heading"><div class="player-toolbar"><h2 id="preview-heading">پیش‌نمایش نمایش در وب</h2><button id="close-preview" class="quiet">بستن</button></div><div id="preview-content"></div></dialog>
  <footer><div><a class="brand" href="#home">FILMCASE</a><p>فیلم و سریال، به انتخاب تو.</p></div><div><span>طراحی و توسعه</span><strong dir="ltr">Sahand Rezvan</strong></div><div><span>اطلاعات تکمیلی</span><a href="https://www.omdbapi.com/" target="_blank" rel="noopener">OMDb</a> · <a href="https://creativecommons.org/licenses/by-nc/4.0/" target="_blank" rel="noopener">CC BY-NC 4.0</a></div></footer>
  <noscript><p>برای نمایش فیلم کیس، جاوااسکریپت مرورگر را فعال کنید.</p></noscript>
</body>
</html>
