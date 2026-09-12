"""Tiny SVG builder that bakes in the diagram-design rules for the sushi.lab
editorial skin: 4px grid, rounded orthogonal connectors (r=8), masked arrow
labels with a visible gap, arrows painted before nodes, per-diagram id
prefixes, and an accessible <title>/<desc> pair."""
import html

PAPER = '#FFFFFF'
PAPER2 = '#F6F6F4'
INK = '#111111'
MUTED = '#707070'
SOFT = '#8A8A8A'
RULE = 'rgba(17,17,17,0.12)'
RULE_SOLID = '#D4D4D4'
ACCENT = '#4263EB'
TINT = 'rgba(66,99,235,0.08)'
SANS = "Inter, -apple-system, BlinkMacSystemFont, sans-serif"
MONO = "'JetBrains Mono', 'Space Mono', monospace"

# rough advance widths per character, used only to size label masks and boxes
W_SANS12 = 6.9
W_MONO8 = 4.9
W_MONO9 = 5.5
W_MONO7 = 4.3

KINDS = {
    'backend':  dict(fill=PAPER, stroke=INK, dash=None),
    'focal':    dict(fill=TINT, stroke=ACCENT, dash=None),
    'store':    dict(fill='rgba(17,17,17,0.05)', stroke=MUTED, dash=None),
    'external': dict(fill='rgba(17,17,17,0.03)', stroke='rgba(17,17,17,0.30)', dash=None),
    'input':    dict(fill='rgba(112,112,112,0.10)', stroke=SOFT, dash=None),
    'optional': dict(fill='rgba(17,17,17,0.02)', stroke='rgba(17,17,17,0.20)', dash='4,3'),
    'failure':  dict(fill='rgba(17,17,17,0.04)', stroke=INK, dash='2,3'),
}


def g4(v):
    """Snap to the 4px grid."""
    return int(round(v / 4.0)) * 4


def esc(s):
    return html.escape(str(s), quote=True)


