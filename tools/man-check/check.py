"""辞書（commands/）のオプションを、man のページと照らし合わせる。

1. 辞書にあるオプションが man にあるか、値を取るかどうかが同じかを調べる
2. man にあるオプションの名前だけの一覧（option-names.js）を作る。説明のないオプションを、
   「マニュアルにはあるが説明がまだない」と「マニュアルにない」に分けて示すために使う。man の文章は入れない

使い方（Ubuntu 24.04。mandoc と bash が要る）
    mkdir debs man && cd debs && apt-get download $(cat …/tools/man-check/packages.txt)
    for d in *.deb; do dpkg -x "$d" ../man/; done
    python3 tools/man-check/check.py ../man [--write] [--compare コマンド …]
--compare を付けると、辞書の説明と man の説明の始まりを並べて出す（意味を目で確かめるため）
"""
import glob
import gzip
import json
import os
import re
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))


def man_text(root, name):
    for sec in ('1', '8', '5'):
        # passwd.1.gz と passwd.1ssl.gz のように、同じ名前で別のものがある
        for path in sorted(glob.glob(f'{root}/usr/share/man/man{sec}/{glob.escape(name)}.{sec}*.gz'), key=len):
            raw = gzip.open(path).read()
            link = re.match(rb'\s*(?:\.\\".*\n)*\.so\s+(?:man\d/)?(\S+?)\.\d', raw)
            if link and link.group(1).decode() != name:
                return man_text(root, link.group(1).decode())
            out = subprocess.run(['mandoc', '-T', 'utf8', '-O', 'width=990'], input=raw, capture_output=True).stdout.decode('utf8', 'replace')
            out = re.sub('.\b', '', out)
            out = out.replace('\xa0', ' ')
            for c in '\u2010\u2011\u2012\u2013\u2212':
                out = out.replace(c, '-')
            return out
    return None


TAG = re.compile(r'(--?[A-Za-z0-9#?@][\w.#+-]*|--\[no-\][\w-]+|-[#?@!]|\+[dDf])')


# 「-a, --all」のほかに「-k --keep」「-p | --patch」「-x or --yy」と並べる書き方がある
NEXT = re.compile(r'\s*(?:,|\||/)\s*(?=-)|\s+or\s+(?=-)|\s+(?=-)')
VALUE = re.compile(r' (<[^>]*>\S*|\[[^\]]*\]\S*|\{[^}]*\}|(?!or\b|/ |\(|\.\.\.|[A-Z][a-z]+(?:\s|$))[^\s,|\[-][^\s,]*(?: [A-Z][^\s,]*)*)(?=\s*(?:,|\||$)|\s+-|\s+or\s|\s+\[)')


def tags(line):
    """行の先頭に並ぶオプションの名前と、値の有無を返す。('', '=', '?')"""
    s = re.sub(r'^(?:\[[^\]]*\] ?)+', '', line.strip())
    s = re.sub(r'^[○•*] +', '', s)
    s = re.split(r'\s{2,}(?!-)', s, maxsplit=1)[0].rstrip(':')
    found = []
    while s:
        m = TAG.match(s)
        if not m:
            break
        name = m.group(1)
        s = s[m.end():]
        kind = ''
        if re.match(r'(?:\[=?(?:true|false)\]|=true\|false)', s):
            s = re.sub(r'^(?:\[=?(?:true|false)\]|=true\|false)', '', s)
        elif re.match(r'\[(?:=|<|[A-Za-z])', s):
            kind = '?'
            s = s[s.index(']') + 1:] if ']' in s else ''
        elif s.startswith('='):
            kind = '='
            s = re.sub(r'^=(?:"[^"]*"|\[[^\]]*\]\S*|\{[^}]*\}|<[^>]*>|[^\s,]*)', '', s)
        elif re.match(r'[<{]', s):
            kind = '='
            s = re.sub(r'^(?:<[^>]*>|\{[^}]*\})', '', s)
        else:
            m2 = VALUE.match(s)
            if m2:
                kind = '?' if re.fullmatch(r'\[[^\]]*\]', m2.group(1)) else '='
                s = s[m2.end():]
        found.append([name, kind])
        m = NEXT.match(s)
        if not m:
            break
        s = s[m.end():]
    out = []
    # 短い名前のほうに値が書いてないとき（coreutils など）は、長い名前に合わせる
    need = any(k == '=' for _, k in found)
    for name, kind in found:
        if need and not kind:
            kind = '='
        if name.startswith('--[no-]'):
            out += [['--' + name[7:], kind], ['--no-' + name[7:], '']]
        else:
            out.append([name, kind])
    return out


def options(text):
    """{名前: (値の有無, 説明の始まり)}"""
    table = {}
    lines = text.split('\n')
    for i, line in enumerate(lines):
        if not re.match(r'\s+(?:\[[^\]]*\] ?)*(?:[○•*] +)?[-+]', line):
            continue
        # 説明が同じ行にあるときは、2 つ以上の空白で区切られている
        head = re.split(r'\s{2,}', line.strip(), maxsplit=1)
        desc = head[1] if len(head) > 1 else ''
        if not desc:
            indent = len(line) - len(line.lstrip())
            for nxt in lines[i + 1:i + 8]:
                if nxt.strip() and len(nxt) - len(nxt.lstrip()) > indent:
                    desc = nxt.strip()
                    break
        for name, kind in tags(line):
            if name not in table or (not table[name][1] and desc):
                table[name] = (kind if name not in table else table[name][0] or kind, desc)
    return table


