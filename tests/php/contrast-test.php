<?php
/**
 * Button text colour picks the more readable of light gold and ink.
 * Usage: php tests/php/contrast-test.php   (exit 1 on failure)
 */
define('ABSPATH', __DIR__ . '/');
require __DIR__ . '/../../includes/class-settings.php';

function lum($hex)
{
    $hex = ltrim($hex, '#');
    $l = 0;
    $w = array(0.2126, 0.7152, 0.0722);
    for ($i = 0; $i < 3; $i++) {
        $c = hexdec(substr($hex, $i * 2, 2)) / 255;
        $c = $c <= 0.03928 ? $c / 12.92 : pow(($c + 0.055) / 1.055, 2.4);
        $l += $w[$i] * $c;
    }
    return $l;
}
function ratio($a, $b)
{
    $x = lum($a);
    $y = lum($b);
    return (max($x, $y) + 0.05) / (min($x, $y) + 0.05);
}

$m = new ReflectionMethod('Altegena_Settings', 'contrast_text');
if (PHP_VERSION_ID < 80100) {
    $m->setAccessible(true);
}
$fail = 0;
$cases = array('#1F1B16' => '#F3E3BE', '#d4af37' => '#1F1B16', '#25D366' => '#1F1B16', '#888888' => '#1F1B16', '#b08d57' => '#1F1B16', '#FFFFFF' => '#1F1B16', '#000000' => '#F3E3BE', '#7a1f2b' => '#F3E3BE');
foreach ($cases as $bg => $want) {
    $got = $m->invoke(null, $bg);
    $best = ratio($bg, '#F3E3BE') >= ratio($bg, '#1F1B16') ? '#F3E3BE' : '#1F1B16';
    $ok = strcasecmp($got, $want) === 0 && strcasecmp($got, $best) === 0;
    if (!$ok) {
        $fail++;
    }
    printf("%s %s -> %s (want %s, contrast %.2f)\n", $ok ? 'PASS' : 'FAIL', $bg, $got, $want, ratio($bg, $got));
}
echo $fail ? "DONE fail=$fail\n" : "DONE fail=0\n";
exit($fail ? 1 : 0);
