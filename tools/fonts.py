"""只留網頁用得到的字，把 50 MB 的字型縮成幾百 KB。用法：python tools/fonts.py 標題字型.ttf 手寫字型.ttf"""
import glob, subprocess, sys, pathlib
root = pathlib.Path(__file__).resolve().parent.parent / 'site'
def chars(*pats): return set(''.join(open(f, encoding='utf-8').read() for p in pats for f in glob.glob(str(root / p), recursive=True)))
ui = chars('*.html', 'ui/*.js', 'engine/support.js', 'engine/scan.js', 'engine/license.js') | set(map(chr, range(32, 127)))
hand = chars('demo/*.csv', 'ui/attack.js', 'ui/help.js', 'engine/support.js') | set(map(chr, range(32, 127))) | set('廠商甲乙丙丁單第期月訂金尾款急件')
for src, out, cs, extra in ((sys.argv[1], 'head.woff2', ui, ['--variations']), (sys.argv[2], 'hand.woff2', hand, [])):
    if extra:
        subprocess.run(['fonttools', 'varLib.instancer', src, 'wght=800', '-o', '/tmp/inst.ttf'], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); src = '/tmp/inst.ttf'
    pathlib.Path('/tmp/c.txt').write_text(''.join(sorted(cs)), encoding='utf-8')
    subprocess.run(['pyftsubset', src, '--text-file=/tmp/c.txt', '--flavor=woff2', '--layout-features=kern,liga', f'--output-file={root}/fonts/{out}'], check=True)
    print(out, len(cs), (root / 'fonts' / out).stat().st_size // 1024, 'KB')
