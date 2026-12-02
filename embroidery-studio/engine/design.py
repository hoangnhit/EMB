import io, json
from pyembroidery import EmbPattern, EmbThread, STITCH, COLOR_CHANGE, END, STOP, NEEDLE_SET, TRIM, JUMP

def inspect_design(data, ext):
    global pattern
    stream = io.BytesIO(data)
    if ext in ('pes','pec') and not data.startswith(('#'+ext.upper()).encode()):
        raise ValueError('header')
    if ext == 'dst' and (len(data)<515 or not data.startswith(b'LA:')):
        raise ValueError('header')
    pattern = getattr(EmbPattern,'read_'+ext)(stream)
    coords, counts, palette = [], [0], []
    previous = (0,0)
    for x,y,cmd in pattern.stitches:
        cmd &= 255
        if cmd == END: break
        if cmd in (COLOR_CHANGE, NEEDLE_SET): counts.append(0)
        if cmd == STITCH:
            coords.extend([previous[0],previous[1],x,y,len(counts)-1])
            counts[-1] += 1
        previous = (x,y)
    if not coords: raise ValueError('empty')
    fallback=['#55a9c1','#e7aa66','#a5ba85','#ae87b6','#ec8880','#91a7df']
    for i in range(len(counts)):
        palette.append(pattern.threadlist[i].hex_color() if i<len(pattern.threadlist) else fallback[i%len(fallback)])
    return json.dumps(dict(lines=coords,counts=counts,colors=palette))

def encode_design(ext, colors, cuts="[]"):
    result = EmbPattern(pattern)
    selected = set(json.loads(cuts))
    if selected:
        commands = []
        previous = (0,0)
        ordinal = 0
        for x,y,cmd in result.stitches:
            if (cmd & 255) == STITCH:
                if ordinal in selected:
                    commands.extend([[*previous, TRIM], [x,y,JUMP]])
                else:
                    commands.append([x,y,cmd])
                ordinal += 1
            else:
                commands.append([x,y,cmd])
            previous = (x,y)
        result.stitches = commands
    result.threadlist = [EmbThread(c) for c in json.loads(colors)]
    out=io.BytesIO()
    getattr(EmbPattern,'write_'+ext)(result,out)
    return out.getvalue()
