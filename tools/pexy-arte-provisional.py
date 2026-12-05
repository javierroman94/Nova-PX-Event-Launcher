#!/usr/bin/env python3
"""Genera el arte PROVISIONAL de la casa de Pexy en renderer/images/pexy/ (SVG originales).

Es un dibujo de relleno hasta que llegue el arte final: el panda, las habitaciones,
la comida, los accesorios y los botones se pueden sustituir por PNG con el mismo
nombre cambiando solo la extensión en el objeto ART de renderer/pexy-house.js.

Uso: python3 tools/pexy-arte-provisional.py
"""
import os

OUT = os.path.join(os.path.dirname(__file__), '..', 'renderer', 'images', 'pexy')
os.makedirs(OUT, exist_ok=True)

INK = '#1f1a2e'      # negro del panda
FUR = '#fbfaf7'      # blanco del panda
HOOD = '#7b4fd6'     # sudadera morada
HOOD_D = '#5e37b4'
CHEEK = '#ff9db5'


def save(name, body, view='0 0 400 480', extra=''):
    svg = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{view}"{extra}>{body}</svg>\n'
    with open(os.path.join(OUT, name + '.svg'), 'w', encoding='utf-8') as f:
        f.write(svg)


def star(cx, cy, r, fill='#fff'):
    import math
    pts = []
    for i in range(10):
        rr = r if i % 2 == 0 else r * 0.45
        a = -math.pi / 2 + i * math.pi / 5
        pts.append(f'{cx + rr * math.cos(a):.1f},{cy + rr * math.sin(a):.1f}')
    return f'<polygon points="{" ".join(pts)}" fill="{fill}"/>'


# ---------- Panda ----------
def eyes(kind):
    # parches negros
    s = (f'<ellipse cx="160" cy="160" rx="30" ry="38" fill="{INK}" transform="rotate(-25 160 160)"/>'
         f'<ellipse cx="240" cy="160" rx="30" ry="38" fill="{INK}" transform="rotate(25 240 160)"/>')
    if kind == 'open':
        s += ('<circle cx="163" cy="158" r="16" fill="#fff"/><circle cx="237" cy="158" r="16" fill="#fff"/>'
              f'<circle cx="166" cy="161" r="10" fill="{INK}"/><circle cx="234" cy="161" r="10" fill="{INK}"/>'
              '<circle cx="170" cy="156" r="4" fill="#fff"/><circle cx="238" cy="156" r="4" fill="#fff"/>')
    elif kind == 'up':
        s += ('<circle cx="163" cy="156" r="16" fill="#fff"/><circle cx="237" cy="156" r="16" fill="#fff"/>'
              f'<circle cx="163" cy="150" r="10" fill="{INK}"/><circle cx="237" cy="150" r="10" fill="{INK}"/>'
              '<circle cx="167" cy="146" r="4" fill="#fff"/><circle cx="241" cy="146" r="4" fill="#fff"/>')
    elif kind == 'happy':
        s += ('<path d="M148 164 q15 -18 30 0" stroke="#fff" stroke-width="7" fill="none" stroke-linecap="round"/>'
              '<path d="M222 164 q15 -18 30 0" stroke="#fff" stroke-width="7" fill="none" stroke-linecap="round"/>')
    elif kind == 'closed':
        s += ('<path d="M148 160 q15 12 30 0" stroke="#fff" stroke-width="6" fill="none" stroke-linecap="round"/>'
              '<path d="M222 160 q15 12 30 0" stroke="#fff" stroke-width="6" fill="none" stroke-linecap="round"/>')
    elif kind == 'sad':
        s += ('<circle cx="163" cy="162" r="15" fill="#fff"/><circle cx="237" cy="162" r="15" fill="#fff"/>'
              f'<circle cx="163" cy="166" r="9" fill="{INK}"/><circle cx="237" cy="166" r="9" fill="{INK}"/>'
              '<path d="M140 146 l38 -12" stroke="#fff" stroke-width="5" stroke-linecap="round"/>'
              '<path d="M260 146 l-38 -12" stroke="#fff" stroke-width="5" stroke-linecap="round"/>'
              '<path d="M150 184 q-6 14 0 20 q6 -6 0 -20z" fill="#7cc7ff"/>')
    return s


