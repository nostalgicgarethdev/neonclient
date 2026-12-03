import math, subprocess, os, random
A='.'
def dots(w,h,sp=22,seed=1,color='#ff4aa8',fx=0.5,fy=0.5,maxr=0.46,fall=0.9):
    out=[];rows=int(h/(sp*0.866))+2
    for r in range(rows):
        y=r*sp*0.866
        for c in range(int(w/sp)+2):
            x=c*sp+(sp/2 if r%2 else 0)
            d=math.hypot((x-w*fx)/w,(y-h*fy)/h)
            w_=0.5+0.5*math.sin(x*0.011+seed)*math.cos(y*0.014-seed)
            v=max(0,(1-d*fall*1.5))*w_*1.15
            rad=v*sp*maxr
            if rad>0.5: out.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{rad:.2f}" fill="{color}" fill-opacity="{min(1,.2+v):.2f}"/>')
    return ''.join(out)
def nmark(size,color,glow=True,sw=None):
    s=size; sw=sw or s*0.075
    x0,x1=s*0.30,s*0.70; y0,y1=s*0.26,s*0.74
    p=f'M{x0} {y1}V{y0}L{x1} {y1}V{y0}'
    g=''
    if glow:
        g=f'<path d="{p}" fill="none" stroke="{color}" stroke-width="{sw*2.2}" stroke-linecap="round" stroke-linejoin="round" opacity=".45" filter="url(#b)"/>'
    return f'<defs><filter id="b" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="{s*0.035}"/></filter></defs>{g}<path d="{p}" fill="none" stroke="{color}" stroke-width="{sw}" stroke-linecap="round" stroke-linejoin="round"/>'
FONT="font-family:Inter,-apple-system,Helvetica,Arial,sans-serif"
def page(name,w,h,body,bg='#09090b'):
    open(f'{A}/{name}.html','w').write(f'<!doctype html><meta charset=utf-8><style>html,body{{margin:0;width:{w}px;height:{h}px;background:{bg};overflow:hidden;{FONT};color:#f3f1f6}}svg{{display:block}}</style>{body}')
def shot(name,w,h,out,transparent=False):
    cmd=['google-chrome','--headless=new','--no-sandbox','--disable-gpu','--hide-scrollbars',f'--window-size={w},{h}',f'--screenshot={out}','--force-device-scale-factor=1']
    if transparent: cmd.append('--default-background-color=00000000')
    cmd.append(f'file://{A}/{name}.html'); subprocess.run(cmd,check=True,capture_output=True)
D='../assets'; os.makedirs(D,exist_ok=True)
# logos
S=1024
page('logo_dark',S,S,f'<svg width="{S}" height="{S}">{dots(S,S,26,2,fx=.5,fy=.5,fall=.8)}{nmark(S,"#ff4aa8")}</svg>')
page('logo_light',S,S,f'<svg width="{S}" height="{S}">{dots(S,S,26,2,color="#e0157f",fx=.5,fy=.5,fall=.8).replace("fill-opacity=\"","fill-opacity=\"0.")[:0] or dots(S,S,26,2,color="#f0a6cd",fx=.5,fy=.5,fall=.8)}{nmark(S,"#d4106f",glow=False)}</svg>',bg='#f5f3f7')
page('logo_trans',S,S,f'<svg width="{S}" height="{S}">{nmark(S,"#ff4aa8")}</svg>',bg='transparent')
shot('logo_dark',S,S,f'{D}/neonclient-logo-1024-dark.png')
shot('logo_light',S,S,f'{D}/neonclient-logo-1024-light.png')
shot('logo_trans',S,S,f'{D}/neonclient-logo-1024-transparent.png',True)
def wide(name,w,h,title,sub,tsize,pad):
    body=f'''<svg width="{w}" height="{h}" style="position:absolute;inset:0">{dots(w,h,24,3,fx=.82,fy=.5,fall=1.0)}</svg>
<div style="position:absolute;left:{pad}px;top:0;bottom:0;display:flex;flex-direction:column;justify-content:center;max-width:{w*0.6}px">
<div style="display:flex;align-items:center;gap:{tsize*.28}px;margin-bottom:{tsize*.35}px"><svg width="{tsize*1.1}" height="{tsize*1.1}" viewBox="0 0 {tsize*1.1} {tsize*1.1}">{nmark(tsize*1.1,"#ff4aa8")}</svg><span style="font-size:{tsize*.5}px;font-weight:600;letter-spacing:-.01em">NeonClient</span></div>
<div style="font-size:{tsize*1.45}px;font-weight:650;letter-spacing:-.035em;line-height:1.02">{title}</div>
<div style="font-size:{tsize*.5}px;color:#a9a5b4;margin-top:{tsize*.4}px;line-height:1.35">{sub}</div></div>'''
    page(name,w,h,body)
wide('banner',1500,500,'Read Solana<br>from the bytes up.','Every signature in a mainnet block, checked in your browser.',60,90)
wide('og',1200,630,'Read Solana<br>from the bytes up.','Every signature in a mainnet block, checked in your browser.',64,80)
shot('banner',1500,500,f'{D}/neonclient-banner-1500x500.png')
shot('og',1200,630,f'{D}/neonclient-og-1200x630.png')
# launch image: squares grid
w,h=1600,900
random.seed(7)
sq=''.join(f'<rect x="{60+i*20}" y="{20+j*20}" width="14" height="14" rx="3" fill="#ff4aa8" fill-opacity="{0.9 if random.random()>0.04 else 0.14}"/>' for j in range(0) for i in range(0))
cols,rows=34,18
cells=''
for j in range(rows):
    for i in range(cols):
        cells+=f'<rect x="{i*26}" y="{j*26}" width="19" height="19" rx="4" fill="#ff4aa8" fill-opacity="{1 if random.random()<0.97 else 0.12}"/>'
body=f'''<svg width="{w}" height="{h}" style="position:absolute;inset:0">{dots(w,h,26,5,fx=.5,fy=.0,fall=.7)}</svg>
<div style="position:absolute;left:110px;top:120px"><div style="display:flex;align-items:center;gap:20px"><svg width="84" height="84" viewBox="0 0 84 84">{nmark(84,"#ff4aa8")}</svg><span style="font-size:36px;font-weight:600">NeonClient</span></div>
<div style="font-size:92px;font-weight:650;letter-spacing:-.04em;line-height:1.02;margin-top:44px">Every signature.<br>Checked here.</div>
<div style="font-size:30px;color:#a9a5b4;margin-top:30px">Real Solana mainnet blocks, verified in your browser.</div></div>
<svg width="{cols*26}" height="{rows*26}" style="position:absolute;right:90px;bottom:80px;opacity:.0"></svg>
<div style="position:absolute;left:110px;bottom:78px;font-size:26px;color:#f3f1f6">neonclient.vercel.app</div>'''
page('launch',w,h,body)
shot('launch',w,h,f'{D}/neonclient-launch-1600x900.png')
