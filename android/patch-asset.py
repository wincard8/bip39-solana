# Composes the APK's bundled page: compiled standalone page + mobile QR shim.
import io, os, hashlib

here = os.path.dirname(os.path.abspath(__file__))
src = os.path.join(here, '..', 'bip39-standalone.html')
shim = os.path.join(here, 'qr-touch-shim.js')
dst = os.path.join(here, 'assets', 'bip39-standalone.html')

with io.open(src, 'r', encoding='utf-8', newline='') as f:
    html = f.read()
with io.open(shim, 'r', encoding='utf-8', newline='') as f:
    js = f.read()

marker = 'id="bip39-apk-qr-touch-shim"'
if marker not in html:
    idx = html.rfind('</body>')
    if idx < 0:
        raise SystemExit('no </body> in page')
    block = '<script ' + marker + '>\n' + js + '\n</script>\n'
    html = html[:idx] + block + html[idx:]

os.makedirs(os.path.dirname(dst), exist_ok=True)
with io.open(dst, 'w', encoding='utf-8', newline='') as f:
    f.write(html)

print('asset written:', len(html), 'chars, sha256', hashlib.sha256(html.encode('utf-8')).hexdigest()[:16])
