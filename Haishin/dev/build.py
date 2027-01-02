"""編集用のHTML・CSS・JSから単体配布用HTMLを生成する。外部パッケージ不要。

- <script src="js/xxx.js"> はそのファイルを埋め込む（先頭の説明コメントは除く）。
- <script src="js/dir/"> はフォルダ内の .js をファイル名順につなげて埋め込む。
  data-wrap="iife" があれば (()=>{ 'use strict'; ... })(); で包む（映像側は一つの関数の中で変数を共有するため）。
"""
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parent
SOURCE = ROOT / 'source'

HEADER = re.compile(r"^((?:'use strict';\s*)?)/\*.*?\*/\s*", re.S)

def read_one(p):
    """各ファイル先頭の説明コメントは編集用。配布用HTMLには入れない。"""
    return HEADER.sub(r'\1', p.read_text(encoding='utf-8'), count=1)

# 分けたページ。index.html は全部入り（これまでどおり）。
# obs.html：配信（OBS）用。収録（動画・テイク）・AI観客席・ボイス録りを外す。
# rec.html：収録（動画・音声）用。歌枠ノート・歌枠管理シート・伴奏・掛け合い・AI観客席・ボイス録りを外す。
# 外したファイルのうち、ほかのファイルから呼ばれる関数・値だけ、何もしない代わり（stub）を置く。
# 保存データを点検する関数（sanitize から呼ぶもの）は外さない（外すと、そのページで保存したときにデータが消えるため）。
NOOP = lambda names: '\n'.join('function %s(){}' % n for n in names)
# 3d.html だけに入れるファイル（ほかのページでは外す）。3D の立ち絵（VRM）
ONLY_3D = ['js/visual/31-vrm.js']
# sys.html だけに入れるファイル。システムだけ（立ち絵なし）の設定と、OBS へ透過で送る仕組み
ONLY_SYS = ['js/visual/64-syslink.js']
# 3d.html の <head> に足すもの。three.js と three-vrm は Haishin/vendor/ の写しを読む（ページと同じ場所から）
HEAD_3D = '''<script type="importmap">{"imports":{"three":"./vendor/three/three.module.js","three/addons/":"./vendor/three/addons/","@pixiv/three-vrm":"./vendor/three-vrm/three-vrm.module.min.js","@pixiv/three-vrm-animation":"./vendor/three-vrm-animation/three-vrm-animation.module.min.js"}}</script>'''
TARGETS = {
    'index.html': None,
    'obs.html': {
        'exclude': ['js/audio/06-takes.js', 'js/visual/15-audience.js', 'js/visual/16-voicerec.js',
                    'js/visual/61-capture.js', 'js/visual/61v-webcodecs.js', 'js/visual/61w-mp4.js',
                    'js/visual/62-videos.js'],
        'stub_audio': 'async function loadTakes(){return []}\nasync function renderTakes(){}',
        'stub_visual': NOOP(['audClear', 'audEvent', 'audShow', 'drawAudience', 'renderAud', 'renderVoiceRec', 'renderStoredVideos']) + '\nconst audOn=[];',
    },
    'rec.html': {
        'exclude': ['js/visual/10-karaoke.js', 'js/visual/11-songbook.js', 'js/visual/11g-songdest.js', 'js/visual/19-sheet.js',
                    'js/visual/19s-sheet-edit.js', 'js/visual/19t-set-sync.js', 'js/visual/15-audience.js', 'js/visual/16-voicerec.js',
                    'js/visual/23-kakeai.js'],
        'stub_audio': '',
        'stub_visual': NOOP(['audClear', 'audEvent', 'audShow', 'drawAudience', 'renderAud', 'renderVoiceRec',
                             'renderKara', 'drawSetlist', 'renderSongs', 'sing', 'renderKk']) + '\nconst audOn=[];',
    },
    # sys.html：システムだけ（0.13.16）。obs.html と同じものを外し、立ち絵を描かない。背景は緑・青・透過
    'sys.html': {
        'exclude': ['js/audio/06-takes.js', 'js/visual/15-audience.js', 'js/visual/16-voicerec.js',
                    'js/visual/61-capture.js', 'js/visual/61v-webcodecs.js', 'js/visual/61w-mp4.js',
                    'js/visual/62-videos.js'],
        'stub_audio': 'async function loadTakes(){return []}\nasync function renderTakes(){}',
        'stub_visual': NOOP(['audClear', 'audEvent', 'audShow', 'drawAudience', 'renderAud', 'renderVoiceRec', 'renderStoredVideos']) + '\nconst audOn=[];',
        'sys': True,
    },
    # 3d.html：index.html と同じ全部入りに、3D の立ち絵（VRM）を足したもの。配信・収録の両方に使う
    '3d.html': {'exclude': [], 'stub_audio': '', 'stub_visual': '', 'only3d': True},
}

