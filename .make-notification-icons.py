import math
import struct
import zlib

SCALE = 4


def make_canvas(width, height):
    return bytearray(width * SCALE * height * SCALE * 4)


def fill_polygon(pixels, width, height, points, color):
    scaled = [(x * SCALE, y * SCALE) for x, y in points]
    low_y = max(0, math.floor(min(y for _, y in scaled)))
    high_y = min(height * SCALE, math.ceil(max(y for _, y in scaled)))
    stride = width * SCALE * 4
    rgba = bytes(color)
    for py in range(low_y, high_y):
        scan_y = py + 0.5
        crossings = []
        for index, (x1, y1) in enumerate(scaled):
            x2, y2 = scaled[(index + 1) % len(scaled)]
            if (y1 <= scan_y < y2) or (y2 <= scan_y < y1):
                crossings.append(x1 + (scan_y - y1) * (x2 - x1) / (y2 - y1))
        crossings.sort()
        for index in range(0, len(crossings) - 1, 2):
            start = max(0, math.ceil(crossings[index] - 0.5))
            end = min(width * SCALE, math.ceil(crossings[index + 1] - 0.5))
            for px in range(start, end):
                offset = py * stride + px * 4
                pixels[offset:offset + 4] = rgba


def fill_circle(pixels, width, height, cx, cy, radius, color):
    stride = width * SCALE * 4
    rgba = bytes(color)
    cx *= SCALE
    cy *= SCALE
    radius *= SCALE
    for py in range(max(0, math.floor(cy - radius)), min(height * SCALE, math.ceil(cy + radius))):
        half = math.sqrt(max(0, radius * radius - (py + 0.5 - cy) ** 2))
        start = max(0, math.ceil(cx - half - 0.5))
        end = min(width * SCALE, math.ceil(cx + half - 0.5))
        for px in range(start, end):
            offset = py * stride + px * 4
            pixels[offset:offset + 4] = rgba


def sword(pixels, width, height, color, scale=1.0, offset_x=0, offset_y=0):
    # Bold diagonal Zanpakuto silhouette with a tapered blade and clear guard.
    def points(values):
        return [(round(x * scale + offset_x), round(y * scale + offset_y)) for x, y in values]

    fill_polygon(pixels, width, height,
                 points([(70, 17), (77, 12), (51, 61), (46, 64), (48, 57)]), color)
    fill_polygon(pixels, width, height,
                 points([(45, 56), (58, 63), (54, 70), (41, 63)]), color)
    fill_polygon(pixels, width, height,
                 points([(44, 63), (51, 67), (35, 84), (29, 86)]), color)
    fill_circle(pixels, width, height,
                round(28 * scale + offset_x), round(87 * scale + offset_y),
                max(2, round(4 * scale)), color)


def downsample(pixels, width, height):
    source_width = width * SCALE
    output = bytearray(width * height * 4)
    for y in range(height):
        for x in range(width):
            alpha_sum = red_sum = green_sum = blue_sum = 0
            for sy in range(SCALE):
                for sx in range(SCALE):
                    offset = ((y * SCALE + sy) * source_width + x * SCALE + sx) * 4
                    red, green, blue, alpha = pixels[offset:offset + 4]
                    alpha_sum += alpha
                    red_sum += red * alpha
                    green_sum += green * alpha
                    blue_sum += blue * alpha
            target = (y * width + x) * 4
            if alpha_sum:
                output[target:target + 4] = bytes((
                    red_sum // alpha_sum,
                    green_sum // alpha_sum,
                    blue_sum // alpha_sum,
                    alpha_sum // (SCALE * SCALE),
                ))
    return output


def write_png(filename, width, height, rgba):
    def chunk(kind, data):
        crc = zlib.crc32(kind + data) & 0xffffffff
        return struct.pack('>I', len(data)) + kind + data + struct.pack('>I', crc)

    rows = bytearray()
    stride = width * 4
    for y in range(height):
        rows.append(0)
        rows.extend(rgba[y * stride:(y + 1) * stride])
    header = struct.pack('>IIBBBBB', width, height, 8, 6, 0, 0, 0)
    with open(filename, 'wb') as image:
        image.write(b'\x89PNG\r\n\x1a\n')
        image.write(chunk(b'IHDR', header))
        image.write(chunk(b'IDAT', zlib.compress(bytes(rows), 9)))
        image.write(chunk(b'IEND', b''))


red = (225, 6, 0, 255)
white = (255, 255, 255, 255)
icon = make_canvas(192, 192)
fill_circle(icon, 192, 192, 96, 96, 88, red)
sword(icon, 192, 192, white, scale=1.55, offset_x=10, offset_y=20)
write_png('client/public/notification-icon-source.png', 192, 192, downsample(icon, 192, 192))

badge = make_canvas(96, 96)
sword(badge, 96, 96, white)
write_png('client/public/notification-badge-source.png', 96, 96, downsample(badge, 96, 96))
