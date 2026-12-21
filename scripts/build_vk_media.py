from pathlib import Path
from PIL import Image, ImageOps
import subprocess, shutil
root=Path(__file__).resolve().parents[1]
src=root/'publishing/images'
out=root/'publishing/vk'
for folder in ['icons','images','video','loading']: (out/folder).mkdir(parents=True,exist_ok=True)
icon=Image.open(src/'icon_512x512.png').convert('RGB')
for name,size in [('universal',576),('catalog',278),('small',150)]:
    icon.resize((size,size),Image.Resampling.LANCZOS).save(out/f'icons/{name}_{size}x{size}.png',optimize=True)
icon.crop((211,5,451,245)).resize((32,32),Image.Resampling.LANCZOS).save(out/'icons/favicon_32x32.png',optimize=True)
cover=Image.open(src/'cover_800x470.png').convert('RGB')
# Preserve all original artwork and logo: extend the edges rather than crop.
w,h=1120,630
scaled=ImageOps.contain(cover,(w,h),Image.Resampling.LANCZOS)
canvas=Image.new('RGB',(w,h),'#061333')
x=(w-scaled.width)//2
canvas.paste(scaled,(x,0))
if x:
    canvas.paste(scaled.crop((0,0,1,h)).resize((x,h)),(0,0))
    canvas.paste(scaled.crop((scaled.width-1,0,scaled.width,h)).resize((w-x-scaled.width,h)),(x+scaled.width,0))
canvas.save(out/'images/snippet_1120x630.png',optimize=True)
assert (out/'icons/favicon_32x32.png').stat().st_size<50000
# Motion poster, not gameplay footage. Gentle zoom preserves the original art.
if shutil.which('ffmpeg'):
    for name,duration in [('promo_motion_poster',25),('recommended_motion_poster',15)]:
        subprocess.run(['ffmpeg','-y','-loop','1','-i',str(out/'images/snippet_1120x630.png'),'-vf',"scale=2240:1260,zoompan=z='1+0.025*(1-cos(2*PI*on/"+str(duration*30)+"))':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=1:s=1120x630:fps=30",'-t',str(duration),'-c:v','libx264','-pix_fmt','yuv420p','-movflags','+faststart','-an',str(out/f'video/{name}.mp4')],check=True)