def mouth(kind):
    nose = f'<ellipse cx="200" cy="196" rx="13" ry="9" fill="{INK}"/>'
    m = {
        'smile': f'<path d="M184 210 q16 16 32 0" stroke="{INK}" stroke-width="5" fill="none" stroke-linecap="round"/>',
        'open': f'<path d="M180 208 q20 34 40 0 z" fill="#8a2f4f"/><path d="M188 222 q12 10 24 0" fill="#ff7f9f"/>',
        'eat': f'<ellipse cx="200" cy="220" rx="14" ry="12" fill="#8a2f4f"/>',
        'frown': f'<path d="M186 222 q14 -12 28 0" stroke="{INK}" stroke-width="5" fill="none" stroke-linecap="round"/>',
        'o': f'<ellipse cx="200" cy="220" rx="8" ry="9" fill="#8a2f4f"/>',
        'sleep': f'<path d="M190 214 q10 6 20 0" stroke="{INK}" stroke-width="4" fill="none" stroke-linecap="round"/>',
    }[kind]
    return nose + m


def head(eye='open', mth='smile', cheeks=True):
    s = (f'<circle cx="122" cy="78" r="38" fill="{INK}"/><circle cx="278" cy="78" r="38" fill="{INK}"/>'
         '<circle cx="124" cy="80" r="18" fill="#3b3350"/><circle cx="276" cy="80" r="18" fill="#3b3350"/>'
         f'<ellipse cx="200" cy="165" rx="112" ry="100" fill="{FUR}"/>'
         '<ellipse cx="200" cy="200" rx="70" ry="45" fill="#fff"/>')
    s += eyes(eye) + mouth(mth)
    if cheeks:
        s += f'<ellipse cx="130" cy="205" rx="16" ry="10" fill="{CHEEK}" opacity=".7"/><ellipse cx="270" cy="205" rx="16" ry="10" fill="{CHEEK}" opacity=".7"/>'
    return s


def body(sitting=False):
    shadow = '<ellipse cx="200" cy="462" rx="120" ry="16" fill="#000" opacity=".18"/>'
    if sitting:
        legs = (f'<ellipse cx="140" cy="430" rx="46" ry="30" fill="{INK}"/><ellipse cx="260" cy="430" rx="46" ry="30" fill="{INK}"/>'
                '<ellipse cx="128" cy="432" rx="16" ry="14" fill="#3b3350"/><ellipse cx="272" cy="432" rx="16" ry="14" fill="#3b3350"/>')
        torso = f'<path d="M110 300 q90 -50 180 0 l12 110 q-102 40 -204 0z" fill="{HOOD}"/>'
    else:
        legs = (f'<rect x="138" y="380" width="52" height="78" rx="24" fill="{INK}"/>'
                f'<rect x="210" y="380" width="52" height="78" rx="24" fill="{INK}"/>')
        torso = f'<path d="M118 280 q82 -40 164 0 l14 120 q-96 30 -192 0z" fill="{HOOD}"/>'
    pocket = f'<path d="M150 360 h100 v24 q-50 14 -100 0z" fill="{HOOD_D}"/>'
    hood = f'<path d="M140 276 q60 34 120 0" stroke="{HOOD_D}" stroke-width="12" fill="none" stroke-linecap="round"/>'
    return shadow + legs + torso + pocket + hood + star(200, 326, 24)


def arm(side, pose):
    x = 118 if side == 'l' else 282
    sgn = -1 if side == 'l' else 1
    if pose == 'down':
        return f'<rect x="{x - 22}" y="290" width="44" height="100" rx="22" fill="{INK}" transform="rotate({-12 * sgn} {x} 300)"/>'
    if pose == 'up':
        return f'<rect x="{x - 22}" y="170" width="44" height="110" rx="22" fill="{INK}" transform="rotate({-30 * sgn} {x} 290)"/>'
    if pose == 'belly':
        return f'<rect x="{x - 22}" y="290" width="44" height="90" rx="22" fill="{INK}" transform="rotate({40 * sgn} {x} 300)"/>'
    if pose == 'front':
        return f'<rect x="{x - 22}" y="285" width="44" height="80" rx="22" fill="{INK}" transform="rotate({55 * sgn} {x} 300)"/>'
    return ''


def panda(name, eye, mth, arms=('down', 'down'), sitting=False, extra='', cheeks=True):
    s = body(sitting) + arm('l', arms[0]) + arm('r', arms[1]) + head(eye, mth, cheeks) + extra
    save('panda-' + name, s)


