import numpy as np,json,sys
from PIL import Image
from scipy import ndimage as ndi
meta=json.load(open('meta.json'));W,H=meta['W'],meta['H']
gt=np.asarray(Image.open('gt.png')).astype(np.float32)
ink=gt<128
edge=ndi.binary_dilation(ink,iterations=1)^ndi.binary_erosion(ink,iterations=1)
def gmag(a):
    gx=ndi.sobel(a,1);gy=ndi.sobel(a,0);return np.hypot(gx,gy)
gg=gmag(gt)[edge].mean()
tag=sys.argv[1]
rows=[]
for c in meta['cases']:
    o=np.frombuffer(open(f'out_{tag}_{c}.rgba','rb').read(),np.uint8).reshape(H,W,4)[...,:3].astype(np.float32)
    lum=o@np.array([.299,.587,.114],np.float32)
    mse=((lum-gt)**2).mean();psnr=10*np.log10(255**2/mse)
    ber=((lum<128)!=ink).mean()*100          # pixels whose black/white decision differs from the true page
    sharp=gmag(lum)[edge].mean()/gg           # edge strength relative to the true page
    bg=lum[~ndi.binary_dilation(ink,iterations=4)]
    rows.append((c,psnr,ber,sharp,bg.mean(),bg.std()))
print(f'{tag:10s}'+''.join(f'| {c:10s} PSNR {p:5.2f} BER {b:5.2f}% edge {s:4.2f} bg {m:5.1f}±{sd:3.1f} ' for c,p,b,s,m,sd in rows[:2]))
print(' '*10+''.join(f'| {c:10s} PSNR {p:5.2f} BER {b:5.2f}% edge {s:4.2f} bg {m:5.1f}±{sd:3.1f} ' for c,p,b,s,m,sd in rows[2:]))