def strip_js(code):
    """JavaScript の説明コメントと、行の頭の字下げを除く（名前や書き方は変えない）。説明は source/ に残る。
    文字列・テンプレート・正規表現の中には触らない。正しく除けたかは tests/checks.cjs が、除く前後の字句を比べて確かめる。"""
    out, i, n = [], 0, len(code)
    stack = []          # テンプレートの ${ } の入れ子
    last = ''           # 直前の意味のある字句（/ が割り算か正規表現かを見分ける）
    KEY = {'return', 'typeof', 'case', 'in', 'of', 'delete', 'void', 'throw', 'new', 'else', 'do', 'await', 'yield', 'instanceof'}
    def tpl(i):
        while i < n:
            if code[i] == '\\': i += 2; continue
            if code[i] == '`': return i + 1, False
            if code[i] == '$' and code[i + 1:i + 2] == '{': return i + 2, True
            i += 1
        raise ValueError('テンプレートが閉じていません')
    while i < n:
        c = code[i]
        if c == '/' and code[i + 1:i + 2] == '/':
            while i < n and code[i] != '\n': i += 1
            while out and out[-1] in ' \t': out.pop()
            continue
        if c == '/' and code[i + 1:i + 2] == '*':
            e = code.index('*/', i) + 2
            out.append('\n' if '\n' in code[i:e] else ' ')
            i = e; continue
        if c in '\'"':
            e = i + 1
            while code[e] != c: e += 2 if code[e] == '\\' else 1
            out.append(code[i:e + 1]); i = e + 1; last = 'x'; continue
        if c == '`':
            e, hole = tpl(i + 1); out.append(code[i:e]); i = e
            if hole: stack.append(0); last = '{'
            else: last = 'x'
            continue
        if c == '/' and (last in KEY or last == '' or last[-1] in '(,=:[!&|?{};+-*%<>~^'):
            e, cls = i + 1, False
            while True:
                if code[e] == '\\': e += 2; continue
                if code[e] == '[': cls = True
                elif code[e] == ']': cls = False
                elif code[e] == '/' and not cls: break
                e += 1
            e += 1
            while e < n and code[e].isalpha(): e += 1
            out.append(code[i:e]); i = e; last = 'x'; continue
        if c == '\n':
            out.append('\n'); i += 1
            while i < n and code[i] in ' \t': i += 1
            continue
        if c.isalnum() or c in '_$':
            e = i + 1
            while e < n and (code[e].isalnum() or code[e] in '_$'): e += 1
            out.append(code[i:e]); last = code[i:e]; i = e; continue
        if stack:
            if c == '{': stack[-1] += 1
            elif c == '}':
                if stack[-1] == 0:
                    stack.pop(); e, hole = tpl(i + 1); out.append(code[i:e]); i = e
                    if hole: stack.append(0); last = '{'
                    else: last = 'x'
                    continue
                stack[-1] -= 1
        out.append(c); i += 1
        if not c.isspace(): last = c
    return re.sub(r'[ \t]+\n', '\n', re.sub(r'\n(?:[ \t]*\n)+', '\n', ''.join(out))) if '`' not in code else tidy(''.join(out))

def tidy(code):
    """空いた行を詰める。テンプレートの中の空行は残したいので、外側だけを見る（` の数で見分ける）。"""
    out, inside = [], False
    for line in code.split('\n'):
        if inside or line.strip(): out.append(line if inside else line.rstrip() if line.count('`') % 2 == 0 else line)
        if len(re.findall(r'(?<!\\)`', line)) % 2: inside = not inside
    return '\n'.join(out)

