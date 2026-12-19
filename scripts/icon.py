"""Generate the original monitor / pulse mark at application icon sizes."""
from PIL import Image, ImageDraw
im=Image.new('RGBA',(1024,1024))
d=ImageDraw.Draw(im)
d.rounded_rectangle((32,32,992,992),226,'#ff6a1a',outline='#ffac74',width=16)
d.rounded_rectangle((168,230,856,706),80,'#211b1b')
d.rounded_rectangle((365,756,659,811),26,'#211b1b')
d.line([(219,488),(370,488),(455,348),(560,592),(646,450),(698,488),(805,488)],fill='#fff4e6',width=53,joint='curve')
for x,y in [(219,488),(805,488)]: d.ellipse((x-26,y-26,x+26,y+26),fill='#fff4e6')
im.resize((128,128),Image.Resampling.LANCZOS).save('assets/icon.png')
im.save('assets/EmberDesk.ico',sizes=[(i,i) for i in (16,20,24,32,40,48,64,128,256)])