panda('sonriendo', 'open', 'smile')
panda('feliz', 'happy', 'open', ('up', 'up'),
      extra=star(70, 120, 14, '#ffd75e') + star(330, 100, 18, '#ffd75e') + star(320, 220, 10, '#ffd75e'))
panda('comiendo', 'happy', 'eat', ('front', 'front'),
      extra='<rect x="186" y="236" width="28" height="90" rx="10" fill="#7ccf6b" transform="rotate(-20 200 280)"/>'
            '<path d="M180 250 l40 -6 M184 280 l40 -6" stroke="#4e9c46" stroke-width="5"/>')
panda('durmiendo', 'closed', 'sleep',
      extra='<text x="300" y="80" font-family="Arial, sans-serif" font-weight="700" font-size="44" fill="#9fb4ff">Z</text>'
            '<text x="335" y="45" font-family="Arial, sans-serif" font-weight="700" font-size="30" fill="#9fb4ff">z</text>')
foam = ''.join(f'<circle cx="{x}" cy="{y}" r="{r}" fill="#fff" stroke="#cfe9ff" stroke-width="3"/>'
               for x, y, r in [(150, 70, 30), (190, 52, 34), (235, 60, 30), (270, 80, 24), (120, 95, 20), (300, 300, 16), (90, 330, 12), (320, 380, 10)])
panda('banandose', 'happy', 'open', ('up', 'down'), extra=foam)
panda('triste', 'sad', 'frown', cheeks=False)
panda('hambre', 'up', 'o', ('belly', 'belly'),
      extra='<path d="M300 60 q20 -20 40 0 q-20 20 -40 0z" fill="#ffd75e"/>')
panda('saludando', 'open', 'open', ('down', 'up'))
panda('sentado', 'open', 'smile', ('front', 'front'), sitting=True)
# De espaldas: cabeza sin cara, orejas, sudadera con capucha y colita.
save('panda-espaldas',
     '<ellipse cx="200" cy="462" rx="120" ry="16" fill="#000" opacity=".18"/>'
     f'<rect x="138" y="380" width="52" height="78" rx="24" fill="{INK}"/><rect x="210" y="380" width="52" height="78" rx="24" fill="{INK}"/>'
     f'<path d="M118 280 q82 -40 164 0 l14 120 q-96 30 -192 0z" fill="{HOOD}"/>'
     f'<path d="M150 270 q50 90 100 0" fill="{HOOD_D}"/>'
     f'<circle cx="200" cy="398" r="16" fill="{FUR}"/>'
     + arm('l', 'down') + arm('r', 'down') +
     f'<circle cx="122" cy="78" r="38" fill="{INK}"/><circle cx="278" cy="78" r="38" fill="{INK}"/>'
     f'<ellipse cx="200" cy="165" rx="112" ry="100" fill="{FUR}"/>')

# ---------- Habitaciones (1600×900, horizontales) ----------
ROOM = 'viewBox="0 0 1600 900" preserveAspectRatio="xMidYMax slice"'


def room(name, wall, wall2, floor, floor2, props):
    pattern = ''.join(f'<circle cx="{x}" cy="{y}" r="10" fill="{wall2}"/>'
                      for x in range(60, 1600, 140) for y in range(80, 600, 140))
    body = (f'<rect width="1600" height="640" fill="{wall}"/>{pattern}'
            f'<rect y="600" width="1600" height="300" fill="{floor}"/>'
            + ''.join(f'<rect x="{x}" y="600" width="6" height="300" fill="{floor2}"/>' for x in range(0, 1600, 160)) +
            f'<rect y="590" width="1600" height="22" fill="{floor2}"/>' + props)
    with open(os.path.join(OUT, 'habitacion-' + name + '.svg'), 'w', encoding='utf-8') as f:
        f.write(f'<svg xmlns="http://www.w3.org/2000/svg" {ROOM}>{body}</svg>\n')


def window(x, y, w=260, h=220, sky='#bfe8ff'):
    return (f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="14" fill="#8a5a3c"/>'
            f'<rect x="{x + 14}" y="{y + 14}" width="{w - 28}" height="{h - 28}" rx="8" fill="{sky}"/>'
            f'<rect x="{x + w / 2 - 6}" y="{y + 14}" width="12" height="{h - 28}" fill="#8a5a3c"/>'
            f'<rect x="{x + 14}" y="{y + h / 2 - 6}" width="{w - 28}" height="12" fill="#8a5a3c"/>'
            f'<circle cx="{x + 70}" cy="{y + 60}" r="22" fill="#fff" opacity=".8"/>')


