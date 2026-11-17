from PIL import Image, ImageDraw

def create_icon(size, filename):
    img = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    # Dropbox-blue rounded square background
    top = (40, 110, 240)
    bot = (10, 50, 150)
    for y in range(size):
        t = y / size
        c = tuple(int(top[i] + (bot[i] - top[i]) * t) for i in range(3)) + (255,)
        draw.line([(0, y), (size, y)], fill=c)

    mask = Image.new('L', (size, size), 0)
    md = ImageDraw.Draw(mask)
    md.rounded_rectangle([0, 0, size - 1, size - 1], radius=int(size * 0.22), fill=255)
    img.putalpha(mask)

    white = (255, 255, 255, 255)
    cx, cy = size // 2, size // 2

    # Loop arrows: a circular arc with arrowheads (simplified as a ring with gaps)
    r = int(size * 0.28)
    w = max(2, size // 14)
    bbox = [cx - r, cy - r, cx + r, cy + r]
    draw.arc(bbox, start=20, end=160, fill=white, width=w)
    draw.arc(bbox, start=200, end=340, fill=white, width=w)

    # Arrowheads
    ah = max(3, size // 10)
    import math
    for ang, rot in ((20, -90), (200, -90)):
        a = math.radians(ang)
        px = cx + r * math.cos(a)
        py = cy + r * math.sin(a)
        d = math.radians(ang + rot)
        tip = (px + ah * math.cos(d), py + ah * math.sin(d))
        l = math.radians(ang + rot + 140)
        rr = math.radians(ang + rot - 140)
        p2 = (tip[0] + ah * 1.4 * math.cos(l), tip[1] + ah * 1.4 * math.sin(l))
        p3 = (tip[0] + ah * 1.4 * math.cos(rr), tip[1] + ah * 1.4 * math.sin(rr))
        draw.polygon([tip, p2, p3], fill=white)

    img.save(filename)
    print(f'Saved {filename}')

create_icon(48, 'icon48.png')
create_icon(128, 'icon128.png')
print('Dropbox Loop Controls icons generated.')
