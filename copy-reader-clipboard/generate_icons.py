from PIL import Image, ImageDraw, ImageFont


def create_icon(size, filename):
    img = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    # Dark rounded-square background
    top, bot = (140, 140, 140), (80, 80, 80)
    for y in range(size):
        f = y / size
        draw.line([(0, y), (size, y)],
                  fill=tuple(int(top[k] + (bot[k] - top[k]) * f) for k in range(3)) + (255,))
    mask = Image.new('L', (size, size), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, size - 1, size - 1], radius=int(size * 0.22), fill=255)
    img.putalpha(mask)

    # Three text lines, the last one shorter
    m = int(size * 0.22)
    h = max(3, int(size * 0.09))
    gap = int(size * 0.17)
    y = int(size * 0.50)
    for i, w in enumerate((1.0, 1.0, 0.6)):
        x1 = m + int((size - 2 * m) * w)
        draw.rounded_rectangle([m, y, x1, y + h], radius=h // 2, fill=(255, 255, 255, 255))
        y += gap

    # Clipboard emoji at the top right, to tell this apart from the other readers
    font = ImageFont.truetype('/System/Library/Fonts/Apple Color Emoji.ttc', 160)
    emoji = Image.new('RGBA', (160, 160), (0, 0, 0, 0))
    ImageDraw.Draw(emoji).text((0, 0), chr(0x1F4CB), font=font, embedded_color=True)
    side = int(size * 0.48)
    emoji = emoji.crop(emoji.getbbox()).resize((side, side), Image.LANCZOS)
    img.alpha_composite(emoji, (size - side, 0))

    img.save(filename)


create_icon(48, 'icon48.png')
create_icon(128, 'icon128.png')
print('Copy Reader Clipboard icons generated.')