room('sala', '#8fd3d8', '#7cc4ca', '#c98b5e', '#b07548',
     window(140, 140) +
     # sillón
     '<path d="M150 470 q0 -90 90 -90 h120 q90 0 90 90 v120 h-300z" fill="#f08a3c"/>'
     '<rect x="130" y="500" width="340" height="110" rx="30" fill="#e0742a"/>'
     # tele
     '<rect x="1150" y="400" width="300" height="200" rx="26" fill="#3fbf8f"/>'
     '<rect x="1180" y="425" width="200" height="150" rx="18" fill="#2b3a4a"/>'
     '<circle cx="1410" cy="455" r="10" fill="#f6d365"/><circle cx="1410" cy="490" r="10" fill="#f6d365"/>'
     '<rect x="1160" y="600" width="280" height="40" rx="8" fill="#a8774f"/>'
     # cuadro
     '<rect x="700" y="130" width="200" height="160" rx="12" fill="#a66a3f"/><rect x="716" y="146" width="168" height="128" rx="8" fill="#ffcf8a"/>'
     + star(800, 210, 40, '#7b4fd6') +
     # planta
     '<rect x="520" y="520" width="70" height="80" rx="10" fill="#c0563b"/><path d="M555 520 q-60 -80 -20 -150 q20 60 20 150 q0 -110 50 -140 q-10 90 -50 140" fill="#3fa55b"/>'
     # alfombra
     '<ellipse cx="800" cy="760" rx="420" ry="70" fill="#e66b8b" opacity=".85"/>')

room('cocina', '#bfe3f7', '#a9d3ec', '#d9c3a5', '#c4aa86',
     window(640, 110, 320, 240) +
     # nevera
     '<rect x="120" y="240" width="230" height="370" rx="24" fill="#53c3a0"/><rect x="120" y="380" width="230" height="10" fill="#3c9e81"/>'
     '<rect x="310" y="300" width="14" height="60" rx="6" fill="#e8f6f1"/><rect x="310" y="410" width="14" height="80" rx="6" fill="#e8f6f1"/>'
     # armarios
     '<rect x="1150" y="280" width="340" height="140" rx="14" fill="#f2c27b"/><rect x="1160" y="440" width="320" height="170" rx="14" fill="#e9a95a"/>'
     '<circle cx="1320" cy="350" r="9" fill="#a66a3f"/><circle cx="1320" cy="520" r="9" fill="#a66a3f"/>'
     # maceta en la ventana
     '<rect x="770" y="320" width="60" height="40" rx="8" fill="#c0563b"/><path d="M800 320 q-20 -40 0 -60 q20 20 0 60" fill="#3fa55b"/>')

room('bano', '#a9e2ec', '#93d2dd', '#7cc6d6', '#5fb0c2',
     # azulejos
     ''.join(f'<rect x="{x}" y="{y}" width="96" height="96" fill="none" stroke="#86c8d4" stroke-width="4"/>' for x in range(0, 1600, 100) for y in range(260, 600, 100)) +
     '<rect x="660" y="90" width="220" height="150" rx="12" fill="#fff"/><rect x="676" y="106" width="188" height="118" rx="8" fill="#d6f3ff"/>'
     # bañera
     '<path d="M980 470 h500 v60 q0 80 -80 80 h-340 q-80 0 -80 -80z" fill="#fff"/><rect x="960" y="450" width="540" height="34" rx="16" fill="#e8f6fb"/>'
     + ''.join(f'<circle cx="{x}" cy="{y}" r="{r}" fill="#fff" stroke="#cfe9ff" stroke-width="3"/>' for x, y, r in [(1060, 440, 26), (1110, 425, 32), (1170, 440, 24), (1400, 435, 28), (1440, 445, 20)]) +
     # váter
     '<rect x="170" y="380" width="120" height="150" rx="20" fill="#fff"/><ellipse cx="260" cy="540" rx="110" ry="40" fill="#fff"/><ellipse cx="260" cy="535" rx="80" ry="24" fill="#7b4fd6"/>'
     '<rect x="220" y="560" width="80" height="50" rx="10" fill="#f3f8fb"/>'
     # toalla
     '<rect x="560" y="300" width="160" height="10" rx="5" fill="#b0b0b0"/><rect x="580" y="305" width="120" height="180" rx="10" fill="#f6a5c0"/>')