# オプションが一覧の形ではなく、操作ごとの書式（[--mode 方式] など）にしか書いていないマニュアル
IN_SYNTAX = {'virsh'}
# 操作ごとに分かれているマニュアル。中のオプションも、元のコマンドのものとして調べる
SPLIT = {'cryptsetup'}


def syntax_options(text):
    """書式と文の中にある、長い名前のオプション。{名前: (値の有無, '')}"""
    table = {}
    for m in re.finditer(r'(?<![\w-])(--[a-z][a-z0-9-]*[a-z0-9])(?: ([a-z][\w-]*|<[^>]+>)(?=\]))?', text):
        name, value = m.groups()
        if name not in table or value:
            table[name] = ('=' if value else '', '')
    return table


def main():
    root = sys.argv[1]
    compare = sys.argv[sys.argv.index('--compare') + 1:] if '--compare' in sys.argv else None
    dump = subprocess.run(['node', os.path.join(HERE, 'dump.js')], capture_output=True, text=True, check=True).stdout
    names = {}
    missing = wrong = checked = 0
    for spec in json.loads(dump):
        # tmux は、すべての操作のオプションを 1 つのマニュアルに文で書いてあるので、分けられない。辞書は tmux list-commands の出力と合わせてある
        if spec['path'].split()[0] == 'tmux':
            continue
        if spec['man'] == ['bash'] and spec['path'] != 'bash':
            # シェルの組み込みコマンドは bash の help で調べる
            texts = [subprocess.run(['bash', '-c', 'help -m "$1"', 'bash', spec['path'].split()[0]], capture_output=True, text=True).stdout]
        else:
            texts = [t for t in (man_text(root, n) for n in spec['man']) if t]
        table = {}
        for t in texts:
            for k, v in options(t).items():
                table.setdefault(k, v)
            if spec['path'] in IN_SYNTAX:
                for k, v in syntax_options(t).items():
                    table.setdefault(k, v)
        if spec['path'] in SPLIT:
            for page in sorted(glob.glob(f"{root}/usr/share/man/man8/{spec['path']}-*.8.gz")):
                for k, v in options(man_text(root, os.path.basename(page)[:-5])).items():
                    table.setdefault(k, v)
        if compare is not None:
            if compare and spec['path'].split()[0] not in compare:
                continue
            print(f"\n## {spec['path']}: {spec['sum']}" + ('' if texts else '  （man なし）'))
            if texts:
                m = re.search(r'\nNAME\n(.*?)\n\n', texts[0], re.S)
                print('   ' + ' '.join(m.group(1).split())[:160] if m else '')
        if not texts:
            if not spec['noman'] and compare is None:
                print(f"man なし: {spec['path']}（{spec['man']}）")
            if compare is None:
                continue
        # 説明のないオプションを区別するのは、書き方がふつうのコマンドだけ
        listed = {re.sub(r'=.*', '', k): v for k, v in table.items()}
        if spec['style'] not in ('ps', 'dd', 'test') and len(listed) >= 1:
            names[spec['path']] = ' ' + ' '.join(sorted(k + v[0] for k, v in listed.items() if k.startswith('-'))) + ' '
        for o in spec['opts']:
            for name in o['names']:
                if not name.startswith(('-', '+')):
                    continue
                checked += 1
                hit = listed.get(name)
                if not hit and compare is None:
                    # 一覧の形で書いていないもの。文の中にあれば、その行を出して目で確かめる
                    at = next((l for t in texts for l in t.split('\n') if re.search(r'(?<![\w-])' + re.escape(name) + r'(?![\w-])', l)), None)
                    print(f"man にない: {spec['path']} {name}" if at is None else f"一覧にない: {spec['path']} {name}  {at.strip()[:110]}")
                    missing += at is None
                elif hit and compare is None and (hit[0] == '=') != (o['arg'] == '='):
                    print(f"値の有無が違う: {spec['path']} {name}  man「{hit[0]}」 辞書「{o['arg']}」")
                    wrong += 1
            if compare is not None:
                hit = next((listed[n] for n in o['names'] if n in listed and listed[n][1]), ('', '？'))
                print(f"{' '.join(o['names'])}{' ' + o['argName'] if o['argName'] else ''} | {o['desc']} || {hit[1][:150]}")
    if compare is None:
        print(f'オプションの名前 {checked} 個を調べた。man にない {missing} 個、値の有無が違う {wrong} 個')
    if '--write' in sys.argv:
        with open(os.path.join(REPO, 'option-names.js'), 'w', encoding='utf-8', newline='\n') as f:
            f.write('/*\n * マニュアル（Ubuntu 24.04 のパッケージ）にあるオプションの名前の一覧。tools/man-check/check.py --write で作る。\n * = は値が要るもの、? は値を省けるもの\n */\n')
            f.write("(typeof window !== 'undefined' ? window : globalThis).OptionNames = ")
            f.write(json.dumps(names, ensure_ascii=False, indent=0, sort_keys=True))
            f.write(';\n')


main()
