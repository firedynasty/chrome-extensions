from PIL import Image, ImageDraw

def lerp(a, b, t):
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))

def create_icon(size, filename):
    img = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    # Dark slate-to-teal gradient background
    top = (15, 23, 42)    # slate-900
    bot = (13, 78, 80)    # dark teal
    for y in range(size):
        draw.line([(0, y), (size, y)], fill=lerp(top, bot, y / size) + (255,))

    # Rounded-square mask
    mask = Image.new('L', (size, size), 0)
    md = ImageDraw.Draw(mask)
    md.rounded_rectangle([0, 0, size - 1, size - 1], radius=int(size * 0.22), fill=255)
    img.putalpha(mask)

    # Center card / badge (dice / number display tile)
    draw = ImageDraw.Draw(img)
    m = int(size * 0.18)
    draw.rounded_rectangle(
        [m, m, size - m, size - m],
        radius=max(3, int(size * 0.12)),
        fill=(236, 253, 245, 255),  # light emerald
        outline=(52, 211, 153, 255), # emerald border
        width=max(1, int(size * 0.035))
    )

    # Stylized "#" / number glyph drawn cleanly
    pad = int(size * 0.32)
    end = size - pad
    line_w = max(2, int(size * 0.075))
    teal_dark = (15, 118, 110, 255)

    # Two vertical hash bars
    dx = int(size * 0.11)
    cx = size // 2
    draw.line([(cx - dx, pad - int(size * 0.04)), (cx - dx, end + int(size * 0.04))], fill=teal_dark, width=line_w)
    draw.line([(cx + dx, pad - int(size * 0.04)), (cx + dx, end + int(size * 0.04))], fill=teal_dark, width=line_w)

    # Two horizontal hash bars
    dy = int(size * 0.10)
    cy = size // 2
    draw.line([(pad - int(size * 0.04), cy - dy), (end + int(size * 0.04), cy - dy)], fill=teal_dark, width=line_w)
    draw.line([(pad - int(size * 0.04), cy + dy), (end + int(size * 0.04), cy + dy)], fill=teal_dark, width=line_w)

    img.save(filename)

create_icon(48,  'icon48.png')
create_icon(128, 'icon128.png')
print('Random Number Generator icons generated.')
