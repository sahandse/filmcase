<?php
return [
    // Use a long random token for the one-time web installer; remove after installing.
    'setup_token' => '',
    'app_url' => 'https://filmcase.ir',
    // Keep config.local.php, app/ and storage/ OUTSIDE public_html.
    'dsn' => 'mysql:host=localhost;dbname=CPANEL_filmcase;charset=utf8mb4',
    'db_user' => 'CPANEL_filmcase',
    'db_password' => '',
    'omdb_key' => '',
    'upera_ref' => '',
    'upera_token' => '',
    'blocked_owners' => [],
];