room('dormitorio', '#6f6fb8', '#6262a8', '#8c6a55', '#755645',
     # techo inclinado
     '<path d="M900 0 h700 v300z" fill="#c8a57e"/>'
     # estantería
     '<rect x="560" y="250" width="300" height="16" rx="6" fill="#a66a3f"/>'
     + ''.join(f'<rect x="{x}" y="{195 - h}" width="30" height="{55 + h}" rx="4" fill="{c}"/>' for x, h, c in [(580, 10, '#f6d365'), (614, 0, '#6fd3c0'), (648, 20, '#ff8a8a'), (690, 5, '#fff3d6'), (790, 15, '#9fd17a')]) +
     # cama
     '<rect x="380" y="380" width="840" height="60" rx="20" fill="#9a6a45"/>'
     '<rect x="400" y="430" width="800" height="150" rx="30" fill="#ff9f68"/>'
     '<rect x="440" y="400" width="240" height="90" rx="40" fill="#fff3e6"/>'
     '<rect x="380" y="560" width="840" height="70" rx="20" fill="#7d5235"/>'
     # lámpara
     '<rect x="1290" y="470" width="120" height="140" rx="14" fill="#7d5235"/>'
     '<rect x="1336" y="400" width="28" height="80" fill="#c0563b"/><path d="M1290 400 l30 -90 h60 l30 90z" fill="#ffe08a"/>')

room('juegos', '#3b3672', '#45407f', '#6d5c94', '#5a4b80',
     '<rect x="160" y="160" width="260" height="170" rx="20" fill="#1e1b3a"/><rect x="176" y="176" width="228" height="138" rx="12" fill="#58d6c4"/>'
     + star(290, 245, 40, '#ffd75e') +
     # cubos de juguete
     '<rect x="200" y="510" width="100" height="100" rx="12" fill="#4fa3ff"/><rect x="300" y="530" width="80" height="80" rx="12" fill="#ff6b6b"/>'
     # pelota y consola
     '<circle cx="1300" cy="560" r="60" fill="#ffb84d"/><path d="M1245 545 q55 30 110 0" stroke="#fff" stroke-width="8" fill="none"/>'
     '<rect x="1050" y="520" width="140" height="80" rx="30" fill="#24203f"/><circle cx="1090" cy="560" r="12" fill="#58d6c4"/><circle cx="1150" cy="560" r="12" fill="#ff6b9a"/>'
     # banderines
     + ''.join(f'<path d="M{x} 40 l40 0 l-20 50z" fill="{c}"/>' for x, c in zip(range(500, 1500, 70), ['#ffd75e', '#58d6c4', '#ff6b9a', '#9fd17a'] * 4)))

room('armario', '#f2d9b8', '#ead0ab', '#b98466', '#a2705a',
     '<rect x="120" y="120" width="300" height="490" rx="16" fill="#e6be8a"/><rect x="140" y="140" width="260" height="450" rx="10" fill="#f6dcb6"/>'
     + ''.join(f'<rect x="{160 + i * 60}" y="180" width="44" height="160" rx="10" fill="{c}"/>' for i, c in enumerate(['#ff8a8a', '#6fd3c0', '#7b4fd6', '#ffd75e'])) +
     '<rect x="1180" y="120" width="300" height="490" rx="16" fill="#e6be8a"/>'
     + ''.join(f'<rect x="1200" y="{170 + i * 90}" width="260" height="60" rx="12" fill="{c}"/>' for i, c in enumerate(['#ffb3c7', '#9fd17a', '#ffd75e', '#8fd3d8'])) +
     '<ellipse cx="800" cy="720" rx="300" ry="60" fill="#fff" opacity=".35"/>')

# ---------- Comida (256×256) ----------
FV = 'viewBox="0 0 256 256"'


def food(name, body):
    with open(os.path.join(OUT, 'comida-' + name + '.svg'), 'w', encoding='utf-8') as f:
        f.write(f'<svg xmlns="http://www.w3.org/2000/svg" {FV}>{body}</svg>\n')