def strip_css(code):
    return re.sub(r'\n\s*\n+', '\n', re.sub(r'(?m)^[ \t]+', '', re.sub(r'/\*.*?\*/', '', code, flags=re.S)))

def cut_html(text, t):
    """そのページでは決して出ないかたまり（3D だけの設定・AI観客席・ボイス録り）を、HTML から除く。"""
    def drop(text, pos):
        a = text.rindex('<', 0, pos); tag = re.match(r'<(\w+)', text[a:]).group(1); d = 0
        for m in re.finditer(r'<(/?)%s\b[^>]*>' % tag, text[a:]):
            d += -1 if m.group(1) else 1
            if d == 0: return text[:a] + text[a + m.end():].lstrip('\n')
        raise ValueError('閉じていない: ' + text[a:a + 80])
    marks = [] if t == '3d' else ['id="vrmPanel"']
    if t in ('obs', 'rec', 'sys'): marks.append('data-pg="aud"')
    for k in marks: text = drop(text, text.index(k))
    return text

def read_js(rel, target=None):
    p = SOURCE / rel
    if rel.endswith('/'):
        ex = set(target['exclude']) if target else set()
        if not (target and target.get('only3d')):
            ex |= set(ONLY_3D)
        if not (target and target.get('sys')):
            ex |= set(ONLY_SYS)
        files = [x for x in sorted(p.iterdir()) if x.suffix == '.js' and (rel + x.name) not in ex]
        code = '\n'.join(read_one(x) for x in files)
        if target:
            code += '\n' + (target['stub_audio'] if 'audio' in rel else target['stub_visual'])
        return code
    return read_one(p)

def build_one(name, target):
    text = cut_html((SOURCE / 'index.html').read_text(encoding='utf-8'), name.split('.')[0])
    def script(m):
        code = read_js(m.group(1), target)
        if m.group(2):
            code = "(()=>{\n'use strict';\n" + code + "\n})();"
        if re.search(r'</script', code, re.I):
            raise ValueError('スクリプト終端のエスケープが必要: ' + m.group(1))
        return '<script>\n' + strip_js(code) + '\n</script>'
    def css(m):
        return '<style>\n' + strip_css((SOURCE / m.group(1)).read_text(encoding='utf-8')) + '\n</style>'
    text = re.sub(r'<script src="([^"]+)"( data-wrap="iife")?></script>', script, text)
    text = re.sub(r'<link rel="stylesheet" href="([^"]+)">', css, text)
    if target:
        t = name.split('.')[0]
        # sys.html は、配信（OBS）のページとして動かし（obs の決まりをそのまま使う）、OTONOHA_BUILD_SYS で立ち絵を外す
        bt = 'obs' if target.get('sys') else t
        text = text.replace('<script>\n', '<script>\nconst OTONOHA_BUILD_TARGET=%r;\n' % bt + ('const OTONOHA_BUILD_SYS=true;\n' if target.get('sys') else ''), 1)
        title = {'obs': '配信（OBS）', 'rec': '収録', '3d': '3D（VRM）', 'sys': '配信（システムだけ）'}[t]
        if target.get('only3d'):
            text = text.replace('</head>', HEAD_3D + '\n</head>', 1)
        text = re.sub(r'<title>([^<]*)</title>', lambda m: '<title>%s｜%s</title>' % (m.group(1), title), text, count=1)
    (ROOT / name).write_text(text, encoding='utf-8')
    print('%s を生成しました（%.2f MB）。' % (name, len(text.encode('utf-8')) / 1048576))

def build():
    for name, target in TARGETS.items():
        build_one(name, target)
    # 秋・冬の演出の絵は、選んだときだけ読み込むので、index.html の隣に別のファイルとして置く
    for name in ('autumn-art.json', 'font-samples.png', 'otonoha-sheet.gs'):
        (ROOT / name).write_bytes((SOURCE / name).read_bytes())
    # OBS のブラウザソースで開く、受け取りのページ（sys.html から透過で送った映像を映す）。組み立てずにそのまま置く
    (ROOT / 'sysview.html').write_bytes((SOURCE / 'sysview.html').read_bytes())

if __name__ == '__main__':
    build()
