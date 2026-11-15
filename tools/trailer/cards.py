from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageEnhance
import os, math, subprocess
W,H,FPS=1080,1920,24
A='/tmp/fonts/Anton.ttf'; O='/tmp/fonts/Oswald.ttf'
def font(p,s,w=None):
    f=ImageFont.truetype(p,s)
    if w and p==O:
        try: f.set_variation_by_axes([w])
        except Exception: pass
    return f
def ctext(d,y,t,f,fill,sp=0):
    # letter-spaced centered text
    ws=[d.textlength(c,font=f) for c in t]; tw=sum(ws)+sp*(len(t)-1); x=(W-tw)/2
    for c,w in zip(t,ws): d.text((x,y),c,font=f,fill=fill); x+=w+sp
def write(name,frames):
    d=f'/tmp/cards/{name}'; os.makedirs(d,exist_ok=True)
    for i,im in enumerate(frames): im.convert('RGB').save(f'{d}/{i:04d}.jpg',quality=92)
def ease(t): return t*t*(3-2*t)
def textcard(name,dur,lines,bg=None):
    n=int(dur*FPS); out=[]
    base=Image.new('RGB',(W,H),(0,0,0)) if bg is None else bg
    for i in range(n):
        t=i/(n-1); z=1+0.06*t
        layer=Image.new('RGBA',(W,H),(0,0,0,0)); d=ImageDraw.Draw(layer)
        for (y,txt,f,col,sp) in lines: ctext(d,y,txt,f,col,sp)
        lw,lh=int(W*z),int(H*z); L=layer.resize((lw,lh),Image.LANCZOS).crop(((lw-W)//2,(lh-H)//2,(lw-W)//2+W,(lh-H)//2+H))
        a=min(1,t/0.18, (1-t)/0.18); a=ease(max(0,a))
        im=base.copy().convert('RGBA'); L.putalpha(L.getchannel('A').point(lambda v:int(v*a))); im.alpha_composite(L); out.append(im)
    write(name,out)
gold=(255,196,64,255); white=(245,240,230,255); grey=(170,165,155,255)
textcard('c0',1.8,[(860,'PEHLI BAAR',font(O,64,500),grey,14),(940,'MOBILE PAR',font(A,120),white,6)])
textcard('c1',1.6,[(860,'EK SHEHER.',font(A,150),white,8)])
textcard('c2',1.4,[(860,'EK PARIVAAR.',font(A,150),white,8)])
textcard('c3',1.2,[(840,'EK BADLA.',font(A,170),gold,8)])
textcard('c4',1.6,[(800,'10 DOST.',font(A,150),white,8),(980,'EK SHEHER.',font(A,150),gold,8),(1170,'ONLINE ROOM  ·  REAL MULTIPLAYER',font(O,40,500),grey,6)])
# logo card over key art
ka=Image.open('/home/user/workspace/sonapur/assets/keyart.jpg').convert('RGB')
cw=int(ka.height*9/16); x0=1110-cw//2; ka=ka.crop((x0,0,x0+cw,ka.height)).resize((W,H),Image.LANCZOS)
n=int(3.4*FPS); out=[]
for i in range(n):
    t=i/(n-1); z=1.08-0.06*t
    lw,lh=int(W*z),int(H*z); bg=ka.resize((lw,lh),Image.LANCZOS).crop(((lw-W)//2,(lh-H)//2,(lw-W)//2+W,(lh-H)//2+H))
    bg=ImageEnhance.Brightness(bg).enhance(0.55)
    grad=Image.new('L',(1,H)); [grad.putpixel((0,y),int(255*max(0,min(1,(y-H*0.45)/(H*0.4))))) for y in range(H)]
    bg=Image.composite(Image.new('RGB',(W,H),(0,0,0)),bg,grad.resize((W,H)))
    im=bg.convert('RGBA'); L=Image.new('RGBA',(W,H),(0,0,0,0)); d=ImageDraw.Draw(L)
    ctext(d,1250,'SONAPUR',font(A,230),gold,10)
    ctext(d,1530,'KINGPIN KI KAHANI',font(O,58,600),white,16)
    a=ease(max(0,min(1,(t-0.1)/0.3))); L.putalpha(L.getchannel('A').point(lambda v:int(v*a)))
    glow=L.filter(ImageFilter.GaussianBlur(18)); im.alpha_composite(glow); im.alpha_composite(L)
    if t>0.85: im=Image.blend(im.convert('RGB'),Image.new('RGB',(W,H)),(t-0.85)/0.15*0.0).convert('RGBA')
    out.append(im)
write('logo',out)
textcard('end',2.6,[(700,'ABHI KHELO',font(A,170),gold,8),(920,'WEB  ·  ANDROID APK',font(O,60,600),white,10),(1010,'FREE  ·  OPEN WORLD  ·  10 DOST EK ROOM',font(O,40,500),grey,5),(1240,'LINK BIO MEIN',font(O,52,600),white,12)])
# interior montage
ints=[('gunshop','SHASTRA BHANDAR'),('club','NIGHT CLUB'),('showroom','CAR SHOWROOM'),('haveli','MAFIA HAVELI')]
for k,(key,lab) in enumerate(ints):
    im0=Image.open(f'/home/user/workspace/sonapur/assets/int/{key}.jpg').convert('RGB')
    cw=int(im0.height*9/16); out=[]; n=int(0.85*FPS)
    for i in range(n):
        t=i/(n-1); z=1.0+0.1*t; pan=(k%2*2-1)*0.12*t
        w=int(cw/z); h=int(im0.height/z); cx=im0.width/2+pan*im0.width; x0=int(cx-w/2); y0=(im0.height-h)//2
        fr=im0.crop((x0,y0,x0+w,y0+h)).resize((W,H),Image.LANCZOS).convert('RGBA')
        d=ImageDraw.Draw(fr); f=font(O,46,600); ctext(d,1700,lab,f,(255,255,255,230),10)
        if i<2: fr=Image.blend(fr.convert('RGB'),Image.new('RGB',(W,H),(255,255,255)),0.5 if i==0 else 0.2).convert('RGBA')
        out.append(fr)
    write(f'int{k}',out)
print('ok')
