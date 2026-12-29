"""The Abyss Wave: the original minion drawings, as code. Writes caster, melee, siege and super as SVG; the PNGs in backend/specter_arena/specters/scene/ are Chromium renders of them at 512 px. Usage: python3 scripts/gen-abyss-wave.py <out dir>"""
import sys
from pathlib import Path
def lit(i,blur,scale):
    return f'''<filter id="{i}" x="-20%" y="-20%" width="140%" height="140%" color-interpolation-filters="sRGB">
<feGaussianBlur in="SourceAlpha" stdDeviation="{blur}" result="b"/>
<feDiffuseLighting in="b" surfaceScale="{scale}" diffuseConstant="1.02" lighting-color="#fff" result="d0"><feDistantLight azimuth="240" elevation="50"/></feDiffuseLighting><feGaussianBlur in="d0" stdDeviation="2.5" result="d"/>
<feSpecularLighting in="b" surfaceScale="{scale}" specularConstant=".2" specularExponent="16" lighting-color="#e9dcff" result="s"><feDistantLight azimuth="240" elevation="50"/></feSpecularLighting>
<feComposite in="SourceGraphic" in2="d" operator="arithmetic" k1="1.05" k2=".08" k3="0" k4="0" result="m"/>
<feComposite in="m" in2="s" operator="arithmetic" k1="0" k2="1" k3="1" k4="0" result="a"/>
<feComposite in="a" in2="SourceAlpha" operator="in"/></filter>'''
DEFS='<defs>'+lit('clay',15,15)+lit('part',7,8)+lit('bit',3,4)+'''
<filter id="glow" x="-150%" y="-150%" width="400%" height="400%"><feGaussianBlur stdDeviation="13"/></filter>
<filter id="soft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="9"/></filter>
<filter id="rim" x="-10%" y="-10%" width="120%" height="120%" color-interpolation-filters="sRGB"><feMorphology in="SourceAlpha" operator="dilate" radius="4" result="o"/><feFlood flood-color="#1a0f2e"/><feComposite in2="o" operator="in" result="k"/><feMerge><feMergeNode in="k"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
<linearGradient id="robe" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6b4a9e"/><stop offset=".6" stop-color="#4a2f7c"/><stop offset="1" stop-color="#7c55b8"/></linearGradient>
<linearGradient id="ghost" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c9b8ea"/><stop offset="1" stop-color="#9a80cf"/></linearGradient>
<linearGradient id="iron" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8782a8"/><stop offset="1" stop-color="#4e4872"/></linearGradient>
<linearGradient id="bone" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#eadfe4"/><stop offset="1" stop-color="#b9a2b8"/></linearGradient>
<linearGradient id="wood" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7d4a63"/><stop offset="1" stop-color="#55304c"/></linearGradient>
<linearGradient id="gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd98a"/><stop offset="1" stop-color="#d99a45"/></linearGradient>
<radialGradient id="orb"><stop offset="0" stop-color="#fff"/><stop offset=".35" stop-color="#ffb3c4"/><stop offset="1" stop-color="#ff4d78"/></radialGradient>
<radialGradient id="void" cx=".5" cy=".55"><stop offset="0" stop-color="#2a1440"/><stop offset="1" stop-color="#0d0618"/></radialGradient></defs>'''
def p(d,fill,f='part',x=''): return f'<path d="{d}" fill="url(#{fill})" filter="url(#{f})" {x}/>'
def e(cx,cy,rx,ry,fill,f='part',x=''): return f'<ellipse cx="{cx}" cy="{cy}" rx="{rx}" ry="{ry}" fill="url(#{fill})" filter="url(#{f})" {x}/>'
def eyes(x1,x2,y,rx=15,ry=23,tilt=0):
    o=''
    for x,s in((x1,1),(x2,-1)):
        t=f'transform="rotate({tilt*s} {x} {y})"'
        o+=f'<ellipse cx="{x}" cy="{y}" rx="{rx*1.7}" ry="{ry*1.5}" fill="#ff3f6e" opacity=".75" filter="url(#glow)"/><ellipse cx="{x}" cy="{y}" rx="{rx}" ry="{ry}" fill="#ff6f8f" {t}/><ellipse cx="{x}" cy="{y-ry*.12}" rx="{rx*.55}" ry="{ry*.6}" fill="#fff0f2" {t}/>'
    return o
