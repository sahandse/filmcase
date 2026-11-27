<?php
declare(strict_types=1);
// Standard project/public document root, or cPanel /home/USER/public_html with
// the private project at /home/USER/filmcase. Never accept a path from a request.
$filmcaseRoot = is_file(dirname(__DIR__).'/filmcase/app/bootstrap.php') ? dirname(__DIR__).'/filmcase' : dirname(__DIR__);
require $filmcaseRoot.'/app/bootstrap.php';