food('manzana', '<path d="M128 70 q-70 -30 -80 50 q0 90 80 100 q80 -10 80 -100 q-10 -80 -80 -50z" fill="#ef4b4b"/><rect x="122" y="36" width="10" height="40" rx="4" fill="#7a4a2a"/><path d="M134 54 q30 -24 50 -6 q-26 18 -50 6z" fill="#4caf50"/><ellipse cx="96" cy="110" rx="14" ry="22" fill="#fff" opacity=".35"/>')
food('zanahoria', '<path d="M90 70 l90 30 l-110 120 z" fill="#ff8c2b"/><path d="M100 70 q-10 -40 10 -50 q10 30 -10 50 M120 76 q10 -44 34 -40 q-14 30 -34 40" fill="#4caf50"/><path d="M110 120 l20 6 M100 150 l18 6" stroke="#d96a12" stroke-width="5"/>')
food('bambu', '<rect x="110" y="30" width="36" height="200" rx="14" fill="#7ccf6b"/><rect x="104" y="90" width="48" height="10" rx="4" fill="#4e9c46"/><rect x="104" y="160" width="48" height="10" rx="4" fill="#4e9c46"/><path d="M146 100 q50 -30 70 -10 q-40 20 -70 10z" fill="#4caf50"/>')
food('leche', '<path d="M86 60 h84 l-10 160 h-64z" fill="#fff" stroke="#cfd8e6" stroke-width="6"/><path d="M90 100 h76 l-7 120 h-62z" fill="#f3f6fb"/>')
food('jugo', '<path d="M86 70 h84 l-10 150 h-64z" fill="#ffb347" stroke="#e6e6e6" stroke-width="6"/><circle cx="170" cy="70" r="30" fill="#ffd166" stroke="#ff9f1c" stroke-width="6"/><rect x="138" y="20" width="8" height="90" rx="4" fill="#ef476f" transform="rotate(20 142 60)"/>')
food('batido', '<path d="M84 90 h88 l-12 130 h-64z" fill="#ff8fab"/><ellipse cx="128" cy="90" rx="50" ry="22" fill="#fff"/><circle cx="128" cy="62" r="12" fill="#ef233c"/><rect x="140" y="20" width="8" height="70" rx="4" fill="#4cc9f0"/>')
food('pizza', '<path d="M40 70 q88 -40 176 0 l-88 160z" fill="#ffcf5c"/><path d="M40 70 q88 -40 176 0 l-10 18 q-78 -34 -156 0z" fill="#e09f3e"/><circle cx="110" cy="110" r="14" fill="#d62828"/><circle cx="150" cy="100" r="12" fill="#d62828"/><circle cx="130" cy="150" r="12" fill="#d62828"/>')
food('hamburguesa', '<path d="M50 120 q78 -100 156 0z" fill="#e9a23b"/><rect x="44" y="120" width="168" height="18" rx="8" fill="#5fa84a"/><rect x="48" y="138" width="160" height="24" rx="10" fill="#7a3e1d"/><rect x="44" y="160" width="168" height="12" rx="6" fill="#ffd166"/><path d="M50 172 h156 q0 40 -78 40 q-78 0 -78 -40z" fill="#e9a23b"/>')
food('papas', '<g fill="#ffd166">' + ''.join(f'<rect x="{x}" y="{y}" width="14" height="90" rx="5"/>' for x, y in [(80, 40), (100, 30), (120, 44), (140, 28), (160, 40)]) + '</g><path d="M70 100 h116 l-14 120 h-88z" fill="#e63995"/>')
food('helado', '<path d="M88 120 l40 110 l40 -110z" fill="#e0a95a"/><circle cx="104" cy="110" r="30" fill="#ffb3c7"/><circle cx="152" cy="110" r="30" fill="#bde0fe"/><circle cx="128" cy="78" r="32" fill="#fff3b0"/><circle cx="128" cy="44" r="10" fill="#ef233c"/>')
food('pastel', '<path d="M40 120 l176 -40 v100 l-176 40z" fill="#fff0f5"/><path d="M40 160 l176 -40" stroke="#ff8fab" stroke-width="14"/><path d="M40 120 l176 -40 v18 l-176 40z" fill="#ff8fab"/><circle cx="160" cy="80" r="14" fill="#ef233c"/>')
food('dona', '<circle cx="128" cy="128" r="84" fill="#e0a95a"/><circle cx="128" cy="124" r="76" fill="#7b3f61"/><circle cx="128" cy="128" r="28" fill="#fff" opacity="0"/><circle cx="128" cy="128" r="28" fill="#f7f1e8"/>' + ''.join(f'<rect x="{x}" y="{y}" width="12" height="4" rx="2" fill="{c}" transform="rotate({r} {x} {y})"/>' for x, y, c, r in [(90, 80, '#ffd166', 20), (160, 90, '#4cc9f0', -30), (80, 150, '#ff8fab', 50), (170, 160, '#9fd17a', 10), (128, 70, '#fff', 70)]))
food('cereal', '<path d="M40 120 h176 q0 90 -88 90 q-88 0 -88 -90z" fill="#e9f1fb"/><ellipse cx="128" cy="120" rx="88" ry="24" fill="#fff"/>' + ''.join(f'<circle cx="{x}" cy="{y}" r="10" fill="#f4a259"/>' for x, y in [(90, 112), (115, 122), (140, 110), (165, 120), (125, 104)]))
food('panqueques', ''.join(f'<ellipse cx="128" cy="{y}" rx="90" ry="26" fill="#e9a23b"/><ellipse cx="128" cy="{y - 6}" rx="90" ry="22" fill="#f6c177"/>' for y in (190, 160, 130)) + '<rect x="112" y="92" width="34" height="22" rx="6" fill="#fff3b0"/><path d="M80 120 q10 50 20 60 q4 -40 -20 -60" fill="#a0522d" opacity=".8"/>')
food('tostada', '<path d="M60 90 q0 -50 68 -50 q68 0 68 50 v120 h-136z" fill="#e3a857"/><path d="M76 96 q0 -36 52 -36 q52 0 52 36 v100 h-104z" fill="#f6d39a"/><path d="M90 110 q40 -20 76 10 q-30 30 -76 -10z" fill="#d6336c"/>')
food('pocion-energia', '<path d="M104 40 h48 v50 q50 30 50 80 q0 60 -74 60 q-74 0 -74 -60 q0 -50 50 -80z" fill="#ffd166"/><rect x="100" y="24" width="56" height="24" rx="8" fill="#a0522d"/><path d="M134 110 l-30 50 h26 l-10 44 l40 -58 h-26 z" fill="#fff"/>')
food('pocion-feliz', '<path d="M104 40 h48 v50 q50 30 50 80 q0 60 -74 60 q-74 0 -74 -60 q0 -50 50 -80z" fill="#ff8fab"/><rect x="100" y="24" width="56" height="24" rx="8" fill="#a0522d"/><path d="M128 200 q-50 -36 -40 -60 q14 -26 40 0 q26 -26 40 0 q10 24 -40 60z" fill="#fff"/>')
food('pocion-max', '<path d="M104 40 h48 v50 q50 30 50 80 q0 60 -74 60 q-74 0 -74 -60 q0 -50 50 -80z" fill="#58d6c4"/><rect x="100" y="24" width="56" height="24" rx="8" fill="#a0522d"/>' + star(128, 165, 34))