def orb(x,y,r): return f'<circle cx="{x}" cy="{y}" r="{r*1.35}" fill="#ff3f6e" opacity=".6" filter="url(#glow)"/><circle cx="{x}" cy="{y}" r="{r}" fill="url(#orb)"/><circle cx="{x-r*.3}" cy="{y-r*.35}" r="{r*.22}" fill="#fff" opacity=".9"/>'
def rune(x,y,s,c='#ff6f8f',w=11): return f'<g transform="translate({x} {y}) scale({s})" fill="none" stroke="{c}" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round"><path d="M0-34 26 0 0 34-26 0Z"/><path d="M0-10V10"/></g>'
hem=lambda:''
CASTER=(p('M398 158 432 150 408 486Q392 496 380 484Z','wood','bit')
 +p('M388 158C360 120 366 76 392 52 388 92 398 112 418 122 440 110 448 88 442 50 472 76 474 124 442 158Z','bone','bit')+orb(417,96,33)
 +p('M246 40C330 40 384 108 384 214 384 300 398 372 420 436 398 474 368 438 342 462 316 486 292 446 264 468 236 490 210 448 182 466 154 484 126 448 96 462 118 398 132 318 128 238 104 254 66 246 44 212 92 204 112 140 150 92 176 60 208 40 246 40Z','robe','clay')
 +p('M268 112C336 112 366 160 362 222 358 286 322 318 276 318 226 318 194 280 192 222 190 158 216 112 268 112Z','ghost','bit')
 +'<path d="M272 134C326 134 346 172 343 222 340 270 312 298 276 298 236 298 212 268 211 222 210 172 230 134 272 134Z" fill="url(#void)"/>'+eyes(250,308,216,16,25,-10)
 +e(278,340,25,23,'gold','bit')+rune(278,340,.36,'#7a3d2a',14)
 +e(392,330,32,28,'ghost','part'))
MELEE=(p('M448 96C484 134 492 190 470 266L430 260C440 200 438 146 448 96Z','bone','bit')+p('M406 254 490 266 486 290 402 278Z','gold','bit')+p('M430 284 456 288 444 346 418 342Z','wood','bit')
 +p('M262 130C354 130 392 214 392 312 392 372 402 420 414 450 390 482 364 446 338 468 312 490 288 450 260 470 232 490 206 450 178 468 150 484 126 454 104 460 124 400 118 330 122 280 128 190 178 130 262 130Z','robe','clay')
 +'<path d="M150 226C190 208 340 208 384 226 386 288 340 322 270 322 198 322 150 288 150 226Z" fill="url(#void)"/>'+eyes(242,322,262,18,25,-14)
 +p('M130 150C92 142 66 104 72 52 98 88 134 96 168 100Z','bone','part')+p('M368 146C402 138 424 102 416 44 392 82 366 92 334 96Z','bone','part')
 +p('M120 238C112 128 172 60 258 60 344 60 402 128 394 238 352 214 318 212 296 216L280 292 264 216C224 210 166 214 120 238Z','iron','part')
 +p('M244 40 272 40 280 212 256 212Z','gold','bit')+''.join(e(x,y,8,8,'gold','bit') for x,y in((150,206),(196,192),(330,192),(370,206)))
 +e(430,334,38,33,'ghost','part')
 +p('M150 296C196 296 222 316 238 326 238 410 200 462 150 488 100 462 62 410 62 326 78 316 104 296 150 296Z','iron','part')
 +p('M150 320C182 320 202 334 214 340 212 402 184 440 150 460 116 440 88 402 86 340 98 334 118 320 150 320Z','robe','bit')+rune(150,386,1.05))
def wheel(x,y,r):
    import math
    s=''.join(f'<path d="M{x} {y}L{x+math.cos(a)*r*.8:.0f} {y+math.sin(a)*r*.8:.0f}" stroke="#7d4a63" stroke-width="{r*.17:.0f}"/>' for a in [k*math.pi/3+.3 for k in range(6)])
    return f'<circle cx="{x}" cy="{y}" r="{r*.8}" fill="#1d1030"/><g filter="url(#bit)">{s}</g><circle cx="{x}" cy="{y}" r="{r*.84}" fill="none" stroke="#7a7599" stroke-width="{r*.3}" filter="url(#bit)"/>'+e(x,y,r*.26,r*.26,'gold','bit')