class Diagram:
    def __init__(self, slug, title, desc, w=960, h=600):
        self.slug, self.title, self.desc, self.w, self.h = slug, title, desc, w, h
        self.zones, self.arrows, self.nodes, self.notes = [], [], [], []

    # ---------- ids ----------
    def mk(self, kind):
        return f'url(#{self.slug}-arrow-{kind})'

    # ---------- geometry helpers ----------
    @staticmethod
    def rounded(points, r=8):
        """Orthogonal polyline -> path with r-radius corners."""
        if len(points) < 2:
            raise ValueError('need 2+ points')
        d = [f'M {points[0][0]},{points[0][1]}']
        for i in range(1, len(points) - 1):
            (px, py), (cx, cy), (nx, ny) = points[i - 1], points[i], points[i + 1]
            # unit directions in/out of the corner
            dx1, dy1 = (cx - px), (cy - py)
            dx2, dy2 = (nx - cx), (ny - cy)
            l1 = max(abs(dx1), abs(dy1)) or 1
            l2 = max(abs(dx2), abs(dy2)) or 1
            ux1, uy1 = dx1 / l1, dy1 / l1
            ux2, uy2 = dx2 / l2, dy2 / l2
            rr = min(r, l1 / 2, l2 / 2)
            d.append(f'L {cx - ux1 * rr:g},{cy - uy1 * rr:g}')
            d.append(f'Q {cx},{cy} {cx + ux2 * rr:g},{cy + uy2 * rr:g}')
        d.append(f'L {points[-1][0]},{points[-1][1]}')
        return ' '.join(d)

    # ---------- layers ----------
    def zone(self, x, y, w, h, label=None, kind='zone'):
        stroke = 'rgba(17,17,17,0.10)'
        fill = 'rgba(17,17,17,0.02)'
        dash = ''
        if kind == 'security':
            stroke, fill, dash = 'rgba(66,99,235,0.45)', 'rgba(66,99,235,0.04)', ' stroke-dasharray="4,4"'
        s = f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="8" fill="{fill}" stroke="{stroke}" stroke-width="0.8"{dash}/>'
        if label:
            lw = g4(len(label) * W_MONO7 + 12)
            s += (f'<rect x="{x + 12}" y="{y + 4}" width="{lw}" height="12" rx="2" fill="{PAPER}"/>'
                  f'<text x="{x + 12 + lw / 2:g}" y="{y + 13}" fill="rgba(17,17,17,0.45)" font-size="7" '
                  f'font-family="{MONO}" text-anchor="middle" letter-spacing="0.14em">{esc(label.upper())}</text>')
        self.zones.append(s)

    def arrow(self, points, kind='default', label=None, label_at=None, label_side='above', width=1.2, r=8, marker=True):
        """kind: default | accent | dashed | async | return | ink"""
        stroke = {'default': MUTED, 'accent': ACCENT, 'dashed': MUTED, 'async': MUTED, 'return': MUTED, 'ink': INK}[kind]
        dash = ' stroke-dasharray="4,3"' if kind in ('dashed', 'async', 'return') else ''
        w = width if kind not in ('dashed', 'async', 'return') else 1
        mk = {'default': 'muted', 'accent': 'accent', 'dashed': 'muted', 'async': 'open', 'return': 'muted', 'ink': 'ink'}[kind]
        d = self.rounded(points, r)
        me = f' marker-end="{self.mk(mk)}"' if marker else ''
        self.arrows.append(f'<path d="{d}" fill="none" stroke="{stroke}" stroke-width="{w}"{dash}{me}/>')
        if label:
            if label_at is None:
                # default: midpoint of the longest segment
                best, bl = None, -1
                for (ax, ay), (bx, by) in zip(points, points[1:]):
                    l = abs(bx - ax) + abs(by - ay)
                    if l > bl:
                        bl, best = l, ((ax + bx) / 2, (ay + by) / 2, ax == bx)
                mx, my, vertical = best
            else:
                mx, my = label_at
                vertical = False
            self.arrow_label(mx, my, label, vertical=vertical, side=label_side, color=ACCENT if kind == 'accent' else SOFT)

    def arrow_label(self, mx, my, text, vertical=False, side='above', color=SOFT):
        text = text.upper()
        lw = g4(len(text) * W_MONO8 + 10)
        if vertical:
            # to the right (or left) of a vertical segment, 8px clear of the stroke
            x = mx + 8 if side != 'left' else mx - 8 - lw
            y = g4(my) - 8
            tx = x + lw / 2
            ty = y + 9
        else:
            x = g4(mx - lw / 2)
            y = g4(my) - 20 if side == 'above' else g4(my) + 8
            tx = x + lw / 2
            ty = y + 9
        self.arrows.append(
            f'<rect x="{x:g}" y="{y}" width="{lw}" height="12" rx="2" fill="{PAPER}"/>'
            f'<text x="{tx:g}" y="{ty}" fill="{color}" font-size="8" font-family="{MONO}" '
            f'text-anchor="middle" letter-spacing="0.06em">{esc(text)}</text>')

    def node(self, x, y, w, h, name, sub=None, kind='backend', tag=None, sub_mono=True, name_size=12, lines=None):
        k = KINDS[kind]
        dash = f' stroke-dasharray="{k["dash"]}"' if k['dash'] else ''
        sw = 1.2 if kind == 'focal' else 1
        s = (f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="6" fill="{PAPER}"/>'
             f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="6" fill="{k["fill"]}" stroke="{k["stroke"]}" stroke-width="{sw}"{dash}/>')
        cx = x + w / 2
        if tag:
            tw = g4(len(tag) * W_MONO7 + 10)
            s += (f'<rect x="{x + 8}" y="{y + 6}" width="{tw}" height="12" rx="2" fill="transparent" stroke="{k["stroke"]}" stroke-opacity="0.4" stroke-width="0.8"/>'
                  f'<text x="{x + 8 + tw / 2:g}" y="{y + 15}" fill="{k["stroke"]}" fill-opacity="0.8" font-size="7" font-family="{MONO}" text-anchor="middle" letter-spacing="0.08em">{esc(tag.upper())}</text>')
        name_color = ACCENT if kind == 'focal' else INK
        if lines:  # multi-line body text (name already drawn as first line)
            cy = y + h / 2 - (len(lines) - 1) * 7
        else:
            cy = y + h / 2 + (2 if not sub else -4)
        if tag and not lines:
            cy += 4
        s += (f'<text x="{cx:g}" y="{cy:g}" fill="{name_color}" font-size="{name_size}" font-weight="600" '
              f'font-family="{SANS}" text-anchor="middle">{esc(name)}</text>')
        if lines:
            for i, ln in enumerate(lines):
                s += (f'<text x="{cx:g}" y="{cy + 14 * (i + 1):g}" fill="{MUTED}" font-size="9" '
                      f'font-family="{MONO if sub_mono else SANS}" text-anchor="middle">{esc(ln)}</text>')
        elif sub:
            s += (f'<text x="{cx:g}" y="{cy + 14:g}" fill="{MUTED}" font-size="9" '
                  f'font-family="{MONO if sub_mono else SANS}" text-anchor="middle">{esc(sub)}</text>')
        self.nodes.append(s)
        return (x, y, w, h)

    def bar(self, x, y, w, h, name, sub=None, kind='store'):
        """Wide horizontal node (storage layer, topic bar)."""
        return self.node(x, y, w, h, name, sub, kind)

    def text(self, x, y, s, size=9, color=MUTED, mono=True, anchor='start', weight=400, italic=False, tracking=None):
        fam = MONO if mono else SANS
        ls = f' letter-spacing="{tracking}"' if tracking else ''
        st = ' font-style="italic"' if italic else ''
        self.notes.append(f'<text x="{x}" y="{y}" fill="{color}" font-size="{size}" font-weight="{weight}" '
                          f'font-family="{fam}" text-anchor="{anchor}"{ls}{st}>{esc(s)}</text>')

    def eyebrow(self, x, y, s, color=MUTED, anchor='start'):
        self.text(x, y, s.upper(), size=8, color=color, mono=True, anchor=anchor, weight=500, tracking='0.16em')

    def callout(self, x, y, lines, anchor='start', color=INK):
        """Editorial aside: Inter Tight italic 13px, one or more lines."""
        for i, ln in enumerate(lines):
            self.notes.append(f'<text x="{x}" y="{y + 16 * i}" fill="{color}" font-size="13" font-weight="500" '
                              f'font-style="italic" font-family="\'Inter Tight\', Inter, sans-serif" text-anchor="{anchor}">{esc(ln)}</text>')

    def divider(self, x, y1, y2):
        self.zones.append(f'<line x1="{x}" y1="{y1}" x2="{x}" y2="{y2}" stroke="{RULE_SOLID}" stroke-width="1" stroke-dasharray="6,6"/>')

    def lifeline(self, cx, top, bottom):
        self.zones.append(f'<line x1="{cx}" y1="{top}" x2="{cx}" y2="{bottom}" stroke="rgba(17,17,17,0.20)" stroke-width="1" stroke-dasharray="3,3"/>')

    def activation(self, cx, top, h):
        self.arrows.append(f'<rect x="{cx - 4}" y="{top}" width="8" height="{h}" fill="rgba(17,17,17,0.06)" stroke="{MUTED}" stroke-width="0.8"/>')

    # ---------- output ----------
    def svg(self):
        p = self.slug
        defs = (
            f'<defs>'
            f'<marker id="{p}-arrow-muted" markerWidth="8" markerHeight="6" refX="7" refY="3" orient="auto"><polygon points="0 0, 8 3, 0 6" fill="{MUTED}"/></marker>'
            f'<marker id="{p}-arrow-accent" markerWidth="8" markerHeight="6" refX="7" refY="3" orient="auto"><polygon points="0 0, 8 3, 0 6" fill="{ACCENT}"/></marker>'
            f'<marker id="{p}-arrow-ink" markerWidth="8" markerHeight="6" refX="7" refY="3" orient="auto"><polygon points="0 0, 8 3, 0 6" fill="{INK}"/></marker>'
            f'<marker id="{p}-arrow-open" markerWidth="8" markerHeight="6" refX="7" refY="3" orient="auto"><polyline points="0 0, 8 3, 0 6" fill="none" stroke="{MUTED}" stroke-width="1.2"/></marker>'
            f'</defs>')
        body = ''.join(self.zones) + ''.join(self.arrows) + ''.join(self.nodes) + ''.join(self.notes)
        return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {self.w} {self.h}" role="img" '
                f'aria-labelledby="{p}-title {p}-desc" class="diagram-svg">'
                f'<title id="{p}-title">{esc(self.title)}</title><desc id="{p}-desc">{esc(self.desc)}</desc>'
                f'{defs}<rect width="100%" height="100%" fill="{PAPER}"/>{body}</svg>')

    def html(self):
        return f'''<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>{esc(self.title)}</title>
<link href="https://fonts.googleapis.com/css2?family=Inter+Tight:ital,wght@0,500;0,600;1,500&family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">
<style>*,*::before,*::after{{box-sizing:border-box;margin:0;padding:0}}body{{font-family:Inter,sans-serif;background:{PAPER};color:{INK};padding:3rem 2rem}}.frame{{max-width:1000px;margin:0 auto}}.eyebrow{{font-family:{MONO};font-size:.66rem;font-weight:500;letter-spacing:.18em;text-transform:uppercase;color:{MUTED};margin-bottom:.5rem}}h1{{font-family:'Inter Tight',Inter,sans-serif;font-size:1.75rem;font-weight:500;letter-spacing:-.02em;margin-bottom:1.5rem}}svg{{width:100%;display:block}}</style>
</head><body><div class="frame"><p class="eyebrow">Diagram · sushi.lab</p><h1>{esc(self.title)}</h1>
{self.svg()}
</div></body></html>
'''
