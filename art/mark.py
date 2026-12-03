import math
PINK='#ff4aa8'
def seg_d(px,py,ax,ay,bx,by):
    dx,dy=bx-ax,by-ay;t=max(0,min(1,((px-ax)*dx+(py-ay)*dy)/(dx*dx+dy*dy)));return math.hypot(px-ax-t*dx,py-ay-t*dy)
def mark(S=1024,fg=PINK,bg='#09090b',field=None,sp_ratio=0.052,rx=0.22,sw=0.105,halo=0.2,rounded=True,glow=False):
    """N stroke with a halftone halo that hugs it. bg=None -> no background tile."""
    s=S;x0,x1,y0,y1=s*.3,s*.7,s*.27,s*.73
    segs=[(x0,y1,x0,y0),(x0,y0,x1,y1),(x1,y1,x1,y0)]
    o=[]
    if bg: o.append(f'<rect width="{s}" height="{s}" rx="{s*rx if rounded else 0}" fill="{bg}"/>')
    fieldcol=field or fg
    sp=s*sp_ratio;rows=int(s/(sp*.866))+2
    D=s*halo
    for r in range(rows):
        y=r*sp*.866
        for c in range(int(s/sp)+2):
            x=c*sp+(sp/2 if r%2 else 0)
            if x<s*.05 or x>s*.95 or y<s*.05 or y>s*.95: continue
            d=min(seg_d(x,y,*g) for g in segs)
            if d<s*sw*.5+sp*.35: continue
            v=max(0,1-(d-s*sw*.5)/D)
            rad=(v**1.3)*sp*.5
            if rad>sp*.06: o.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{rad:.2f}" fill="{fieldcol}" fill-opacity="{0.35+0.6*v:.2f}"/>')
    p=f'M{x0} {y1}V{y0}L{x1} {y1}V{y0}'
    o.append(f'<path d="{p}" fill="none" stroke="{fg}" stroke-width="{s*sw}" stroke-linecap="round" stroke-linejoin="round"/>')
    return ''.join(o)
def small(S,fg=PINK,bg='#09090b'):
    s=S;x0,x1,y0,y1=s*.3,s*.7,s*.27,s*.73
    return f'<rect width="{s}" height="{s}" rx="{s*.22}" fill="{bg}"/><path d="M{x0} {y1}V{y0}L{x1} {y1}V{y0}" fill="none" stroke="{fg}" stroke-width="{s*.13}" stroke-linecap="round" stroke-linejoin="round"/>'
if __name__=='__main__':
    import subprocess
    cells=f'<div style="display:inline-block;margin:14px"><svg width=400 height=400>{mark(400)}</svg><br><svg width=64 height=64>{mark(64,sp_ratio=.09)}</svg> <svg width=32 height=32>{small(32)}</svg> <svg width=16 height=16>{small(16)}</svg></div>'
    cells+=f'<div style="display:inline-block;margin:14px"><svg width=400 height=400>{mark(400,fg="#d4106f",bg="#f5f3f7",field="#f0a6cd")}</svg></div>'
    open('e.html','w').write(f'<body style="background:#111;margin:0;width:1000px">{cells}')
    subprocess.run(['google-chrome','--headless=new','--no-sandbox','--window-size=1000,520','--screenshot=e.png','file:///workspace/neonclient/logo/e.html'],capture_output=True)
