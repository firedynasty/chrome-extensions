from PIL import Image, ImageDraw


def create_icon(size, filename):
    img = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    # Dark rounded-square background
    top, bot = (29, 155, 240), (14, 90, 160)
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
    y = int(size * 0.28)
    for i, w in enumerate((1.0, 1.0, 0.6)):
        x1 = m + int((size - 2 * m) * w)
        draw.rounded_rectangle([m, y, x1, y + h], radius=h // 2, fill=(255, 255, 255, 255))
        y += gap

    img.save(filename)


create_icon(48, 'icon48.png')
create_icon(128, 'icon128.png')
print('Page Scraper icons generated.')