# ---------- Accesorios (512×512, se colocan sobre la cabeza del panda) ----------
AV = 'viewBox="0 0 512 512"'


def acc(name, body):
    with open(os.path.join(OUT, 'accesorio-' + name + '.svg'), 'w', encoding='utf-8') as f:
        f.write(f'<svg xmlns="http://www.w3.org/2000/svg" {AV}>{body}</svg>\n')


acc('gorra', '<path d="M116 300 q0 -170 140 -170 q140 0 140 170z" fill="#4cc9f0"/><path d="M256 300 h210 q10 30 -30 40 h-180z" fill="#3a9fc4"/><circle cx="256" cy="134" r="16" fill="#3a9fc4"/>' + star(250, 230, 36))
acc('sombrero', '<ellipse cx="256" cy="330" rx="200" ry="44" fill="#2b2140"/><rect x="146" y="120" width="220" height="220" rx="24" fill="#2b2140"/><rect x="146" y="270" width="220" height="34" fill="#ef476f"/>')
acc('corona', '<path d="M106 340 l30 -190 l70 90 l50 -130 l50 130 l70 -90 l30 190z" fill="#ffd166" stroke="#e09f3e" stroke-width="10"/><circle cx="256" cy="270" r="22" fill="#ef476f"/><circle cx="170" cy="290" r="16" fill="#4cc9f0"/><circle cx="342" cy="290" r="16" fill="#4cc9f0"/>')
acc('gafas', '<rect x="80" y="210" width="150" height="100" rx="40" fill="#1e1b3a"/><rect x="282" y="210" width="150" height="100" rx="40" fill="#1e1b3a"/><rect x="226" y="240" width="60" height="18" rx="9" fill="#1e1b3a"/><path d="M110 236 l40 -10" stroke="#fff" stroke-width="10" stroke-linecap="round" opacity=".5"/><path d="M312 236 l40 -10" stroke="#fff" stroke-width="10" stroke-linecap="round" opacity=".5"/>')
acc('bufanda', '<path d="M86 210 q170 80 340 0 v70 q-170 80 -340 0z" fill="#ef476f"/><rect x="300" y="250" width="70" height="200" rx="20" fill="#ef476f"/><path d="M300 330 h70 M300 380 h70" stroke="#fff" stroke-width="14"/><path d="M86 230 q170 80 340 0" stroke="#fff" stroke-width="14" fill="none"/>')
acc('lazo', '<path d="M256 256 l-130 -80 q-30 80 0 160z" fill="#ff8fab"/><path d="M256 256 l130 -80 q30 80 0 160z" fill="#ff8fab"/><circle cx="256" cy="256" r="42" fill="#ef476f"/>')

