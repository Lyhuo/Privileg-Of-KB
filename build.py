"""Joins src/ into public/index.html. Run: python3 build.py   (add --test for the test copy)"""
import sys
test='--test' in sys.argv
r=lambda f:open('src/'+f,encoding='utf-8').read()
js='\n'.join(r(f) for f in ['js1_core.js','js1b_cloud.js','js2_shell.js','js3_programs.js','js4_pages.js','js5_sync.js','js6_init.js'])
CDN='https://cdnjs.cloudflare.com/ajax/libs/'; FB='https://www.gstatic.com/firebasejs/10.14.1/'
libs=('<script src="../test/stubs.js"></script>' if test else
 f'<script src="{CDN}xlsx/0.18.5/xlsx.full.min.js"></script>\n<script src="{CDN}Chart.js/4.4.1/chart.umd.js"></script>\n<script src="{CDN}jszip/3.10.1/jszip.min.js"></script>\n'
 f'<script src="{FB}firebase-app-compat.js"></script>\n<script src="{FB}firebase-auth-compat.js"></script>\n<script src="{FB}firebase-firestore-compat.js"></script>')
html=f'''<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="robots" content="noindex,nofollow">
<title>KBC Coupon Hub</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@600;700;800&family=IBM+Plex+Mono:wght@400;500;600&family=Noto+Sans+Khmer:wght@400;600&display=swap" rel="stylesheet">
<style>
{r('style.css')}
</style>
</head>
<body>
{r('body.html')}
<script src="firebase-config.js"></script>
{libs}
<script>
{js}
</script>
</body>
</html>'''
out='../test/test.html' if test else 'public/index.html'
open(out,'w',encoding='utf-8').write(html); print(out,len(html))