SIEGE=(wheel(338,410,58)
 +p('M150 56C216 56 256 108 256 186L262 320 70 320C80 270 74 230 72 196 48 204 22 192 10 166 50 160 62 118 88 86 106 66 126 56 150 56Z','robe','clay')
 +p('M164 104C216 104 238 142 236 188 234 236 206 260 170 260 130 260 106 232 105 188 104 140 122 104 164 104Z','ghost','bit')+'<path d="M168 122C208 122 222 150 220 188 218 224 198 243 170 243 140 243 122 220 122 188 122 150 134 122 168 122Z" fill="url(#void)"/>'+eyes(152,196,184,13,20,-10)
 +p('M42 318C60 290 330 290 392 314L370 392C300 420 120 420 66 392Z','wood','part')
 +p('M150 262C250 232 350 196 418 176 446 214 456 262 448 302 370 318 250 340 168 348 132 338 126 282 150 262Z','iron','clay')
 +p('M400 164C434 154 456 168 472 208 488 252 486 294 462 308 436 318 418 300 408 262 398 222 388 180 400 164Z','bone','part')
 +'<ellipse cx="448" cy="238" rx="25" ry="51" transform="rotate(-14 448 238)" fill="#14081f"/>'+'<g transform="rotate(-14 448 238)">'+'<ellipse cx="450" cy="238" rx="24" ry="48" fill="#ff3f6e" opacity=".7" filter="url(#soft)"/><ellipse cx="450" cy="240" rx="15" ry="34" fill="url(#orb)"/></g>'
 +p('M226 236 258 226 276 334 244 338Z','gold','bit')+p('M330 200 360 190 376 316 346 322Z','gold','bit')
 +p('M400 170C392 132 408 106 436 92 432 122 440 138 456 156Z','bone','bit')
 +e(214,268,30,26,'ghost','part')+wheel(142,404,80))
SUPER=(p('M256 96C372 96 432 190 434 312 436 384 446 426 462 456 434 494 402 452 370 476 338 500 312 456 278 478 246 500 218 456 184 476 150 496 118 454 78 470 70 420 70 372 74 312 78 190 144 96 256 96Z','robe','clay')
 +p('M182 330 336 330 350 470 312 452 278 478 246 498 216 456 172 474Z','ghost','bit')
 +p('M176 268C230 292 290 292 344 268L352 344C300 368 220 368 168 344Z','iron','part')+orb(260,322,29)+rune(260,322,.42,'#8d1f45',13)
 +'<path d="M170 170C206 152 324 152 356 170 358 232 322 262 264 262 204 262 170 232 170 170Z" fill="url(#void)"/>'+eyes(230,306,208,18,25,-16)
 +p('M150 130C92 134 46 98 40 22 80 66 130 60 186 78Z','bone','part')+p('M368 130C424 134 470 98 474 22 434 66 388 60 332 78Z','bone','part')
 +p('M150 184C142 98 190 44 260 44 330 44 378 98 370 184 336 164 308 162 286 166L262 236 240 166C214 162 184 164 150 184Z','iron','part')
 +p('M196 66 214 6 240 44 262-2 284 44 310 6 326 66C290 50 232 50 196 66Z','gold','bit')
 +''.join(p(f'M{x-s*62} 246C{x-s*30} 200 {x+s*40} 200 {x+s*62} 262 {x+s*70} 300 {x+s*52} 326 {x+s*28} 326 {x-s*4} 300 {x-s*36} 290 {x-s*62} 296Z','iron','part')+p(f'M{x+s*2} 214 {x+s*30} 156 {x+s*42} 226Z','bone','bit') for x,s in((118,-1),(402,1)))
 +e(76,384,56,54,'ghost','part')+e(440,384,56,54,'ghost','part')
 +p('M26 366C60 342 100 344 128 366L124 398C96 382 58 382 28 398Z','iron','bit')+p('M388 366C418 342 460 342 490 366L488 398C458 382 420 382 392 398Z','iron','bit'))
M={'caster':CASTER,'melee':MELEE,'siege':SIEGE,'super':SUPER}
if __name__=='__main__':
    out=Path(sys.argv[1]); out.mkdir(exist_ok=True)
    for k,v in M.items(): (out/f'{k}.svg').write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -8 512 520" width="512" height="512">{DEFS}<g filter="url(#rim)">{v}</g></svg>')