# ---------- Botones (256×256, el círculo de fondo lo pone la interfaz) ----------
BV = 'viewBox="0 0 256 256"'
W = '#ffffff'


def btn(name, body):
    with open(os.path.join(OUT, 'boton-' + name + '.svg'), 'w', encoding='utf-8') as f:
        f.write(f'<svg xmlns="http://www.w3.org/2000/svg" {BV} fill="none" stroke="{W}" stroke-width="16" stroke-linecap="round" stroke-linejoin="round">{body}</svg>\n')


btn('feliz', '<circle cx="128" cy="128" r="84"/><circle cx="98" cy="108" r="6" fill="#fff"/><circle cx="158" cy="108" r="6" fill="#fff"/><path d="M88 148 q40 44 80 0"/>')
btn('comida', '<path d="M90 48 v70 q0 24 20 24 v70 M70 48 v60 M110 48 v60"/><path d="M170 48 q-26 30 -10 90 v74"/>')
btn('bano', '<path d="M60 128 h136 q0 64 -68 64 q-68 0 -68 -64z"/><path d="M84 128 v-58 q0 -22 22 -22 q20 0 20 22"/><circle cx="170" cy="70" r="10" fill="#fff"/><circle cx="196" cy="94" r="7" fill="#fff"/><path d="M96 192 l-10 22 M160 192 l10 22"/>')
btn('dormir', '<path d="M170 168 a72 72 0 1 1 -60 -116 a58 58 0 0 0 60 116z" fill="#fff"/><path d="M180 52 h32 l-32 36 h32" stroke-width="12"/>')
btn('tienda', '<path d="M40 60 h30 l26 106 h104 l20 -76 h-138"/><circle cx="108" cy="196" r="14" fill="#fff"/><circle cx="184" cy="196" r="14" fill="#fff"/>')
btn('juegos', '<path d="M70 92 h116 q40 0 40 50 q0 54 -32 54 q-18 0 -34 -26 h-64 q-16 26 -34 26 q-32 0 -32 -54 q0 -50 40 -50z"/><path d="M84 132 h32 M100 116 v32"/><circle cx="162" cy="124" r="7" fill="#fff"/><circle cx="182" cy="146" r="7" fill="#fff"/>')
btn('armario', '<path d="M98 56 q30 22 60 0 l56 30 l-20 42 l-22 -10 v94 h-88 v-94 l-22 10 l-20 -42z"/>')
btn('moneda', '<circle cx="128" cy="128" r="90" fill="#ffd166" stroke="#e09f3e"/><circle cx="128" cy="128" r="58" stroke="#fff3b0" stroke-width="10"/>' + star(128, 130, 30, '#e09f3e').replace('/>', ' stroke="none"/>'))

print('Arte provisional generado en', os.path.normpath(OUT), '(', len(os.listdir(OUT)), 'archivos )')
