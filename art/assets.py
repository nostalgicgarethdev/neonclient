import subprocess,os,math,shutil
from mark import mark,small,PINK
D='../assets-out';H='.'
FONT="font-family:'Fraunces','Inter',Georgia,serif"
FF=f"@font-face{{font-family:Fraunces;src:url(file://../site/fraunces.woff2);font-weight:100 900}}@font-face{{font-family:Inter;src:url(file://../site/inter.woff2);font-weight:100 900}}"
def page(name,w,h,body,bg='#09090b'):
    open(f'{H}/{name}.html','w').write(f'<!doctype html><meta charset=utf-8><style>{FF}html,body{{margin:0;width:{w}px;height:{h}px;background:{bg};overflow:hidden;color:#f3f1f6;font-family:Inter,sans-serif}}svg{{display:block}}</style>{body}')
def shot(name,w,h,out,tr=False):
    c=['google-chrome','--headless=new','--no-sandbox','--disable-gpu','--hide-scrollbars',f'--window-size={w},{h}',f'--screenshot={out}','--force-device-scale-factor=1','--virtual-time-budget=3000']
    if tr:c.append('--default-background-color=00000000')
    c.append(f'file://{H}/{name}.html');subprocess.run(c,check=True,capture_output=True)
S=1024
page('l_dark',S,S,f'<svg width={S} height={S}>{mark(S)}</svg>')
page('l_light',S,S,f'<svg width={S} height={S}>{mark(S,fg="#d4106f",bg="#f5f3f7",field="#f0a6cd")}</svg>',bg='#f5f3f7')
page('l_tr',S,S,f'<svg width={S} height={S}>{mark(S,bg=None)}</svg>',bg='transparent')
shot('l_dark',S,S,f'{D}/neonclient-logo-1024-dark.png');shot('l_light',S,S,f'{D}/neonclient-logo-1024-light.png');shot('l_tr',S,S,f'{D}/neonclient-logo-1024-transparent.png',True)
# favicons: small sizes use the clean solid mark
for n,s in [(16,16),(32,32),(48,48)]:
    page(f'f{n}',s,s,f'<svg width={s} height={s}>{small(s)}</svg>');shot(f'f{n}',s,s,f'{D}/favicon-{n}.png')
for nm,s in [('apple-touch-icon',180),('icon-192',192),('icon-512',512)]:
    page(nm,s,s,f'<svg width={s} height={s}>{mark(s,sp_ratio=.07 if s<300 else .055,rx=0)}</svg>');shot(nm,s,s,f'{D}/{nm}.png')
open(f'{D}/favicon.svg','w').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">{small(32)}</svg>')
open(f'{D}/neonclient-mark.svg','w').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">{mark(1024)}</svg>')
URL='neonclient.monster'
def dotsbg(w,h,fx,fy,sp=24,seed=3):
    o=[]
    for r in range(int(h/(sp*.866))+2):
        y=r*sp*.866
        for c in range(int(w/sp)+2):
            x=c*sp+(sp/2 if r%2 else 0);d=math.hypot((x-w*fx)/w,(y-h*fy)/h)
            wv=.5+.5*math.sin(x*.011+seed)*math.cos(y*.014-seed);v=max(0,1-d*1.5)*wv*1.15;rad=v*sp*.46
            if rad>.5:o.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{rad:.2f}" fill="{PINK}" fill-opacity="{min(1,.2+v):.2f}"/>')
    return ''.join(o)
def lockup(h,ms=None):
    ms=ms or h
    return f'<div style="display:flex;align-items:center;gap:{h*.3}px"><svg width={h} height={h}>{mark(h,sp_ratio=.07,rx=.22)}</svg><span style="{FONT};font-weight:600;font-size:{h*.62}px;letter-spacing:-.02em;font-variation-settings:\'opsz\' 72">Neon Client</span></div>'
def wide(name,w,h,title,sub,t,pad):
    page(name,w,h,f'<svg width={w} height={h} style="position:absolute;inset:0">{dotsbg(w,h,.85,.5)}</svg><div style="position:absolute;left:{pad}px;top:0;bottom:0;display:flex;flex-direction:column;justify-content:center">{lockup(t)}<div style="{FONT};font-weight:600;font-size:{t*1.5}px;letter-spacing:-.03em;line-height:1.02;margin-top:{t*.45}px;font-variation-settings:\'opsz\' 144">{title}</div><div style="font-size:{t*.42}px;color:#a9a5b4;margin-top:{t*.35}px">{sub}</div></div>')
wide('banner',1500,500,'Read Solana<br>from the bytes up.','Every signature in a mainnet block, checked in your browser.  '+URL,64,90)
wide('og',1200,630,'Read Solana<br>from the bytes up.','Every signature in a mainnet block, checked in your browser.  '+URL,70,80)
page('launch',1600,900,f'<svg width=1600 height=900 style="position:absolute;inset:0">{dotsbg(1600,900,.5,.0,26,5)}</svg><div style="position:absolute;left:110px;top:110px">{lockup(84)}<div style="{FONT};font-weight:600;font-size:104px;letter-spacing:-.035em;line-height:1.02;margin-top:44px;font-variation-settings:\'opsz\' 144">Every signature.<br>Checked here.</div><div style="font-size:30px;color:#a9a5b4;margin-top:30px">Real Solana mainnet blocks, verified in your browser.</div></div><div style="position:absolute;left:110px;bottom:78px;font-size:28px">{URL}</div>')
shot('banner',1500,500,f'{D}/neonclient-banner-1500x500.png');shot('og',1200,630,f'{D}/neonclient-og-1200x630.png');shot('launch',1600,900,f'{D}/neonclient-launch-1600x900.png')
shutil.copy(f'{D}/neonclient-og-1200x630.png','../site/og.png')
for n in ['favicon-16.png','favicon-32.png','favicon-48.png','apple-touch-icon.png','icon-192.png','icon-512.png','favicon.svg']: shutil.copy(f'{D}/{n}','../site/'+n)
