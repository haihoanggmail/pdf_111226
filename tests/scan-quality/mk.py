import numpy as np,random,io,json
from PIL import Image,ImageDraw,ImageFont,ImageFilter
random.seed(11);np.random.seed(11)
W,H=1654,2339
F=[ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',s) for s in (24,28,32)]
Fb=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',40)
gt=Image.new('L',(W,H),255);d=ImageDraw.Draw(gt)
d.text((120,110),'HOP DONG MUA BAN SO 123/2026',fill=0,font=Fb)
y=200
words='dieu khoan thanh toan giao hang ben mua ben ban cam ket chiu trach nhiem phap ly hieu luc'.split()
for i in range(48):
    line=' '.join(random.choice(words) for _ in range(random.randint(9,13)))
    d.text((120,y),f'{i+1}. '+line,fill=random.choice((0,15,30,60)),font=random.choice(F));y+=44
# fine table + thin lines
for k in range(6):d.line([(120,2150+k*30),(1530,2150+k*30)],fill=0,width=1)
gt.save('gt.png')
gtn=np.asarray(gt).astype(np.float32)
def degrade(sigma,shade,noise,cast,name,jpeg=85):
    im=gt.filter(ImageFilter.GaussianBlur(sigma)) if sigma>0 else gt
    a=np.asarray(im).astype(np.float32)
    yy,xx=np.mgrid[0:H,0:W].astype(np.float32)
    s=1-shade*(xx/W)-0.25*shade*np.exp(-(((xx+0.6*yy)-1500)/320)**2)
    base=a*s
    rgb=np.stack([base*cast[0],base*cast[1],base*cast[2]],-1)
    rgb+=np.random.normal(0,noise,rgb.shape)
    rgb=np.clip(rgb,0,255).astype(np.uint8)
    img=Image.fromarray(rgb)
    b=io.BytesIO();img.save(b,'JPEG',quality=jpeg);img=Image.open(io.BytesIO(b.getvalue())).convert('RGBA')
    open(name+'.rgba','wb').write(img.tobytes());img.convert('RGB').save(name+'.png')
cases={'mild':(1.0,0.30,4,(0.98,0.95,0.88)),'blur':(1.6,0.35,5,(0.98,0.95,0.88)),'strongblur':(2.3,0.40,6,(0.97,0.93,0.86)),'lowlight':(1.4,0.55,10,(0.95,0.90,0.80))}
for k,v in cases.items():degrade(*v,k)
json.dump({'W':W,'H':H,'cases':list(cases)},open('meta.json','w'));print('ok')
