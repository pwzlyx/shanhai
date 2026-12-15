"""Build the self-contained research reader. Only the two local notes and contact sheet are read."""
import base64
import html
import re
from pathlib import Path

HERE = Path(__file__).resolve().parent
OUT = HERE.parents[2] / 'outputs' / 'Shanhai-Research-III.html'
escape = html.escape


def inline(line):
    def token(m):
        label, href, bold, code = m.groups()
        if href:
            if href.startswith('https://'):
                return f'<a href="{href}" target="_blank" rel="noopener noreferrer">{label}</a>'
            return f'<span title="项目文件 · {href}">{label}</span>'
        if bold:
            return f'<strong>{bold}</strong>'
        return f'<code>{code}</code>'
    return re.sub(r'\[([^\]]+)\]\(([^)]+)\)|\*\*(.+?)\*\*|`([^`]+)`', token, escape(line))


def note(name):
    """Only parse the block types used by the two source notes."""
    lines = iter((HERE / name).read_text(encoding='utf-8').splitlines())
    body = []
    group = ''
    for line in lines:
        kind = 'table' if line.startswith('|') else 'ul' if line.startswith('- ') else 'ol' if re.match(r'^\d+\. ', line) else ''
        if group != kind:
            if group:
                body.append('</table></div>' if group == 'table' else f'</{group}>')
            if kind:
                body.append('<div class="scroll"><table>' if kind == 'table' else f'<{kind}>')
        heading = kind != group
        group = kind
        if not line or line.startswith('# '):
            continue
        if kind == 'table':
            if re.fullmatch(r'[| :\-]+', line):
                continue
            tag = 'th' if heading else 'td'
            body.append('<tr>' + ''.join(f'<{tag}>{inline(c.strip())}</{tag}>' for c in line.strip('|').split('|')) + '</tr>')
        elif kind:
            body.append('<li>' + inline(line.split(' ', 1)[1]) + '</li>')
        elif line.startswith('```'):
            code = []
            for row in lines:
                if row.startswith('```'):
                    break
                code.append(escape(row))
            body.append('<pre>' + '\n'.join(code) + '</pre>')
        elif line in ('<details>', '</details>') or re.fullmatch('<summary>[^<]+</summary>', line):
            body.append(line)
        elif line.startswith('##'):
            h = len(line.split(' ', 1)[0]) + 1
            body.append(f'<h{h}>' + inline(line.split(' ', 1)[1]) + f'</h{h}>')
        else:
            body.append('<p>' + inline(line) + '</p>')
    return '\n'.join(body)


def build():
    page = (HERE / 'reader.html').read_text(encoding='utf-8')
    for key, filename in [('SALTLINE', 'saltline.md'), ('PROJECTS', 'projects.md')]:
        page = page.replace('{{' + key + '}}', note(filename))
    data = (HERE.parent / 'frames' / 'compare.jpg').read_bytes()
    page = page.replace('{{IMAGE}}', base64.b64encode(data).decode('ascii'))
    assert all(page.count(f'id="{anchor}"') == 1 for anchor in ('technology', 'quality', 'sources'))
    assert '{{' not in page and 'file:///' not in page and '/Users/' not in page
    OUT.parent.mkdir(exist_ok=True)
    OUT.write_text(page, encoding='utf-8')
    print(OUT.name, OUT.stat().st_size, 'bytes', page.count('href="https://'), 'source links')


if __name__ == '__main__':
    build()
